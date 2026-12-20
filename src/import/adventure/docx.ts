import type { DocBlock } from './docBlocks.ts'
import { readZipText, ZipError } from './zip.ts'

/**
 * Documento Word (.docx) → blocchi. Si usano gli stili del documento:
 * - "Titolo 1/2/3" / "Heading 1/2/3" (o il livello di struttura) → titoli
 * - stili di citazione ("Block Text", "Quote", "Citazione"…) → testo da leggere
 * - frasi iniziali in grassetto → attacco della voce (luoghi, PNG, epiloghi)
 * - tabelle → tabelle
 * Il parsing è testuale (niente DOM), così funziona anche nei test.
 */

interface StyleInfo {
  name: string
  basedOn?: string
  outline?: number
  bold?: boolean
}

const READ_ALOUD_STYLE = /(block ?text|testo (?:del )?blocco|quote|citazione|read.?aloud|da leggere|boxed)/i

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`${name}="([^"]*)"`))?.[1]
}

/** Valore on/off di una proprietà ("<w:b/>", "<w:b w:val="0"/>") */
function flag(xml: string, tag: string): boolean | undefined {
  const m = xml.match(new RegExp(`<w:${tag}(?:\\s[^>]*)?/?>`))
  if (!m) return undefined
  const v = attr(m[0], 'w:val')
  return v === undefined || !/^(0|false|off|none)$/i.test(v)
}

export function parseStyles(stylesXml: string | null): Map<string, StyleInfo> {
  const styles = new Map<string, StyleInfo>()
  if (!stylesXml) return styles
  for (const m of stylesXml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    const id = attr(m[1], 'w:styleId')
    if (!id) continue
    const body = m[2]
    const name = body.match(/<w:name w:val="([^"]*)"/)?.[1] ?? id
    const basedOn = body.match(/<w:basedOn w:val="([^"]*)"/)?.[1]
    const outline = body.match(/<w:outlineLvl w:val="(\d)"/)?.[1]
    const rPr = body.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? ''
    styles.set(id, { name, basedOn, outline: outline !== undefined ? parseInt(outline, 10) : undefined, bold: flag(rPr, 'b') })
  }
  return styles
}

/** Risale la catena "basato su" (massimo 6 livelli) */
function styleChain(styles: Map<string, StyleInfo>, id: string | undefined): (StyleInfo & { id: string })[] {
  const out: (StyleInfo & { id: string })[] = []
  let cur = id
  for (let i = 0; cur && i < 6; i++) {
    const s = styles.get(cur)
    out.push({ ...(s ?? { name: cur }), id: cur })
    cur = s?.basedOn
  }
  return out
}

function headingLevel(chain: (StyleInfo & { id: string })[], pPr: string): 1 | 2 | 3 | null {
  const direct = pPr.match(/<w:outlineLvl w:val="(\d)"/)?.[1]
  const fromOutline = (n: number) => (n <= 8 ? (Math.min(n + 1, 3) as 1 | 2 | 3) : null)
  if (direct !== undefined) return fromOutline(parseInt(direct, 10))
  for (const s of chain) {
    const label = `${s.name} ${s.id}`
    if (/^(title|titolo)$/i.test(s.name.trim())) return 1
    const m = label.match(/(?:heading|titolo|intestazione|überschrift|titre)\s*(\d)/i)
    if (m) return Math.min(parseInt(m[1], 10), 3) as 1 | 2 | 3
    if (s.outline !== undefined) return fromOutline(s.outline)
  }
  return null
}

function runText(run: string): string {
  let out = ''
  for (const m of run.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br(?:\s[^>]*)?\/>|<w:cr\/>/g)) {
    if (m[1] !== undefined) out += decodeEntities(m[1])
    else if (m[0].startsWith('<w:tab')) out += ' '
    else out += '\n'
  }
  return out
}

function runIsBold(run: string, styles: Map<string, StyleInfo>): boolean {
  const rPr = run.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? ''
  const direct = flag(rPr, 'b')
  if (direct !== undefined) return direct
  const rStyle = rPr.match(/<w:rStyle w:val="([^"]*)"/)?.[1]
  if (!rStyle) return false
  return styleChain(styles, rStyle).some((s) => s.bold === true || /strong|bold|grassetto|forte/i.test(`${s.name} ${s.id}`))
}

interface Paragraph {
  text: string
  styleId?: string
  pPr: string
  /** Testo delle frasi iniziali in grassetto */
  boldLead: string
  allBold: boolean
}

function parseParagraph(xml: string, styles: Map<string, StyleInfo>): Paragraph {
  const pPr = xml.match(/<w:pPr>([\s\S]*?)<\/w:pPr>/)?.[1] ?? ''
  const styleId = pPr.match(/<w:pStyle w:val="([^"]*)"/)?.[1]
  let text = ''
  let boldLead = ''
  let leading = true
  let allBold = true
  // le "hyperlink" contengono run: si leggono tutti i run in ordine
  for (const m of xml.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
    const t = runText(m[1])
    if (!t) continue
    const bold = runIsBold(m[1], styles)
    if (t.trim()) {
      if (!bold) allBold = false
      if (leading && bold) boldLead += t
      else if (t.trim()) leading = false
    } else if (leading && boldLead) {
      boldLead += t
    }
    text += t
  }
  return { text, styleId, pPr, boldLead, allBold: allBold && text.trim().length > 0 }
}

export function wordXmlToBlocks(documentXml: string, stylesXml: string | null = null): DocBlock[] {
  const styles = parseStyles(stylesXml)
  const body = documentXml.match(/<w:body>([\s\S]*)<\/w:body>/)?.[1] ?? documentXml
  const blocks: DocBlock[] = []
  for (const m of body.matchAll(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)) {
    const xml = m[0]
    if (xml.startsWith('<w:tbl')) {
      const rows: string[][] = []
      for (const tr of xml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
        const cells: string[] = []
        for (const tc of tr[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)) {
          const paras = [...tc[1].matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map((p) => parseParagraph(p[0], styles).text.trim())
          cells.push(paras.filter(Boolean).join(' '))
        }
        if (cells.some(Boolean)) rows.push(cells)
      }
      if (rows.length) blocks.push({ kind: 'table', rows })
      continue
    }
    const p = parseParagraph(xml, styles)
    const text = p.text.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').trim()
    if (!text) continue
    const chain = styleChain(styles, p.styleId)
    const level = headingLevel(chain, p.pPr)
    if (level) {
      blocks.push({ kind: 'heading', level, text: text.replace(/\n/g, ' ') })
      continue
    }
    const style = chain.some((s) => READ_ALOUD_STYLE.test(`${s.name} ${s.id}`)) ? 'readAloud' : 'body'
    const lead = p.boldLead.trim()
    // un attacco in grassetto conta solo se non è tutto il paragrafo ed è breve
    if (lead && !p.allBold && lead.length <= 120 && text.startsWith(lead)) {
      blocks.push({ kind: 'para', text, style, leadIn: lead })
    } else {
      blocks.push({ kind: 'para', text, style })
    }
  }
  return blocks
}

export async function docxToBlocks(bytes: Uint8Array): Promise<DocBlock[]> {
  const documentXml = await readZipText(bytes, 'word/document.xml')
  if (!documentXml) throw new ZipError('Il file non sembra un documento Word (.docx).')
  const stylesXml = await readZipText(bytes, 'word/styles.xml')
  return wordXmlToBlocks(documentXml, stylesXml)
}
