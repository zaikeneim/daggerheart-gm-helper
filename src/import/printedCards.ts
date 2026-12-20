/**
 * Carte stampabili dell'edizione italiana (PDF con nove carte per pagina e il codice
 * "DH MB n/270" in fondo a ogni carta). Testo e immagini restano nel browser dell'utente.
 */
import { ANCESTRY_NAMES, CLASSES, COMMUNITY_NAMES, DOMAINS } from '../rules/constants.ts'
import type { DomainCardType } from '../types.ts'
import { canonicalHopeFearName } from '../rules/hopeFearNames.ts'

export type PrintedCardKind = 'subclass' | 'ancestry' | 'community' | 'domain' | 'transformation'
export type PrintedDeck = 'core' | 'hope-fear'
export type SubclassStage = 'foundation' | 'specialization' | 'mastery'

export interface PrintedCardFeature {
  name: string
  text: string
}

export interface PrintedCard {
  code: number
  /** Assente nei salvataggi precedenti: manuale base. Il codice può ripetersi fra mazzi. */
  deck?: PrintedDeck
  /** Immagine di questa importazione, distinta anche da una versione precedente dello stesso mazzo. */
  imageId?: string
  kind: PrintedCardKind
  /** Nome con cui l'app la riconosce: origine e comunità dell'edizione italiana, sottoclasse, carta dominio */
  name: string
  /** Titolo come stampato sulla carta */
  title: string
  stage?: SubclassStage
  spellcastTrait?: string
  level?: number
  recallCost?: number
  cardType?: DomainCardType
  /** Dominio dedotto dalla posizione nel mazzo (le carte non lo scrivono) */
  domain?: string
  description: string
  /** Privilegi nell'ordine della carta: per le origini il primo è il superiore, il secondo l'inferiore */
  features: PrintedCardFeature[]
  text: string
  page: number
  /** Riquadro della carta in punti PDF, dall'angolo in alto a sinistra della pagina */
  rect: { x: number; y: number; w: number; h: number }
}

export interface PrintedCardsIndex {
  version: 1
  fileName: string
  importedAt: number
  cards: PrintedCard[]
  sources?: { deck: PrintedDeck; fileName: string; importedAt: number }[]
}

/** Elemento di testo di pdf.js ridotto a posizione (y dal basso, come nel PDF) e altezza */
export interface TextBit {
  str: string
  x: number
  y: number
  size: number
  /** Larghezza del frammento: serve a rimettere gli spazi tra parti in grassetto o corsivo */
  w?: number
}

/** Unisce i frammenti di una riga, con uno spazio dove c'è un vuoto tra un frammento e l'altro */
export function joinBits(bits: TextBit[]): string {
  let out = ''
  let prev: TextBit | null = null
  for (const b of bits) {
    if (prev && prev.w !== undefined) {
      const gap = b.x - (prev.x + prev.w)
      if (gap > prev.size * 0.15 && !/\s$/.test(out) && !/^\s/.test(b.str)) out += ' '
    }
    out += b.str
    prev = b
  }
  return out
}

export interface CardLine {
  text: string
  size: number
}

/** Misure della griglia 3×3 rispetto al piè di carta "DH MB n/270" */
const CELL = { width: 197, height: 269, footerDx: 82, footerDy: 17 }

export const FOOTER_RE = /DH\s*(?:MB|HF)\s*(\d{1,3})\s*\/\s*(\d{1,3})/

/** Riquadro della carta a partire dalla posizione del suo codice */
export function cardRect(footer: { x: number; y: number }, pageHeight: number): PrintedCard['rect'] {
  const left = footer.x - CELL.footerDx
  const bottom = footer.y - CELL.footerDy
  return { x: Math.max(0, left), y: Math.max(0, pageHeight - bottom - CELL.height), w: CELL.width, h: CELL.height }
}

/** Righe di testo di una carta, dall'alto in basso */
export function cardLines(bits: TextBit[], rect: PrintedCard['rect'], pageHeight: number): CardLine[] {
  const bottom = pageHeight - rect.y - rect.h
  const top = pageHeight - rect.y
  const inside = bits.filter((b) => b.str.trim() && b.x >= rect.x - 2 && b.x < rect.x + rect.w && b.y >= bottom && b.y <= top)
  const lines: { y: number; bits: TextBit[] }[] = []
  for (const b of inside) {
    const line = lines.find((l) => Math.abs(l.y - b.y) <= 2)
    if (line) line.bits.push(b)
    else lines.push({ y: b.y, bits: [b] })
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map((l) => ({
      text: joinBits(l.bits.sort((a, b) => a.x - b.x))
        .replace(/\s+/g, ' ')
        .trim(),
      size: Math.round(Math.max(...l.bits.map((b) => b.size))),
    }))
    .filter((l) => l.text)
}

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ﬁ]/g, 'fi')
    .replace(/[ﬂ]/g, 'fl')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const compact = (s: string) => fold(s).replace(/[^a-z]/g, '')

/** Righe decorative ripetute ("O R I G I N E", "C O M U N I TÀ") */
function isDecoration(text: string): boolean {
  const c = compact(text)
  return /^(origine)+$/.test(c) || /^(comunita)+$/.test(c) || c === 'trasformazione' || /^(incantesimo|abilita|grimorio){2,}$/.test(c) || /^[▵△▲]+$/.test(text.trim()) || FOOTER_RE.test(text)
}

/** Le carte scrivono le origini al plurale ("Giganti", "Orchi") */
const ANCESTRY_PLURALS: Record<string, string> = {
  nani: 'Nano',
  elfi: 'Elfo',
  fatati: 'Fatato',
  fauni: 'Fauno',
  giganti: 'Gigante',
  umani: 'Umano',
  orchi: 'Orco',
}

function titleCase(s: string): string {
  return fold(s).replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
}

export function ancestryName(title: string): string {
  const f = fold(canonicalHopeFearName(title, 'ancestry'))
  if (ANCESTRY_PLURALS[f]) return ANCESTRY_PLURALS[f]
  const hit = ANCESTRY_NAMES.find(([it, en]) => fold(it) === f || fold(en) === f)
  return hit ? hit[0] : titleCase(title)
}

export function communityName(title: string): string {
  const f = fold(canonicalHopeFearName(title, 'community'))
  const hit = COMMUNITY_NAMES.find(([it, en]) => fold(it) === f || fold(en) === f)
  return hit ? hit[0] : titleCase(title)
}

export function subclassName(title: string): string {
  const c = compact(canonicalHopeFearName(title, 'subclass'))
  for (const cls of Object.values(CLASSES)) for (const s of cls.subclasses) if (compact(s) === c) return s
  return titleCase(title)
}

const STAGES: Record<string, SubclassStage> = { 'privilegio base': 'foundation', specializzazione: 'specialization', maestria: 'mastery' }
const CARD_TYPES: Record<string, DomainCardType> = { incantesimo: 'Spell', abilita: 'Ability', grimorio: 'Grimoire' }

/** Inizio di un privilegio: "Nome del Privilegio: testo" */
const FEATURE_RE = /^([A-ZÀ-ÖØ-Ý][^:.!?•]{1,45}):\s*(.*)$/

function splitFeatures(lines: string[]): { description: string; features: PrintedCardFeature[] } {
  const features: PrintedCardFeature[] = []
  const description: string[] = []
  for (const line of lines) {
    const m = line.match(FEATURE_RE)
    if (m) features.push({ name: m[1].trim(), text: m[2].trim() })
    else if (features.length) features[features.length - 1].text = joinLine(features[features.length - 1].text, line)
    else description.push(line)
  }
  return { description: description.reduce(joinLine, ''), features }
}

/** Unisce le righe spezzate, anche le parole con il trattino a capo */
function joinLine(a: string, b: string): string {
  if (!a) return b
  if (b.startsWith('•')) return `${a}\n${b}`
  if (/[a-zà-ù]-$/.test(a)) return a.slice(0, -1) + b
  return `${a} ${b}`
}

/** Dominio delle carte 82–270: nove blocchi di 21 carte nell'ordine dei domini */
export function domainByCode(code: number, total: number): string | undefined {
  if (total === 63 && code >= 43 && code <= 63) return 'Dread'
  if (total !== 270 || code < 82) return undefined
  return DOMAINS[Math.floor((code - 82) / 21)]
}

/** Scritte decorative finite dentro una riga di testo */
const INLINE_DECORATION = /(?:O R I G I N E|C O M U N I T\s?À)+/g

export function parsePrintedCard(code: number, total: number, page: number, rect: PrintedCard['rect'], raw: CardLine[]): PrintedCard | null {
  const lines = raw
    .filter((l) => !isDecoration(l.text))
    .map((l) => ({ ...l, text: l.text.replace(INLINE_DECORATION, '').trim() }))
    .filter((l) => l.text)
  if (lines.length < 2) return null
  const base = { code, page, rect, text: lines.map((l) => l.text).join('\n') }
  const first = compact(raw.find((l) => !/^[▵△▲]+$/.test(l.text.trim()))?.text ?? '')

  if (first.startsWith('origine') || first.startsWith('comunita') || first === 'trasformazione') {
    const kind: PrintedCardKind = first.startsWith('origine') ? 'ancestry' : first.startsWith('comunita') ? 'community' : 'transformation'
    const titleIndex = lines.reduce((best, l, i) => (l.size > lines[best].size ? i : best), 0)
    let titleEnd = titleIndex + 1
    while (titleEnd < lines.length && lines[titleEnd].size === lines[titleIndex].size) titleEnd++
    const title = lines.slice(titleIndex, titleEnd).map((l) => l.text).join(' ')
    const { description, features } = splitFeatures(lines.slice(titleEnd).map((l) => l.text))
    return { ...base, kind, title, name: kind === 'ancestry' ? ancestryName(title) : kind === 'community' ? communityName(title) : titleCase(title), description, features }
  }

  const stage = STAGES[fold(lines[1]?.text ?? '')]
  if (stage) {
    const title = lines[0].text
    let rest = lines.slice(2).map((l) => l.text)
    const trait = rest[0]?.match(/^TRATTO DA INCANTATORE:\s*(.+)$/i)
    if (trait) rest = rest.slice(1)
    const { features } = splitFeatures(rest)
    return { ...base, kind: 'subclass', title, name: subclassName(title), stage, spellcastTrait: trait ? titleCase(trait[1]) : undefined, description: '', features }
  }

  const lv = lines[0].text.match(/^(\d{1,2})(?:\s+(\d))?$/)
  if (lv) {
    let i = 1
    let recall = lv[2] !== undefined ? parseInt(lv[2], 10) : undefined
    if (recall === undefined && /^\d$/.test(lines[1]?.text ?? '')) {
      recall = parseInt(lines[1].text, 10)
      i = 2
    }
    const cardType = CARD_TYPES[fold(lines[i]?.text ?? '')]
    if (cardType) {
      const title = lines[i + 1]?.text ?? ''
      return {
        ...base,
        kind: 'domain',
        title,
        name: titleCase(title),
        level: parseInt(lv[1], 10),
        recallCost: recall ?? 0,
        cardType,
        domain: domainByCode(code, total),
        description: lines
          .slice(i + 2)
          .map((l) => l.text)
          .reduce(joinLine, ''),
        features: [],
      }
    }
  }
  return null
}

/** Carte di una pagina a partire dagli elementi di testo di pdf.js */
export function parsePrintedPage(page: number, pageHeight: number, bits: TextBit[]): { cards: PrintedCard[]; total: number } {
  const cards: PrintedCard[] = []
  let total = 0
  for (const b of bits) {
    const m = b.str.match(FOOTER_RE)
    if (!m) continue
    total = parseInt(m[2], 10)
    const rect = cardRect(b, pageHeight)
    const card = parsePrintedCard(parseInt(m[1], 10), total, page, rect, cardLines(bits, rect, pageHeight))
    if (card) cards.push(/DH\s*HF/.test(b.str) ? { ...card, deck: 'hope-fear' } : card)
  }
  return { cards, total }
}

// --- Importazione nel browser ------------------------------------------------------------

export interface PrintedCardsProgress {
  done: number
  total: number
}

export async function openPdf(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs.getDocument({ data, disableFontFace: true, verbosity: 0 })
}

type PdfDocument = Awaited<Awaited<ReturnType<typeof openPdf>>['promise']>
type PdfPage = Awaited<ReturnType<PdfDocument['getPage']>>

/** Testo posizionato di una pagina, con le dimensioni in punti */
export interface PdfPageText {
  page: number
  width: number
  height: number
  bits: TextBit[]
}

/** Testo di tutte le pagine del documento, una alla volta */
export async function readPageTexts(doc: PdfDocument, onProgress?: (p: { done: number; total: number }) => void): Promise<PdfPageText[]> {
  const pages: PdfPageText[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    onProgress?.({ done: n, total: doc.numPages })
    const page = await doc.getPage(n)
    const viewport = page.getViewport({ scale: 1 })
    pages.push({ page: n, width: viewport.width, height: viewport.height, bits: await pageTextBits(page) })
    page.cleanup()
  }
  return pages
}

export interface TextLine {
  y: number
  size: number
  bits: TextBit[]
  text: string
}

/** Righe di testo dall'alto in basso; i frammenti di una riga in ordine di x */
export function linesOf(bits: TextBit[]): TextLine[] {
  const rows: { y: number; bits: TextBit[] }[] = []
  for (const b of bits) {
    if (!b.str.trim()) continue
    const row = rows.find((r) => Math.abs(r.y - b.y) <= 2)
    if (row) row.bits.push(b)
    else rows.push({ y: b.y, bits: [b] })
  }
  return rows
    .map((r) => {
      const sorted = r.bits.sort((a, b) => a.x - b.x)
      return {
        y: Math.max(...sorted.map((b) => b.y)),
        size: Math.max(...sorted.map((b) => b.size)),
        bits: sorted,
        text: joinBits(sorted).replace(/\s+/g, ' ').trim(),
      }
    })
    .filter((l) => l.text)
    .sort((a, b) => b.y - a.y)
}

/** Testo di una pagina come elementi posizionati (y dal basso) */
export async function pageTextBits(page: PdfPage): Promise<TextBit[]> {
  const content = await page.getTextContent()
  return content.items
    .filter((i): i is typeof i & { str: string; transform: number[]; height: number; width: number } => 'str' in i)
    .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], size: i.height, w: i.width }))
}

/** Scala di rendering delle immagini delle carte (≈ 400×550 px) */
const RENDER_SCALE = 2

/** Disegna la pagina e ne ritaglia i riquadri (punti PDF dall'angolo in alto a sinistra) come JPEG */
export async function renderCrops(page: PdfPage, rects: PrintedCard['rect'][]): Promise<Blob[]> {
  const viewport = page.getViewport({ scale: RENDER_SCALE })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Il browser non può disegnare il PDF.')
  // intento "print": niente requestAnimationFrame, così l'import continua anche a scheda nascosta
  await page.render({ canvas, canvasContext: context, viewport, intent: 'print' }).promise
  const blobs: Blob[] = []
  for (const r of rects) {
    const crop = document.createElement('canvas')
    crop.width = Math.round(r.w * RENDER_SCALE)
    crop.height = Math.round(r.h * RENDER_SCALE)
    crop.getContext('2d')!.drawImage(canvas, r.x * RENDER_SCALE, r.y * RENDER_SCALE, crop.width, crop.height, 0, 0, crop.width, crop.height)
    blobs.push(await new Promise<Blob>((resolve, reject) => crop.toBlob((b) => (b ? resolve(b) : reject(new Error('Ritaglio della carta non riuscito.'))), 'image/jpeg', 0.85)))
  }
  return blobs
}

/**
 * Legge il PDF delle carte stampabili: restituisce l'indice e, per ogni carta, l'immagine ritagliata
 * dalla pagina. Non salva nulla: se ne occupa chi chiama.
 */
export async function readPrintedCards(
  file: File,
  onCard: (card: PrintedCard, image: Blob) => Promise<void>,
  onProgress?: (p: PrintedCardsProgress) => void,
): Promise<PrintedCardsIndex> {
  const task = await openPdf(new Uint8Array(await file.arrayBuffer()))
  try {
    const doc = await task.promise
    const cards: PrintedCard[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.({ done: n, total: doc.numPages })
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const parsed = parsePrintedPage(n, base.height, await pageTextBits(page))
      if (n === 1 && parsed.cards.length === 0) {
        throw new Error('Non sembra il PDF delle carte stampabili: manca il codice "DH MB" o "DH HF" in fondo alle carte, o il PDF è solo immagini.')
      }
      if (parsed.cards.length === 0) continue
      const images = await renderCrops(page, parsed.cards.map((card) => card.rect))
      for (const [i, card] of parsed.cards.entries()) {
        await onCard(card, images[i])
        cards.push(card)
      }
      page.cleanup()
    }
    return { version: 1, fileName: file.name, importedAt: Date.now(), cards: cards.sort((a, b) => a.code - b.code) }
  } finally {
    void task.destroy()
  }
}
