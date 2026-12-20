/**
 * Classi e carte homebrew da PDF con l'impaginazione ufficiale (The Void, materiali fatti con i modelli del kit
 * homebrew): scheda della classe, guida del personaggio, carte sottoclasse e carte dominio in griglia. Il testo e le
 * immagini restano nel browser dell'utente: qui ci sono solo le regole per riconoscerli.
 */
import { DOMAINS, TRAITS } from '../rules/constants.ts'
import { sanitizeCustomClass } from '../rules/classes.ts'
import type { HomebrewDomain, HomebrewLibrary } from '../rules/homebrew.ts'
import type { ClassFeatureText, CustomClass, CustomSubclass, DomainCard, DomainCardType, SubclassStageId, TraitKey } from '../types.ts'
import { HOME_BREW_FORMAT, type HomebrewPackage } from './homebrewPackage.ts'
import { joinBits, linesOf, type PdfPageText, type TextBit, type TextLine as Line } from './printedCards.ts'
import { canonicalDomain, titleCaseName, type BookLang } from './vocab.ts'
import { HOMEBREW_CARD_IMAGE_PREFIX } from '../storage/storageInfo.ts'

export type { PdfPageText }

/** Riquadro in punti PDF dall'angolo in alto a sinistra della pagina */
export interface PdfRect {
  x: number
  y: number
  w: number
  h: number
}

export interface HomebrewCardDraft {
  name: string
  level: number
  recallCost: number
  type: DomainCardType
  text: string
  /** Dall'etichetta laterale della pagina («BLOOD DOMAIN»); vuoto se manca */
  domain: string
  page: number
  rect: PdfRect
}

export interface HomebrewPdfContent {
  /** Nome della classe dalla scheda o dall'etichetta delle sottoclassi */
  className: string
  /** Domini scritti sotto il nome della classe, come stampati */
  domains: string[]
  evasion?: number
  hopeFeature?: ClassFeatureText
  features: ClassFeatureText[]
  subclasses: CustomSubclass[]
  backgroundQuestions: string[]
  connections: string[]
  /** Consigli della guida (tratti, equipaggiamento, descrizione) */
  guide: string
  cards: HomebrewCardDraft[]
  /** Riga ripetuta in fondo alle pagine, per esempio «The Void 2026-07-09 | Terms at …» */
  source: string
  lang: BookLang
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/** Righe spezzate in paragrafi: un vuoto più alto del solito o un punto elenco vanno a capo */
function prose(lines: Line[]): string {
  let out = ''
  let prev: Line | undefined
  for (const l of lines) {
    if (!out) out = l.text
    else if (l.text.startsWith('•') || (prev && prev.y - l.y > Math.max(prev.size, l.size) * 1.45)) out += `\n${l.text}`
    else if (/\p{Ll}-$/u.test(out) && /^\p{Ll}/u.test(l.text)) out = out.slice(0, -1) + l.text
    else if (/\p{L}-$/u.test(out)) out += l.text
    else out += ` ${l.text}`
    prev = l
  }
  return out.trim()
}

/** Nome del privilegio in grassetto a inizio riga: «Shadowed Grit.» seguito dal testo */
function featureName(line: Line): string | null {
  if (line.bits.length < 2) return null
  const first = line.bits[0].str.trim()
  const next = line.bits[1].str.trim()
  if (!/^\p{Lu}[^.:!?•]{0,60}[.:]$/u.test(first) || first.split(/\s+/).length > 7 || !/^["“‘(]?\p{Lu}/u.test(next)) return null
  return first.slice(0, -1).trim()
}

/** Privilegi nell'ordine della carta; il testo prima del primo nome resta senza nome */
function splitFeatures(lines: Line[]): ClassFeatureText[] {
  const groups: { name: string; lines: Line[] }[] = []
  for (const l of lines) {
    const name = featureName(l)
    if (name !== null) groups.push({ name, lines: [{ ...l, bits: l.bits.slice(1), text: joinBits(l.bits.slice(1)).replace(/\s+/g, ' ').trim() }] })
    else if (groups.length) groups[groups.length - 1].lines.push(l)
    else groups.push({ name: '', lines: [l] })
  }
  return groups.map((g) => ({ name: g.name, text: prose(g.lines) })).filter((f) => f.name || f.text)
}

const CARD_TYPES: Record<string, DomainCardType> = { spell: 'Spell', incantesimo: 'Spell', ability: 'Ability', abilita: 'Ability', grimoire: 'Grimoire', grimorio: 'Grimoire' }
const STAGES: Record<string, SubclassStageId> = {
  foundation: 'foundation',
  'privilegio base': 'foundation',
  specialization: 'specialization',
  specializzazione: 'specialization',
  mastery: 'mastery',
  maestria: 'mastery',
}
const ITALIAN_LABELS = new Set(['incantesimo', 'abilita', 'grimorio', 'privilegio base', 'specializzazione', 'maestria'])
const SPELLCAST_RE = /^(?:spellcast trait|tratto da incantatore)\s*:\s*(.+)$/i
const OF_IT = "(?:(?:di|del|dello|della|delle|dei|degli)\\s+|dell['’]\\s*)?"
const DOMAIN_LABEL_RE = new RegExp(`^(?:(.+?)\\s+domain|dominio\\s+${OF_IT}(.+))$`, 'i')
const SUBCLASS_LABEL_RE = new RegExp(`^(?:(.+?)\\s+subclasses|sottoclassi\\s+${OF_IT}(.+))$`, 'i')

/** Dimensioni di una carta da gioco (2,5 × 3,5 pollici) quando la pagina ne ha una sola per lato */
const CARD = { w: 180, h: 252 }

/** Passo della griglia: la distanza più piccola fra due colonne (o righe) di carte */
function pitch(values: number[], fallback: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  const groups: number[][] = []
  for (const v of sorted) {
    const last = groups[groups.length - 1]
    if (last && v - last[last.length - 1] < 40) last.push(v)
    else groups.push([v])
  }
  // mediana del gruppo: una carta col testo lungo ha l'etichetta più in alto delle altre
  const centers = groups.map((g) => g[Math.floor(g.length / 2)])
  const gaps = centers.slice(1).map((c, i) => c - centers[i]).filter((g) => g >= 100)
  return gaps.length ? Math.min(...gaps) : fallback
}

/**
 * Passi della griglia. L'etichetta del tipo è centrata in orizzontale, quindi il passo fra le colonne è affidabile;
 * in verticale la sua altezza cambia con il testo, perciò l'altezza segue la proporzione delle carte (2,5 × 3,5).
 * Pochi punti di differenza dalla carta standard sono arrotondamenti dell'impaginazione.
 */
function gridPitch(anchors: TextBit[]): { px: number; py: number } {
  const measured = pitch(anchors.map((a) => center(a).x), CARD.w)
  const px = Math.abs(measured - CARD.w) <= 3 ? CARD.w : measured
  return { px, py: (px * CARD.h) / CARD.w }
}

/** Riquadro della carta che contiene il punto (x, y dal basso), in una griglia centrata nella pagina */
function cellOf(page: PdfPageText, px: number, py: number, point: { x: number; y: number }): PdfRect {
  const cols = Math.max(1, Math.floor(page.width / px))
  const rows = Math.max(1, Math.floor(page.height / py))
  const mx = (page.width - cols * px) / 2
  const my = (page.height - rows * py) / 2
  const col = Math.min(cols - 1, Math.max(0, Math.floor((point.x - mx) / px)))
  const row = Math.min(rows - 1, Math.max(0, Math.floor((page.height - point.y - my) / py)))
  return { x: mx + col * px, y: my + row * py, w: px, h: py }
}

function insideCell(page: PdfPageText, rect: PdfRect, b: TextBit): boolean {
  const top = page.height - b.y
  return b.x >= rect.x - 2 && b.x < rect.x + rect.w && top >= rect.y && top <= rect.y + rect.h
}

/** Centro di un frammento di testo (y dal basso) */
const center = (b: TextBit) => ({ x: b.x + (b.w ?? 0) / 2, y: b.y + b.size / 2 })

/** La riga della carta che contiene l'etichetta usata come ancora */
const anchorLine = (cell: Line[], anchor: TextBit) => cell.findIndex((l) => l.bits.includes(anchor))

/** Testi ripetuti in molte pagine (piè di pagina, crediti): non sono contenuto */
function boilerplate(pages: PdfPageText[]): { texts: Set<string>; source: string } {
  const seen = new Map<string, Set<number>>()
  for (const p of pages)
    for (const b of p.bits) {
      const t = b.str.trim()
      if (t.length < 12) continue
      seen.set(t, (seen.get(t) ?? new Set()).add(p.page))
    }
  const minPages = Math.min(3, pages.length)
  const repeated = [...seen].filter(([, on]) => on.size >= Math.max(2, minPages))
  const source = repeated.sort((a, b) => b[1].size - a[1].size)[0]?.[0] ?? ''
  return { texts: new Set(repeated.map(([t]) => t)), source }
}

const titleOf = (text: string, lang: BookLang) => titleCaseName(text.replace(/\s+/g, ' ').trim(), lang)

function domainCards(page: PdfPageText, bits: TextBit[], domain: string, lang: BookLang): HomebrewCardDraft[] {
  const anchors = bits.filter((b) => CARD_TYPES[fold(b.str)])
  if (!anchors.length) return []
  const { px, py } = gridPitch(anchors)
  const cards: HomebrewCardDraft[] = []
  for (const anchor of anchors) {
    const rect = cellOf(page, px, py, center(anchor))
    const cellBits = bits.filter((b) => insideCell(page, rect, b))
    const cell = linesOf(cellBits)
    const i = anchorLine(cell, anchor)
    if (i < 0 || !CARD_TYPES[fold(cell[i].text)]) continue
    // livello (il numero più grande) e costo di richiamo, sopra l'etichetta del tipo
    const numbers = cellBits.filter((b) => /^\d{1,2}$/.test(b.str.trim()) && b.y > anchor.y).sort((a, b) => b.size - a.size)
    const level = numbers[0] ? parseInt(numbers[0].str, 10) : NaN
    if (!(level >= 1 && level <= 10)) continue
    const after = cell.slice(i + 1)
    if (!after.length) continue
    const body = after.slice(1).map((l) => l.size)
    const bodySize = body.length ? body.sort((a, b) => a - b)[Math.floor(body.length / 2)] : after[0].size
    let end = 1
    while (end < after.length && after[0].size > bodySize && Math.abs(after[end].size - after[0].size) < 0.3) end++
    cards.push({
      name: titleOf(after.slice(0, end).map((l) => l.text).join(' '), lang),
      level,
      recallCost: numbers[1] ? parseInt(numbers[1].str, 10) : 0,
      type: CARD_TYPES[fold(anchor.str)],
      text: prose(after.slice(end)),
      domain,
      page: page.page,
      rect,
    })
  }
  return cards
}

interface SubclassDraft {
  name: string
  stage: SubclassStageId
  spellcast: TraitKey | ''
  features: ClassFeatureText[]
}

function traitKey(text: string): TraitKey | '' {
  const f = fold(text)
  return TRAITS.find((t) => fold(t.nameEn) === f || fold(t.name) === f)?.key ?? ''
}

function subclassCards(page: PdfPageText, bits: TextBit[], lang: BookLang): SubclassDraft[] {
  const anchors = bits.filter((b) => STAGES[fold(b.str)])
  if (!anchors.length) return []
  const { px, py } = gridPitch(anchors)
  const out: SubclassDraft[] = []
  for (const anchor of anchors) {
    const rect = cellOf(page, px, py, center(anchor))
    const cell = linesOf(bits.filter((b) => insideCell(page, rect, b)))
    const i = anchorLine(cell, anchor)
    if (i < 1 || !STAGES[fold(cell[i].text)]) continue
    // titolo: le righe subito sopra lo stadio, nello stesso corpo e senza vuoti
    let start = i - 1
    while (start > 0 && Math.abs(cell[start - 1].size - cell[start].size) < 0.3 && cell[start - 1].y - cell[start].y < cell[start].size * 1.6 && !/^\d+$/.test(cell[start - 1].text)) start--
    const name = titleOf(cell.slice(start, i).map((l) => l.text).join(' '), lang)
    let rest = cell.slice(i + 1)
    const trait = rest[0]?.text.match(SPELLCAST_RE)
    if (trait) rest = rest.slice(1)
    out.push({ name, stage: STAGES[fold(anchor.str)], spellcast: trait ? traitKey(trait[1]) : '', features: splitFeatures(rest) })
  }
  return out
}

/** Una riga di etichette staccate (i cerchi del tracciato di una classe): non è testo da leggere */
const isLabelRow = (l: Line) => l.bits.length > 1 && l.bits.some((b, i) => i > 0 && b.x - (l.bits[i - 1].x + (l.bits[i - 1].w ?? 0)) > 6)

const findBit = (bits: TextBit[], re: RegExp) => bits.find((b) => re.test(b.str.trim()))

function classSheet(bits: TextBit[], lang: BookLang) {
  const featureHeader = findBit(bits, /^(?:class features?|privilegi? di classe)$/i)
  const evasionLabel = findBit(bits, /^(?:evasion|evasione)$/i)
  if (!featureHeader || !evasionLabel) return null
  const title = [...bits].filter((b) => b.size >= 12 && /\p{L}/u.test(b.str)).sort((a, b) => b.size - a.size)[0]
  if (!title) return null
  const subtitle = bits.find((b) => b !== title && b.y < title.y && title.y - b.y < title.size * 2.2 && Math.abs(b.x - title.x) < 20 && b.size < title.size)
  const domains = subtitle ? subtitle.str.split(/\s*(?:&|\+|\band\b|\be\b)\s*/i).map((d) => d.trim()).filter(Boolean) : []
  const evasion = bits.map((b) => b.str.trim().match(/^(?:start at|inizia a|parti da)\s*(\d{1,2})$/i)).find(Boolean)
  // colonna di un'intestazione centrata: dal margine sinistro del testo sotto di lei al simmetrico a destra
  const columnUnder = (header: TextBit, floor = 30) => {
    const middle = header.x + (header.w ?? 0) / 2
    const below = bits.filter((b) => b.y < header.y && b.y > floor && b.x < middle)
    const leftmost = below.length ? Math.min(...below.map((b) => b.x)) : header.x
    return bits.filter((b) => b.y < header.y && b.y > floor && b.x >= leftmost - 2 && b.x < 2 * middle - leftmost)
  }

  const hopeHeader = findBit(bits, /^(?:hope|speranza)$/i)
  const experienceHeader = findBit(bits, /^(?:experiences?|esperienz[ae])$/i)
  const hopeLines = hopeHeader && experienceHeader
    ? linesOf(columnUnder(hopeHeader, experienceHeader.y)).filter((l) => !/^(?:spend a hope|spendete una speranza)/i.test(l.text))
    : []
  const hopeFeature = splitFeatures(hopeLines).find((f) => f.name) ?? (hopeLines.length ? (() => {
    const m = prose(hopeLines).match(/^([^.]{2,50})\.\s+([\s\S]+)$/)
    return m ? { name: m[1].trim(), text: m[2].trim() } : undefined
  })() : undefined)

  const featureLines = linesOf(columnUnder(featureHeader)).filter((l) => !isLabelRow(l))
  const sizes = featureLines.map((l) => l.size).sort((a, b) => a - b)
  const body = sizes[Math.floor(sizes.length / 2)] ?? 0
  const features: { name: string; lines: Line[] }[] = []
  for (const l of featureLines) {
    const isTitle = l.size > body + 0.8 && l.text === l.text.toLocaleUpperCase() && /\p{L}/u.test(l.text)
    if (isTitle) features.push({ name: titleOf(l.text, lang), lines: [] })
    else if (features.length) features[features.length - 1].lines.push(l)
    else features.push({ name: '', lines: [l] })
  }
  return {
    className: titleOf(title.str, lang),
    domains,
    evasion: evasion ? parseInt(evasion[1], 10) : undefined,
    hopeFeature,
    features: features.map((f) => ({ name: f.name, text: prose(f.lines) })).filter((f) => f.name || f.text),
  }
}

/** Domande che finiscono con «?», ricomposte riga per riga; le istruzioni (frasi col punto) si saltano */
function questions(lines: Line[]): string[] {
  const out: string[] = []
  let current: Line[] = []
  for (const l of lines) {
    current.push(l)
    if (/\?["”»]?$/.test(l.text)) {
      out.push(prose(current).replace(/\n/g, ' '))
      current = []
    } else if (/[.:!]$/.test(l.text)) current = []
  }
  return out
}

function guidePage(page: PdfPageText, bits: TextBit[], title: TextBit | undefined) {
  const bg = findBit(bits, /^(?:background questions|domande (?:sul|di) (?:background|passato))$/i)
  if (!bg) return null
  const connections = findBit(bits, /^(?:connections|legami|connessioni)$/i)
  // le tabelle di avanzamento (intestazioni grandi sotto le domande) chiudono la zona delle domande
  const stop = Math.max(0, ...bits.filter((b) => b.y < bg.y && b.size >= bg.size + 0.5).map((b) => b.y))
  const zone = bits.filter((b) => b.y < bg.y - 1 && b.y > stop + 1)
  const split = connections ? Math.min(connections.x, page.width / 2) : page.width
  const backgroundQuestions = questions(linesOf(zone.filter((b) => b.x < split - 10)))
  const connectionQuestions = connections ? questions(linesOf(zone.filter((b) => b.x >= split - 10))) : []

  // sopra le domande: introduzione e consigli, colonna per colonna sotto le intestazioni
  const top = bits.filter((b) => b.y > bg.y + bg.size && b !== title && !(title && b.y < title.y && title.y - b.y < title.size * 2.2 && Math.abs(b.x - title.x) < 20))
  const headers = top.filter((b) => Math.abs(b.size - bg.size) < 0.3).sort((a, b) => a.x - b.x || b.y - a.y)
  const intro = linesOf(top.filter((b) => b.size > bg.size + 0.3))
  const columns = new Map<TextBit, TextBit[]>()
  for (const b of top) {
    if (b.size > bg.size + 0.3 || headers.includes(b)) continue
    const owner = [...headers].filter((h) => h.x <= b.x + 5 && h.y > b.y).sort((x, y) => y.x - x.x || x.y - y.y)[0]
    if (owner) columns.set(owner, [...(columns.get(owner) ?? []), b])
  }
  const sections = headers
    .filter((h) => columns.has(h))
    .sort((a, b) => a.x - b.x || b.y - a.y)
    .map((h) => {
      const heading = h.str.trim()
      return `${heading.charAt(0).toLocaleUpperCase()}${heading.slice(1)}\n${prose(linesOf(columns.get(h)!))}`
    })
  return { backgroundQuestions, connections: connectionQuestions, guide: [prose(intro), ...sections].filter(Boolean).join('\n\n') }
}

/** Tutto quello che si riconosce nelle pagine; le pagine non riconosciute si saltano */
export function parseHomebrewPages(pages: PdfPageText[]): HomebrewPdfContent {
  const { texts, source } = boilerplate(pages)
  const content: HomebrewPdfContent = {
    className: '',
    domains: [],
    features: [],
    subclasses: [],
    backgroundQuestions: [],
    connections: [],
    guide: '',
    cards: [],
    source: source.split('|')[0].trim(),
    lang: 'en',
  }
  const drafts: SubclassDraft[] = []
  let subclassOwner = ''
  for (const page of pages) {
    // crediti e piè di pagina delle carte sono in corpo minuscolo
    const bits = page.bits.filter((b) => b.str.trim() && !texts.has(b.str.trim()) && b.size >= 5)
    if (bits.some((b) => ITALIAN_LABELS.has(fold(b.str)))) content.lang = 'it'
    // le etichette laterali si ripetono su ogni pagina: si leggono prima di scartare i testi ripetuti
    const sideDomain = page.bits.map((b) => b.str.trim().match(DOMAIN_LABEL_RE)).find((m) => m && (m[1] ?? m[2]).split(' ').length <= 3)
    const sideClass = page.bits.map((b) => b.str.trim().match(SUBCLASS_LABEL_RE)).find(Boolean)
    if (sideClass && !subclassOwner) subclassOwner = titleOf(sideClass[1] ?? sideClass[2], content.lang)

    const sheet = classSheet(bits, content.lang)
    if (sheet) {
      Object.assign(content, sheet)
      continue
    }
    const title = [...bits].filter((b) => b.size >= 12 && /\p{L}/u.test(b.str)).sort((a, b) => b.size - a.size)[0]
    const guide = guidePage(page, bits, title)
    if (guide) {
      content.backgroundQuestions.push(...guide.backgroundQuestions)
      content.connections.push(...guide.connections)
      content.guide = [content.guide, guide.guide].filter(Boolean).join('\n\n')
      if (!content.className && title) content.className = titleOf(title.str, content.lang)
      continue
    }
    drafts.push(...subclassCards(page, bits, content.lang))
    content.cards.push(...domainCards(page, bits, sideDomain ? titleOf(sideDomain[1] ?? sideDomain[2], content.lang) : '', content.lang))
  }
  if (!content.className) content.className = subclassOwner
  // una sottoclasse per nome, con i tre stadi; il tratto da incantatore viene dal privilegio base
  const byName = new Map<string, CustomSubclass>()
  for (const d of drafts) {
    const key = fold(d.name)
    const sub = byName.get(key) ?? { name: d.name, spellcast: '' as const, text: '', stages: {} }
    sub.stages = { ...sub.stages, [d.stage]: [...(sub.stages?.[d.stage] ?? []), ...d.features] }
    if (d.spellcast && !sub.spellcast) sub.spellcast = d.spellcast
    byName.set(key, sub)
  }
  content.subclasses = [...byName.values()]
  return content
}

const slug = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'senza-nome'

export interface HomebrewPdfOptions {
  fileName: string
  /** PF iniziali: la scheda li disegna come caselle, non li scrive */
  hp: number
  origin: string
  playtest: boolean
  /** Dominio per le carte senza etichetta laterale */
  cardDomain: string
  library: HomebrewLibrary
}

/** Chiave di un dominio: quelli del manuale col nome interno, gli altri come domini della casa */
function resolveDomain(name: string, library: HomebrewLibrary, created: HomebrewDomain[], origin: string): string {
  const trimmed = name.trim()
  if (!trimmed) return ''
  const core = DOMAINS.find((d) => fold(d) === fold(trimmed)) ?? canonicalDomain(trimmed)
  if (core) return core
  const known = [...library.domains, ...created].find((d) => fold(d.name) === fold(trimmed))
  if (known) return known.name
  created.push({ id: `custom-domain-${slug(trimmed)}`, name: trimmed, description: origin ? `Da ${origin}.` : '' })
  return trimmed
}

/** Pacchetto homebrew pronto per `mergeHomebrewPackage`; `imageKeys` segue l'ordine di `content.cards` */
export function homebrewPackageFromPdf(content: HomebrewPdfContent, options: HomebrewPdfOptions): { pack: HomebrewPackage; imageKeys: string[] } {
  const created: HomebrewDomain[] = []
  const origin = options.origin.trim()
  const domains = content.domains.map((d) => resolveDomain(d, options.library, created, origin))
  const cardDomain = resolveDomain(options.cardDomain, options.library, created, origin)
  const cards: DomainCard[] = []
  const imageKeys: string[] = []
  for (const draft of content.cards) {
    const domain = draft.domain ? resolveDomain(draft.domain, options.library, created, origin) : cardDomain
    const id = `custom-card-${slug(domain || 'senza-dominio')}-${slug(draft.name)}`
    const image = `${HOMEBREW_CARD_IMAGE_PREFIX}${id}`
    imageKeys.push(image)
    if (cards.some((c) => c.id === id)) continue
    cards.push({ id, name: draft.name, domain, level: draft.level, type: draft.type, recallCost: draft.recallCost, text: draft.text, source: 'custom', image })
  }
  const notes = [
    content.guide,
    content.connections.length ? `Legami\n${content.connections.map((q) => `• ${q}`).join('\n')}` : '',
    `Importata da ${options.fileName}.`,
  ].filter(Boolean).join('\n\n')
  const classes: CustomClass[] = []
  if (content.className && (content.features.length || content.subclasses.length || content.hopeFeature)) {
    const cls = sanitizeCustomClass({
      id: `custom-pdf-${slug(content.className)}`,
      name: content.className,
      origin,
      domains: [domains[0] ?? '', domains[1] ?? ''],
      evasion: content.evasion ?? 10,
      hp: options.hp,
      hopeFeature: content.hopeFeature ?? { name: '', text: '' },
      features: content.features,
      subclasses: content.subclasses,
      backgroundQuestions: content.backgroundQuestions,
      notes,
    })
    if (cls) classes.push(cls)
  }
  const date = content.source.match(/(\d{4})-(\d{2})-(\d{2})/)
  const base = options.fileName.replace(/\.pdf$/i, '')
  return {
    pack: {
      format: HOME_BREW_FORMAT,
      schemaVersion: 1,
      id: `pdf-${slug(content.className || base)}`.slice(0, 80),
      version: date ? `${Number(date[1])}.${Number(date[2])}.${Number(date[3])}` : '1.0.0',
      author: '',
      playtest: options.playtest,
      notes: [origin, `Importato da ${options.fileName}`].filter(Boolean).join(' · '),
      dependencies: [],
      domains: created,
      classes,
      cards,
    },
    imageKeys,
  }
}

export interface HomebrewPdfRead {
  content: HomebrewPdfContent
  /** Immagini delle carte dominio, nello stesso ordine di `content.cards` */
  images: Blob[]
}

/** Legge il PDF nel browser: testo di ogni pagina, poi il ritaglio delle carte dominio */
export async function readHomebrewPdf(file: File, onProgress?: (p: { done: number; total: number }) => void): Promise<HomebrewPdfRead> {
  const { openPdf, readPageTexts, renderCrops } = await import('./printedCards.ts')
  const task = await openPdf(new Uint8Array(await file.arrayBuffer()))
  try {
    const doc = await task.promise
    const content = parseHomebrewPages(await readPageTexts(doc, onProgress))
    const images: Blob[] = new Array(content.cards.length)
    for (const n of new Set(content.cards.map((c) => c.page))) {
      const indexes = content.cards.flatMap((c, i) => (c.page === n ? [i] : []))
      const page = await doc.getPage(n)
      const blobs = await renderCrops(page, indexes.map((i) => content.cards[i].rect))
      indexes.forEach((cardIndex, i) => (images[cardIndex] = blobs[i]))
      page.cleanup()
    }
    return { content, images }
  } finally {
    void task.destroy()
  }
}
