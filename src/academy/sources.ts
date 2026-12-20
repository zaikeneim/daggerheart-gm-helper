import type { SourceUnit, SourceVersion } from './model.ts'
import { readDocx } from './docx.ts'

export const MAX_SOURCE_BYTES = 24 * 1024 * 1024
const MAX_EXTRACTED = 4 * 1024 * 1024
const MAX_PARTS = 1500

export interface Extracted {
  units: SourceUnit[]
  warning?: string
}

export interface LocalDocument extends Extracted {
  file: File
}

const formats: Record<string, SourceVersion['format']> = {
  pdf: 'pdf', md: 'md', markdown: 'md', txt: 'txt', html: 'html', htm: 'html', json: 'json', docx: 'docx',
}

interface Block { text: string; heading?: boolean }

function sections(blocks: Iterable<Block>): SourceUnit[] {
  const units: SourceUnit[] = []
  let heading = 'Documento'
  let lines: string[] = []
  const push = () => {
    const text = lines.join('\n').trim()
    if (text) units.push({ locator: String(units.length + 1), heading, text })
    lines = []
  }
  for (const block of blocks) {
    if (block.heading) { push(); heading = block.text.trim() || 'Sezione' }
    else lines.push(block.text)
  }
  push()
  return units
}

function markdown(text: string): SourceUnit[] {
  const blocks: Block[] = []
  let fence: string | undefined
  for (const line of text.split(/\r?\n/)) {
    const fenceLine = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
    if (fenceLine && (!fence || (fenceLine[0] === fence[0] && fenceLine.length >= fence.length))) {
      fence = fence ? undefined : fenceLine
      blocks.push({ text: line })
      continue
    }
    const heading = !fence && /^ {0,3}#{1,6}\s+(.+)$/.exec(line)
    blocks.push(heading ? { text: heading[1], heading: true } : { text: line })
  }
  return sections(blocks)
}

function html(text: string): SourceUnit[] {
  // Il template è inerte. Non inserire mai i suoi nodi nel documento visibile.
  const template = document.createElement('template')
  template.innerHTML = text
  const root = template.content
  root.querySelectorAll('script,style,iframe,object,embed,svg,template,noscript,link,meta,title,head').forEach((el) => el.remove())
  const blocks: Block[] = []
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent?.trim()) blocks.push({ text: node.textContent })
      return
    }
    if (node instanceof Element) {
      const heading = /^H[1-6]$/.test(node.tagName)
      if (heading || /^(P|LI|DT|DD|PRE|BLOCKQUOTE|TR)$/.test(node.tagName)) {
        const text = node.tagName === 'TR' ? [...node.children].map((cell) => cell.textContent?.trim()).join(' | ') : node.textContent ?? ''
        blocks.push({ text: node.tagName === 'LI' ? '• ' + text : text, heading })
        return
      }
    }
    node.childNodes.forEach(walk)
  }
  root.childNodes.forEach(walk)
  return sections(blocks)
}

function docx(text: string): SourceUnit[] {
  if (/<!DOCTYPE/i.test(text)) throw Error('Dichiarazioni XML esterne non supportate.')
  const parsed = new DOMParser().parseFromString(text, 'application/xml')
  const ns = parsed.documentElement.namespaceURI
  if (!ns || parsed.documentElement.localName !== 'document' || parsed.querySelector('parsererror')) throw Error('XML DOCX non valido.')
  const body = parsed.getElementsByTagNameNS(ns, 'body')[0]
  if (!body) throw Error('Corpo del DOCX mancante.')
  const contents = (el: Element) => [...el.getElementsByTagNameNS(ns, 't')].map((node) => node.textContent).join('')
  return sections([...body.children].flatMap((element): Block[] => {
    if (element.localName === 'p') {
      const style = element.getElementsByTagNameNS(ns, 'pStyle')[0]?.getAttributeNS(ns, 'val')
      return [{ text: contents(element), heading: !!style && /^(heading|titolo|titre|überschrift)/i.test(style) }]
    }
    if (element.localName !== 'tbl') return []
    return [...element.getElementsByTagNameNS(ns, 'tr')].map((row) => ({
      text: [...row.children].filter((cell) => cell.localName === 'tc').map(contents).join(' | '),
    }))
  }))
}

function structuredJson(text: string): SourceUnit[] {
  const data = JSON.parse(text) as { sections?: unknown }
  if (!Array.isArray(data?.sections) || data.sections.length > MAX_PARTS) throw Error('Il JSON deve avere un array sections con title e text.')
  return data.sections.map((unit: unknown, i: number) => {
    const item = unit as { title?: unknown; text?: unknown } | null
    if (typeof item?.title !== 'string' || typeof item.text !== 'string' || !item.title.trim() || !item.text.trim()) throw Error(`Sezione JSON ${i + 1} non valida.`)
    return { locator: String(i + 1), heading: item.title.trim(), text: item.text.trim() }
  })
}

async function pdf(data: ArrayBuffer, signal: AbortSignal, progress: (done: number, total: number) => void): Promise<Extracted> {
  const [pdfjs, worker, { pageText, readOutline }] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.mjs?url'), import('../import/book.ts'),
  ])
  signal.throwIfAborted()
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  // Lavora su una copia perché pdf.js trasferisce il buffer al worker.
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), disableFontFace: true, fontExtraProperties: true, verbosity: 0 })
  let destruction: Promise<void> | undefined
  const destroy = () => { destruction ??= task.destroy().catch(() => undefined) }
  signal.addEventListener('abort', destroy, { once: true })
  try {
    const doc = await task.promise
    if (doc.numPages > MAX_PARTS) throw Error(`Il PDF supera ${MAX_PARTS} pagine.`)
    const [outline, labels] = await Promise.all([readOutline(doc), doc.getPageLabels()])
    const units: SourceUnit[] = []
    let size = 0
    for (let page = 1; page <= doc.numPages; page++) {
      signal.throwIfAborted()
      const text = (await pageText(doc, page)).trim()
      size += text.length
      if (size > MAX_EXTRACTED) throw Error('Testo estratto oltre il limite.')
      const heading = outline.filter((section) => section.page <= page).reduce<typeof outline[number] | undefined>(
        (last, section) => !last || section.page >= last.page ? section : last, undefined,
      )?.title ?? `Pagina PDF ${page}`
      units.push({ locator: String(page), heading, text, page, printed: labels?.[page - 1] ?? undefined })
      progress(page, doc.numPages)
    }
    const empty = units.filter((unit) => !unit.text).length
    return { units, ...(empty ? { warning: `${empty} pagine senza testo estraibile. Possibile scansione: usa OCR locale e reimporta.` } : {}) }
  } catch (error) {
    signal.throwIfAborted()
    throw error
  } finally {
    signal.removeEventListener('abort', destroy)
    destroy()
    await destruction
  }
}

export async function extractSource(file: File, signal: AbortSignal, progress: (done: number, total: number) => void, maxBytes = MAX_SOURCE_BYTES) {
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
  const format = Object.hasOwn(formats, extension) ? formats[extension] : undefined
  if (!format) throw Error('Formato non supportato.')
  if (!file.size || file.size > maxBytes) throw Error(`Il file deve essere tra 1 byte e ${Math.floor(maxBytes / 1024 / 1024)} MiB.`)
  signal.throwIfAborted()
  const data = await file.arrayBuffer()
  const hashJob = crypto.subtle.digest('SHA-256', data)
  const hash = Array.from(new Uint8Array(await hashJob), (byte) => byte.toString(16).padStart(2, '0')).join('')
  signal.throwIfAborted()
  let result: Extracted
  if (format === 'pdf') result = await pdf(data, signal, progress)
  else {
    if (format !== 'docx' && data.byteLength > MAX_EXTRACTED) throw Error('Documento testuale oltre il limite di estrazione.')
    const raw = format === 'docx' ? await readDocx(data, MAX_EXTRACTED) : new TextDecoder('utf-8', { fatal: true }).decode(data)
    const units = format === 'md' ? markdown(raw) : format === 'html' ? html(raw) : format === 'json' ? structuredJson(raw) : format === 'docx' ? docx(raw) : sections([{ text: raw }])
    if (!units.length || units.length > MAX_PARTS) throw Error('Il documento è vuoto o contiene troppe sezioni.')
    result = { units }
  }
  signal.throwIfAborted()
  return { hash, format, ...result }
}
