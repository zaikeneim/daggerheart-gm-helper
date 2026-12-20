import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { Library } from '../store/useStore.ts'
import { parseDomainCards, parseEquipment } from './parseCompendium.ts'
import { parseFrames } from './parseFrames.ts'
import { parseTieredEquipment } from './parseTieredEquipment.ts'
import { parseFrameEquipment } from './parseFrameEquipment.ts'
import { parseBeastforms } from './parseBeastforms.ts'
import { cleanLine, parseStatBlocks, slug, type PageText } from './parseStatBlocks.ts'
import { normalizeItalianPage, type BookLang } from './vocab.ts'

/**
 * Lettura del manuale indipendente dal browser: struttura (segnalibri), testo delle
 * pagine e analisi delle sezioni. Usata dall'import nel browser e dagli script di prova.
 */

export type SectionKey = 'statBlocks' | 'equipment' | 'domainCards' | 'frames' | 'beastforms'
export type Ranges = Record<SectionKey, [number, number] | null>

export interface OutlineEntry {
  title: string
  page: number
  depth: number
  /** Figli diretti (titolo e pagina), per le mappe dei frame */
  children: { title: string; page: number }[]
}

type OutlineNode = { title: string; dest: string | unknown[] | null; items: OutlineNode[] }

async function pageOf(doc: PDFDocumentProxy, dest: OutlineNode['dest']): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest
    if (!Array.isArray(explicit) || !explicit[0]) return null
    const ref = explicit[0]
    if (typeof ref === 'number') return ref + 1
    return (await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0])) + 1
  } catch {
    return null
  }
}

/** Segnalibri del PDF in ordine, con la pagina (1-based) di ciascuno */
export async function readOutline(doc: PDFDocumentProxy): Promise<OutlineEntry[]> {
  const out: OutlineEntry[] = []
  const walk = async (nodes: OutlineNode[], depth: number) => {
    for (const n of nodes) {
      const page = await pageOf(doc, n.dest)
      const entry: OutlineEntry = { title: n.title.trim(), page: page ?? 0, depth, children: [] }
      for (const child of n.items ?? []) {
        const p = await pageOf(doc, child.dest)
        if (p) entry.children.push({ title: child.title.trim(), page: p })
      }
      if (page) out.push(entry)
      await walk(n.items ?? [], depth + 1)
    }
  }
  await walk(((await doc.getOutline()) as OutlineNode[] | null) ?? [], 0)
  return out
}

/** SRD 2.0 (regole gratuite): stesse sezioni del manuale con altri segnalibri, e in più Hope & Fear */
export function detectSrd(outline: OutlineEntry[], sample = ''): boolean {
  return outline.some((o) => /^Supplemental Campaign Mechanics$/i.test(o.title)) || /\bDaggerheart SRD\b/.test(sample)
}

export function detectLang(outline: OutlineEntry[], sample = ''): BookLang {
  if (outline.some((o) => /^CAPITOLO\b|^Blocchi Statistiche|^Modelli di Campagna/i.test(o.title))) return 'it'
  if (outline.some((o) => /^Chapter\b|Stat Blocks$/i.test(o.title))) return 'en'
  return /\b(Difficoltà|Speranza|Paura|Capitolo)\b/.test(sample) ? 'it' : 'en'
}

const SECTION_TITLES: Record<SectionKey, { start: RegExp[]; end: RegExp[] }> = {
  // l'italiano ha "CARTE DOMINIO" anche nel capitolo 2: in appendice è scritto "Carte Dominio"
  statBlocks: {
    start: [/^Adversary Stat Blocks$/i, /^Tier 1 Adversaries$/i, /^Blocchi Statistiche degli Avversari$/i],
    // "Chapter Four: Campaign Frames" nei supplementi (Hope & Fear); nell'SRD gli ambienti finiscono prima di "Additional GM Guidance"
    end: [/^Chapter Five/i, /^Chapter \w+: Campaign Frames$/i, /^Campaign Frame/i, /^CAPITOLO CINQUE/i, /^CAPITOLO QUATTRO: Modelli di Campagna$/i, /^Additional GM Guidance$/i],
  },
  equipment: {
    start: [/^Primary Weapon Tables$/i, /^Equipment$/i, /^Tabelle delle Armi Primarie$/i],
    // SRD: l'equipaggiamento finisce dove comincia la parte del GM
    end: [/^Full Example of Play$/i, /^Chapter Three/i, /^CAPITOLO TRE/i, /^Esempio Completo di Gioco$/i, /^Running An Adventure$/i],
  },
  domainCards: {
    // SRD: le carte sono in appendice, fino alla fine del documento
    start: [/^Domain Card Reference$/i, /^Carte Dominio$/, /^Appendix$/i],
    end: [/^Character Sheet$/i, /^Additional Sheets$/i, /^Scheda Personaggio$/i, /^Schede Aggiuntive$/i],
  },
  frames: {
    // SRD: un solo frame ("The Witherwild Campaign Frame"), seguito dalle meccaniche supplementari
    start: [/^Chapter Five/i, /^Chapter \w+: Campaign Frames$/i, /^Campaign Frame Breakdown$/i, /^CAPITOLO CINQUE/i, /^CAPITOLO QUATTRO: Modelli di Campagna$/i, /^The \w+ Campaign Frame$/i],
    end: [/^Supplemental Campaign Mechanics$/i, /^Appendix$/i, /^Domain Card Reference$/i, /^APPENDICE$/i],
  },
  // Forme Bestiali: nelle pagine del Druido, fino alla classe successiva
  beastforms: {
    start: [/^Druid$/i, /^DRUIDO$/],
    end: [/^Guardian$/i, /^FUORILEGGE$/],
  },
}

/** Pagine di ogni sezione del compendio, dai segnalibri */
export function findRanges(outline: OutlineEntry[], numPages: number): Ranges {
  const find = (patterns: RegExp[]) => {
    for (const re of patterns) {
      const entry = outline.find((o) => re.test(o.title))
      if (entry) return entry.page
    }
    return null
  }
  const range = (start: number | null, next: number | null): [number, number] | null =>
    start ? [start, next && next > start ? next - 1 : Math.min(numPages, start + 60)] : null
  const out = {} as Ranges
  for (const key of Object.keys(SECTION_TITLES) as SectionKey[]) {
    out[key] = range(find(SECTION_TITLES[key].start), find(SECTION_TITLES[key].end))
  }
  return out
}

/** Distanza di modifica (Levenshtein) tra due stringhe corte */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return row[b.length]
}

/** Lo slug del frame più vicino se differisce di poco (refusi), altrimenti lo slug com'è */
function closestSlug(s: string, candidates: string[]): string {
  if (candidates.includes(s)) return s
  let best = s
  let bestD = Infinity
  for (const c of candidates) {
    const d = editDistance(s, c)
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return bestD <= 2 ? best : s
}

/**
 * Pagine delle mappe dei frame. Manuale inglese: figli del segnalibro "Campaign Frame Maps".
 * Manuale italiano: pagine consecutive da "Mappe dei Modelli di Campagna", nello stesso ordine dei frame.
 */
export function findMapPages(outline: OutlineEntry[], frameNames: string[]): { frameSlug: string; page: number }[] {
  const en = outline.find((o) => /^Campaign Frame Maps$/i.test(o.title))
  if (en?.children.length) {
    // segnalibri con refusi o numerati ("Regin of…", "Journey to Horizon 2"): si lega al frame più simile, una mappa per frame
    const frameSlugs = frameNames.map(slug)
    const seen = new Set<string>()
    return en.children
      .map((c) => ({ frameSlug: closestSlug(slug(c.title).replace(/-\d+$/, ''), frameSlugs), page: c.page }))
      .filter((m) => (seen.has(m.frameSlug) ? false : (seen.add(m.frameSlug), true)))
  }
  const it = outline.findIndex((o) => /^Mappe dei Modelli di Campagna$/i.test(o.title))
  if (it < 0) return []
  const start = outline[it].page
  const next = outline.slice(it + 1).find((o) => o.page > start)?.page ?? Infinity
  return frameNames.map((name, i) => ({ frameSlug: slug(name), page: start + i })).filter((m) => m.page < next)
}

/** Glifi con un nome noto ma senza Unicode nel font ("three.tnum", "comma.tab"): il testo che rappresentano */
const GLYPH_TEXT: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  comma: ',', period: '.', hyphen: '-', colon: ':', semicolon: ';', slash: '/', plus: '+', minus: '−', percent: '%',
  parenleft: '(', parenright: ')', bracketleft: '[', bracketright: ']', ampersand: '&', exclam: '!', question: '?',
  quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', quotesingle: "'", endash: '–', emdash: '—',
  bullet: '•', multiply: '×', space: ' ', fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', f_f_i: 'ffi', f_f_l: 'ffl', f_i: 'fi', f_l: 'fl',
}

/** Il testo di un glifo dal suo nome nel font, se riconoscibile */
export function glyphText(name: string): string | null {
  const base = name.split('.')[0]
  if (Object.hasOwn(GLYPH_TEXT, base)) return GLYPH_TEXT[base]
  if (/^uni[0-9A-F]{4}$/.test(base)) return String.fromCharCode(parseInt(base.slice(3), 16))
  return /^[A-Za-z]$/.test(base) ? base : null
}

/** Caratteri di controllo: codici di glifi che il font non traduce in Unicode (tabulazione e a capo esclusi) */
// oxlint-disable-next-line no-control-regex -- sono proprio i caratteri da ricostruire
const CONTROL = /[\x00-\x08\x0b-\x1f]/g
// oxlint-disable-next-line no-control-regex
const hasControl = (s: string) => /[\x00-\x08\x0b-\x1f]/.test(s)

/** Ricostruisce i caratteri di controllo di una stringa dai nomi dei glifi del suo font */
export function decodeGlyphs(str: string, differences: readonly (string | undefined)[] | undefined): string {
  return str.replace(CONTROL, (c) => glyphText(differences?.[c.charCodeAt(0)] ?? '') ?? '')
}

/**
 * Testo di una pagina riga per riga. Dove cambia il font all'inizio di una parola
 * (es. nome in grassetto → descrizione) inserisce una tabulazione: i parser che non
 * la usano la trattano come uno spazio.
 *
 * Alcuni PDF (una pagina dell'SRD 2.0) hanno cifre e punteggiatura in glifi senza Unicode, con nomi come
 * "three.tnum": arrivano come caratteri di controllo e si ricostruiscono dai nomi dei glifi del font
 * (serve `fontExtraProperties` nell'apertura del documento).
 */
export async function pageText(doc: PDFDocumentProxy, n: number): Promise<string> {
  const page = await doc.getPage(n)
  const content = await page.getTextContent()
  const items = content.items.filter((item) => 'str' in item)
  const broken = items.some((item) => hasControl(item.str))
  // i font arrivano nella pagina solo con la lista delle operazioni di disegno
  if (broken) await page.getOperatorList().catch(() => undefined)
  const fontOf = (name: string) => (page.commonObjs.has(name) ? (page.commonObjs.get(name) as { differences?: string[] }) : null)
  let out = ''
  let font = ''
  for (const item of items) {
    if (item.str.trim() && item.fontName !== font) {
      if (font && (out === '' || /\s$/.test(out))) out += '\t'
      font = item.fontName
    }
    out += broken && hasControl(item.str) ? decodeGlyphs(item.str, fontOf(item.fontName)?.differences) : item.str
    if (item.hasEOL) out += '\n'
  }
  page.cleanup()
  return out
}

/** Testo della pagina pronto per i parser (pulizia specifica della lingua) */
export function preparePage(text: string, lang: BookLang): string {
  return lang === 'it' ? normalizeItalianPage(text) : text
}

export interface BookParse {
  /** le classi della casa non vengono dai libri */
  library: Omit<Library, 'customClasses'>
  warnings: string[]
}

export function parseBook(pages: PageText[], ranges: Ranges, lang: BookLang): BookParse {
  const pagesIn = (r: [number, number] | null): PageText[] => (r ? pages.filter((p) => p.page >= r[0] && p.page <= r[1]) : pages)
  const stat = parseStatBlocks(pagesIn(ranges.statBlocks), lang)
  const equipment = parseEquipment(pagesIn(ranges.equipment), lang)
  const domainCards = parseDomainCards(pagesIn(ranges.domainCards), lang)
  const campaignFrames = parseFrames(pagesIn(ranges.frames), lang)
  const tiered = parseTieredEquipment(pages, lang)
  const frameEquipment = parseFrameEquipment(pages, lang)
  const beastforms = parseBeastforms(pagesIn(ranges.beastforms))
  const warnings = [...stat.warnings]
  if (campaignFrames.length === 0) warnings.push('Nessun campaign frame trovato.')
  if (domainCards.length === 0) warnings.push('Nessuna carta dominio trovata.')
  if (equipment.weapons.length === 0) warnings.push('Nessuna arma trovata.')
  return {
    library: {
      adversaries: stat.adversaries,
      environments: stat.environments,
      domainCards,
      weapons: [...equipment.weapons, ...tiered.weapons, ...frameEquipment.weapons],
      armors: [...equipment.armors, ...tiered.armors, ...frameEquipment.armors],
      loot: equipment.loot,
      campaignFrames,
      beastforms,
    },
    warnings,
  }
}

// --- Indice per la ricerca nel manuale -------------------------------------------

export interface BookPage {
  /** Pagina del PDF (1-based) */
  page: number
  /** Numero stampato sulla pagina, se riconosciuto dal piè di pagina */
  label: string
  /** Capitolo e paragrafo dai segnalibri */
  section: string
  text: string
}

export interface BookIndex {
  lang: BookLang
  title: string
  pages: BookPage[]
}

const FOOTER_NUMBER = /^(\d{1,3})\s*(?:Chapter|Capitolo|Appendix|Appendice)\b|\b(?:Chapter|Capitolo)\s+\d+:.*?(\d{1,3})$/

/** Testo di una pagina in paragrafi leggibili, con il numero di pagina stampato */
export function indexPage(page: number, raw: string, outline: OutlineEntry[]): BookPage {
  const lines = raw.split(/\r?\n/).map(cleanLine).filter(Boolean)
  let label = ''
  const kept: string[] = []
  for (const line of lines) {
    const m = line.match(FOOTER_NUMBER)
    if (m && line.length < 80) {
      label = m[1] ?? m[2] ?? ''
      continue
    }
    kept.push(line)
  }
  const path: string[] = []
  for (const o of outline) {
    if (o.page > page) continue
    path[o.depth] = o.title
    path.length = o.depth + 1
  }
  let text = ''
  for (const line of kept) {
    if (!text) text = line
    else if (/[.:!?]$/.test(text) && /^[A-ZÀ-Ý•]/.test(line)) text += `\n${line}`
    else text += ` ${line}`
  }
  return { page, label: label || String(page), section: path.filter(Boolean).join(' › '), text }
}
