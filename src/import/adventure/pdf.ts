import type { PDFDocumentProxy } from 'pdfjs-dist'
import { normalizeItalianPage } from '../vocab.ts'
import type { DocBlock } from './docBlocks.ts'

/**
 * PDF d'avventura → blocchi. I PDF spesso non hanno segnalibri: la struttura si
 * ricava dalla dimensione dei caratteri (il corpo del testo è la dimensione più
 * usata, i titoli sono più grandi), dagli spazi verticali tra i paragrafi e
 * togliendo intestazioni e piè di pagina ripetuti.
 */

export interface PdfLine {
  text: string
  /** Dimensione del carattere (pt, arrotondata) */
  size: number
  /** Coordinata verticale della riga (in PDF cresce verso l'alto) */
  y: number
}

const LETTERS = /\p{L}.*\p{L}.*\p{L}/u

/** Dimensione del corpo del testo: la più frequente, pesata sui caratteri */
export function bodySize(pages: PdfLine[][]): number {
  const weight = new Map<number, number>()
  for (const line of pages.flat()) weight.set(line.size, (weight.get(line.size) ?? 0) + line.text.length)
  let best = 0
  let max = -1
  for (const [size, w] of weight) {
    if (w > max) {
      max = w
      best = size
    }
  }
  return best
}

/**
 * Righe ripetute su molte pagine (intestazioni, piè di pagina, numeri di pagina).
 * Si guardano solo le righe ai margini della pagina: una riga come "Difficulty: 13"
 * può ripetersi nel corpo di molte pagine senza essere un piè di pagina.
 */
export function repeatedLines(pages: PdfLine[][]): Set<string> {
  const key = (t: string) => t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase()
  const count = new Map<string, number>()
  for (const page of pages) {
    const byY = [...page].sort((a, b) => b.y - a.y)
    const margins = byY.length <= 4 ? byY : [...byY.slice(0, 2), ...byY.slice(-2)]
    const seen = new Set(margins.map((l) => key(l.text)))
    for (const k of seen) count.set(k, (count.get(k) ?? 0) + 1)
  }
  const min = Math.max(3, Math.ceil(pages.length * 0.4))
  return new Set([...count].filter(([, n]) => n >= min).map(([k]) => k))
}

function headingLevels(pages: PdfLine[][], body: number): Map<number, 1 | 2 | 3> {
  const sizes = [...new Set(pages.flat().filter((l) => l.size >= body * 1.15 && LETTERS.test(l.text)).map((l) => l.size))].sort((a, b) => b - a)
  // le dimensioni oltre la terza confluiscono nel livello 3
  return new Map(sizes.map((s, i) => [s, Math.min(i + 1, 3) as 1 | 2 | 3]))
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export function pdfLinesToBlocks(pages: PdfLine[][], lang: 'it' | 'en' = 'en'): DocBlock[] {
  const body = bodySize(pages)
  const levels = headingLevels(pages, body)
  const repeated = repeatedLines(pages)
  const marginLines = new Set(
    pages.flatMap((page) => {
      const byY = [...page].sort((a, b) => b.y - a.y)
      return byY.length <= 4 ? byY : [...byY.slice(0, 2), ...byY.slice(-2)]
    }),
  )
  const isRepeated = (line: PdfLine, t: string) => marginLines.has(line) && repeated.has(t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase())

  // distanza tipica tra righe consecutive dello stesso paragrafo
  const gaps: number[] = []
  for (const page of pages) {
    for (let i = 1; i < page.length; i++) {
      const g = page[i - 1].y - page[i].y
      if (g > 0 && page[i].size === body && page[i - 1].size === body) gaps.push(g)
    }
  }
  const lineGap = median(gaps) || body * 1.2

  const blocks: DocBlock[] = []
  let para: string[] = []
  let heading: { level: 1 | 2 | 3; parts: string[] } | null = null
  const flushPara = () => {
    const raw = para.join('\n')
    const text = (lang === 'it' ? normalizeItalianPage(raw) : raw).replace(/[ \t]+/g, ' ').trim()
    if (text) blocks.push({ kind: 'para', text, style: 'body' })
    para = []
  }
  const attachNameLine = () => {
    const last = blocks[blocks.length - 1]
    if (last?.kind === 'para' && !last.text.includes('\n') && last.text.split(/\s+/).length <= 7 && !/[.!?:]$/.test(last.text)) {
      blocks.pop()
      para.push(last.text)
    }
  }
  const flushHeading = () => {
    if (heading) blocks.push({ kind: 'heading', level: heading.level, text: heading.parts.join(' ').replace(/\s+/g, ' ').trim() })
    heading = null
  }

  for (const page of pages) {
    let prev: PdfLine | null = null
    for (const line of page) {
      const text = line.text.replace(/\s+/g, ' ').trim()
      if (!text || isRepeated(line, text)) continue
      const level = LETTERS.test(text) ? levels.get(line.size) : undefined
      if (level) {
        flushPara()
        // titolo su più righe consecutive con la stessa dimensione e lo stesso stile
        // ("ACT ONE" seguito da "The Arrival" sono due titoli, non uno)
        const caps = (t: string) => t === t.toUpperCase()
        const last = heading?.parts[heading.parts.length - 1] ?? ''
        if (heading && heading.level === level && prev && prev.size === line.size && prev.y - line.y < line.size * 1.8 && caps(last) === caps(text)) heading.parts.push(text)
        else {
          flushHeading()
          heading = { level, parts: [text] }
        }
      } else {
        flushHeading()
        const gap = prev ? prev.y - line.y : Infinity
        const small = line.size < body
        const prevSmall = !!prev && prev.size < body && !levels.has(prev.size)
        if (small && prevSmall && para.length) {
          // riquadri in corpo minore (schede degli avversari): spesso in due colonne, le righe restano insieme
          if (gap > lineGap * 2.5) flushPara()
        } else if (para.length && (gap > lineGap * 1.45 || gap < 0 || (prev && prev.size !== line.size && !levels.has(prev.size)))) {
          flushPara()
          // il nome della scheda è la riga breve appena prima ("Thistlefolk Ambusher (Reference)")
          if (small && /^(?:Tier|Livello)\s*[1-4]\b/i.test(text)) attachNameLine()
        } else if (!para.length && small && /^(?:Tier|Livello)\s*[1-4]\b/i.test(text)) {
          attachNameLine()
        }
        // sillabazione a fine riga in inglese ("adven-" / "ture")
        if (para.length && lang === 'en' && /\p{L}-$/u.test(para[para.length - 1]) && /^\p{Ll}/u.test(text)) {
          para[para.length - 1] = para[para.length - 1].slice(0, -1) + text
        } else {
          para.push(text)
        }
      }
      prev = line
    }
    // un paragrafo non continua oltre la pagina se la pagina finisce con un punto
    if (para.length && /[.!?:»”]$/.test(para[para.length - 1])) flushPara()
  }
  flushPara()
  flushHeading()
  return blocks
}

/** Un pezzo di testo della pagina, nel sistema del PDF (y cresce verso l'alto) */
export interface PdfItem {
  text: string
  x: number
  y: number
  size: number
  eol: boolean
}

/** Pezzi di testo → righe, nell'ordine del contenuto */
function itemsToLines(items: PdfItem[]): PdfLine[] {
  const lines: PdfLine[] = []
  let cur: PdfLine | null = null
  let lastY: number | null = null
  for (const item of items) {
    if (cur && lastY !== null && Math.abs(item.y - lastY) > Math.max(2, item.size * 0.4)) {
      lines.push(cur)
      cur = null
    }
    if (!cur) cur = { text: '', size: 0, y: item.y }
    cur.text += item.text
    if (item.text.trim() && item.size > cur.size) cur.size = item.size
    lastY = item.y
    if (item.eol) {
      lines.push(cur)
      cur = null
      lastY = null
    }
  }
  if (cur) lines.push(cur)
  return lines.filter((l) => l.text.trim())
}

/** Valori vicini (entro tol) raggruppati: le colonne e le righe di una griglia */
function clusters(values: number[], tol: number): number[] {
  const out: number[] = []
  for (const v of [...values].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > tol) out.push(v)
  return out
}

/**
 * Pagine di carte da ritagliare (PNG, doni…): la stessa etichetta ("Description:") in ogni cella di una
 * griglia di almeno 2 colonne e 3 righe. Il testo letto a righe attraverserebbe le colonne; qui ogni carta
 * diventa una riga sola (con gli a capo), in ordine di lettura. null se la pagina non è una griglia.
 */
export function gridCardLines(items: PdfItem[]): PdfLine[] | null {
  const short = items.filter((i) => i.text.trim() && i.text.trim().length <= 20)
  const byText = new Map<string, PdfItem[]>()
  for (const i of short) byText.set(i.text.trim(), [...(byText.get(i.text.trim()) ?? []), i])
  let grid: { cols: number[]; rows: number[] } | null = null
  for (const group of byText.values()) {
    if (group.length < 6) continue
    const cols = clusters(group.map((i) => i.x), 20)
    const rows = clusters(group.map((i) => -i.y), 3).map((v) => -v)
    // griglia piena: l'etichetta in ogni cella, colonne ben distanziate
    if (cols.length < 2 || rows.length < 3 || group.length !== cols.length * rows.length) continue
    if (cols.some((c, k) => k > 0 && c - cols[k - 1] < 100)) continue
    if (!grid || group.length > grid.cols.length * grid.rows.length) grid = { cols, rows }
  }
  if (!grid) return null
  const { cols, rows } = grid
  const step = cols.length > 1 ? cols[1] - cols[0] : 200
  const bounds = [cols[0] - step / 2, ...cols.slice(1).map((c, k) => (c + cols[k]) / 2), cols[cols.length - 1] + step / 2]
  // quanto sopra l'etichetta comincia la carta (il nome sopra "Description:")
  const above = items.filter((i) => i.text.trim() && i.y > rows[0] && i.y <= rows[0] + 30 && i.x >= bounds[0])
  const lift = above.length ? Math.max(...above.map((i) => i.y)) - rows[0] : 0
  const rowStep = rows.length > 1 ? rows[0] - rows[1] : 100
  const bands = rows.map((r, k) => ({ top: r + lift, bottom: (k + 1 < rows.length ? rows[k + 1] : r - rowStep) + lift }))
  const inGrid = (i: PdfItem) => i.y <= bands[0].top + 0.5 && i.y > bands[bands.length - 1].bottom && i.x >= bounds[0] && i.x < bounds[bounds.length - 1]
  const despace = (t: string) => (/^(?:\p{L} )+\p{L}$/u.test(t.trim()) ? t.replace(/ /g, '') : t)

  const cards: PdfLine[] = []
  let order = 0
  for (const band of bands) {
    for (let c = 0; c < cols.length; c++) {
      const cell = items.filter((i) => inGrid(i) && i.y <= band.top + 0.5 && i.y > band.bottom && i.x >= bounds[c] && i.x < bounds[c + 1] && i.text.trim())
      if (!cell.length) continue
      const rowsOfCell = clusters(cell.map((i) => -i.y), 2).map((v) => -v)
      // a capo dopo un trattino ("broad-" / "shouldered"): la parola resta unita
      const text = rowsOfCell
        .map((y) => cell.filter((i) => Math.abs(i.y - y) <= 2).sort((a, b) => a.x - b.x).map((i) => despace(i.text.trim())).join(' '))
        .reduce((acc, row) => (!acc ? row : /\p{L}-$/u.test(acc) ? `${acc}${row}` : `${acc}\n${row}`), '')
      // la dimensione prevalente (pesata sui caratteri), così il titolo grande di una carta non diventa un titolo del documento
      const weight = new Map<number, number>()
      for (const i of cell) weight.set(i.size, (weight.get(i.size) ?? 0) + i.text.length)
      const size = [...weight].sort((a, b) => b[1] - a[1])[0][0]
      // ogni carta è un paragrafo a sé: la y finta torna "indietro" a ogni carta (un salto all'indietro chiude
      // sempre il paragrafo e non conta nella spaziatura tipica delle righe)
      cards.push({ text, size, y: band.top + 1000 * ++order })
    }
  }
  const rest = items.filter((i) => !inGrid(i))
  const top = itemsToLines(rest.filter((i) => i.y > bands[0].top + 0.5))
  const bottom = itemsToLines(rest.filter((i) => i.y <= bands[0].top + 0.5)).map((l) => ({ ...l, y: l.y + 1000 * (order + 1) }))
  return [...top, ...cards, ...bottom]
}

/** Righe di una pagina da pdfjs, con dimensione del carattere e posizione */
export async function pdfPageLines(doc: PDFDocumentProxy, n: number): Promise<PdfLine[]> {
  const page = await doc.getPage(n)
  const content = await page.getTextContent()
  const items: PdfItem[] = []
  for (const item of content.items) {
    if (!('str' in item)) continue
    const t = item.transform as number[]
    items.push({ text: item.str, x: t[4], y: t[5], size: Math.round(item.height || Math.hypot(t[2], t[3])), eol: item.hasEOL })
  }
  page.cleanup()
  return gridCardLines(items) ?? itemsToLines(items)
}

export interface PdfAdventureProgress {
  done: number
  total: number
}

/** Legge le pagine [from, to] (1-based, incluse) di un PDF d'avventura */
export async function pdfToBlocks(
  data: Uint8Array,
  range: { from?: number; to?: number } = {},
  lang: 'it' | 'en' | 'auto' = 'auto',
  onProgress?: (p: PdfAdventureProgress) => void,
): Promise<{ blocks: DocBlock[]; numPages: number }> {
  const task = await openPdf(data)
  const doc = await task.promise
  try {
    const from = Math.max(1, range.from ?? 1)
    const to = Math.min(doc.numPages, range.to ?? doc.numPages)
    const pages: PdfLine[][] = []
    for (let n = from; n <= to; n++) {
      pages.push(await pdfPageLines(doc, n))
      onProgress?.({ done: n - from + 1, total: to - from + 1 })
    }
    const sample = pages.flat().map((l) => l.text).join(' ').toLowerCase()
    const detected = lang === 'auto' ? ((sample.match(/\b(il|della|che|non|sono)\b/g)?.length ?? 0) > (sample.match(/\b(the|and|you|they|with)\b/g)?.length ?? 0) ? 'it' : 'en') : lang
    return { blocks: pdfLinesToBlocks(pages, detected), numPages: doc.numPages }
  } finally {
    void task.destroy()
  }
}

export async function openPdf(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs.getDocument({ data, disableFontFace: true, verbosity: 0 })
}

/** Testo con la posizione (y dall'alto) di ogni pagina, per i moduli compilati come le schede ufficiali */
export async function pdfPositionedPages(data: Uint8Array, maxPages = 60): Promise<{ x: number; y: number; size: number; text: string }[][]> {
  const task = await openPdf(data)
  try {
    const doc = await task.promise
    const pages: { x: number; y: number; size: number; text: string }[][] = []
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n)
      const height = page.getViewport({ scale: 1 }).height
      const content = await page.getTextContent()
      pages.push(content.items.flatMap((i) => ('str' in i && i.str.trim() ? [{ x: i.transform[4] as number, y: height - (i.transform[5] as number), size: i.height, text: i.str }] : [])))
      page.cleanup()
    }
    return pages
  } finally {
    void task.destroy()
  }
}

export async function pdfPageCount(data: Uint8Array): Promise<number> {
  const task = await openPdf(data.slice())
  try {
    return (await task.promise).numPages
  } finally {
    void task.destroy()
  }
}

type OutlineItem = { title: string; items?: OutlineItem[] }

/** Per riconoscere un PDF senza leggerlo tutto: pagine, segnalibri (tre livelli) e testo delle prime pagine */
export async function pdfSignature(data: Uint8Array, samplePages = 3): Promise<{ pages: number; outline: string[]; sample: string }> {
  const task = await openPdf(data.slice())
  try {
    const doc = await task.promise
    const outline: string[] = []
    const walk = (nodes: OutlineItem[] | null | undefined, depth: number) => {
      for (const n of nodes ?? []) {
        outline.push(n.title)
        if (depth < 2) walk(n.items, depth + 1)
      }
    }
    walk((await doc.getOutline()) as OutlineItem[] | null, 0)
    const texts: string[] = []
    for (let n = 1; n <= Math.min(samplePages, doc.numPages); n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      texts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
      page.cleanup()
    }
    return { pages: doc.numPages, outline, sample: texts.join('\n') }
  } finally {
    void task.destroy()
  }
}
