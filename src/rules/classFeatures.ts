import type { BookIndex } from '../import/book.ts'
import type { PrintedCard } from '../import/printedCards.ts'
import { fold } from '../storage/bookIndex.ts'
import type { BuiltinClassId, ClassFeatureText, ClassId, PC, SubclassStageId } from '../types.ts'
import { classInfo, customClassOf, isBuiltinClassId } from './classes.ts'
import { subclassCards } from './heritage.ts'
import { classLabel, featureLabel } from '../i18n/labels.ts'

/**
 * Nomi ufficiali italiani dei privilegi di classe (non il loro testo): il testo si legge dal
 * manuale importato dall'utente e resta nel suo browser, come le tabelle del Cammino.
 */
export const CLASS_FEATURE_NAMES: Record<BuiltinClassId, string[]> = {
  bard: ['Chiamata A Raccolta'],
  druid: ['Forma Bestiale', 'Tocco della Natura'],
  guardian: ['Inarrestabile'],
  ranger: ['Focus del Ranger'],
  rogue: ['Ammantato', 'Attacco Furtivo'],
  seraph: ['Dado Preghiera'],
  sorcerer: ['Percezione Arcana', 'Illusione minore', 'Incanalare il Potere Grezzo'],
  warrior: ['Attacco di Opportunità', 'Addestrato al Combattimento'],
  wizard: ['Prestidigitazione', 'Segni Misteriosi'],
  assassin: ['Marchiare a Morte', 'Entra & Esci'],
  brawler: ['Io Sono la Mia Arma', 'Combinazione di Colpi'],
  warlock: ['Patto del Patrono', 'Favore'],
  witch: ['Maledizione', 'Comunione'],
}

export interface ClassFeatureSet {
  className: string
  hope: ClassFeatureText
  features: ClassFeatureText[]
  /** Il testo viene dal manuale importato o dalla classe della casa */
  hasText: boolean
}

// Titoli in maiuscolo che chiudono la sezione (anche riquadri e sottoclassi): nel testo dei privilegi le stesse parole sono in minuscolo
const STOPS = [/\bSOTTOCLASSI\b/g, /\bPRIVILEGI BASE\b/g, /\bSPECIALIZZAZIONE\b/g, /\bMAESTRIA\b/g, /\bTRATTO DA INCANTATORE\b/g, /\bDOMANDE (?:SUL|DI) BACKGROUND\b/g, /\bLEGAMI\b/g, /\b[A-ZÀ-Ý][A-ZÀ-Ý’' ]{5,}[A-ZÀ-Ý]\b(?=\s+[A-ZÀ-Ý][a-zà-ÿ])/g]

/** Ricompone le parole spezzate a fine riga («crea- tura», «coinvol - gono») e toglie il piè di pagina del capitolo. */
const tidy = (s: string) => s
  .replace(/\s*\b\d{1,3}\s*Capitolo\s+\d+:\s*Class[ei]\b/g, ' ')
  .replace(/\s*\bCapitolo\s+\d+:\s*Class[ei]\s*\d{1,3}\b/g, ' ')
  .replace(/(\p{L})\s?[-\u00ad]\s+(\p{Ll})/gu, '$1$2')
  .replace(/\s+/g, ' ')
  .trim()

function firstStop(text: string, from: number): number {
  const hits = STOPS.map((pattern) => { pattern.lastIndex = from; return pattern.exec(text)?.index ?? -1 }).filter((i) => i >= 0)
  return hits.length ? Math.min(...hits) : text.length
}

/** Pagina della classe e quella successiva, unite: i privilegi possono proseguire a capo pagina. */
function classText(index: BookIndex, className: string): string | null {
  const heading = new RegExp(`privilegio della speranza dell?[a-z]?'?\\s*${fold(className).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)
  for (const [i, page] of index.pages.entries()) {
    if (heading.test(fold(page.text))) return [page.text, index.pages[i + 1]?.text ?? ''].join('\n')
  }
  return null
}

function readText(text: string, className: string, hopeName: string, names: string[]): { hope: string; features: string[] } {
  const folded = fold(text)
  const out = { hope: '', features: names.map(() => '') }
  const hopeStart = folded.search(new RegExp(`privilegio della speranza dell?[a-z]?'?\\s*${fold(className).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  const classStart = folded.indexOf('privilegi di classe', hopeStart)
  if (hopeStart >= 0) {
    const name = folded.indexOf(`${fold(hopeName)}:`, hopeStart)
    if (name >= 0 && (classStart < 0 || name < classStart)) out.hope = tidy(text.slice(name + hopeName.length + 1, classStart >= 0 ? classStart : firstStop(text, name)))
  }
  if (classStart < 0) return out
  const end = firstStop(text, classStart + 'privilegi di classe'.length)
  let cursor = classStart + 'privilegi di classe'.length
  const starts = names.map((name, i) => {
    // dal secondo in poi il titolo apre un paragrafo: si preferisce quello, non una citazione nel testo precedente
    const atLine = i > 0 ? folded.indexOf(`
${fold(name)}`, cursor) : -1
    const at = atLine >= 0 && atLine < end ? atLine + 1 : folded.indexOf(fold(name), cursor)
    if (at < 0 || at > end) return -1
    cursor = at + name.length
    return at
  })
  starts.forEach((at, i) => {
    if (at < 0) return
    const next = starts.slice(i + 1).find((s) => s >= 0) ?? end
    out.features[i] = tidy(text.slice(at + names[i].length, next)).replace(/^[:.]\s*/, '')
  })
  return out
}

/** Privilegio della Speranza e privilegi di classe: nomi sempre, testo se disponibile. */
export function classFeatures(classId: ClassId, index: BookIndex | null): ClassFeatureSet {
  const info = classInfo(classId)
  const custom = customClassOf(classId)
  if (custom) {
    const features = custom.features.filter((f) => f.name.trim() || f.text.trim())
    return { className: info.name, hope: custom.hopeFeature, features, hasText: [custom.hopeFeature, ...features].some((f) => f.text.trim()) }
  }
  const names = isBuiltinClassId(classId) ? CLASS_FEATURE_NAMES[classId] : []
  const hopeName = info.hopeFeature ?? ''
  const source = index ? classText(index, info.name) : null
  const read = source ? readText(source, info.name, hopeName, names) : { hope: '', features: names.map(() => '') }
  // i nomi italiani servono a cercare il testo nel manuale; si mostrano nella lingua dell'app
  return {
    className: classLabel(classId, info.name),
    hope: { name: featureLabel(hopeName), text: read.hope },
    features: names.map((name, i) => ({ name: featureLabel(name), text: read.features[i] })),
    hasText: !!read.hope || read.features.some(Boolean),
  }
}

/** Classe primaria e, con la multiclasse, i privilegi di classe della seconda (senza la sua Speranza). */
export function pcClassFeatures(pc: Pick<PC, 'classId' | 'multiclass'>, index: BookIndex | null): { primary: ClassFeatureSet; secondary?: ClassFeatureSet } {
  return { primary: classFeatures(pc.classId, index), ...(pc.multiclass ? { secondary: classFeatures(pc.multiclass.classId, index) } : {}) }
}

// ── Privilegi della sottoclasse ────────────────────────────────────────────────────────────────

export interface SubclassFeatureSet {
  name: string
  /** Privilegi di ogni tappa, nell'ordine del manuale o della carta */
  stages: Record<SubclassStageId, ClassFeatureText[]>
  /** Da dove viene il testo: classe della casa, carte stampabili, manuale importato; null se manca */
  source: 'custom' | 'cards' | 'book' | null
}

const STAGE_HEADINGS: [SubclassStageId, RegExp][] = [['foundation', /\bPRIVILEGI BASE\b/], ['specialization', /\bSPECIALIZZAZIONE\b/], ['mastery', /\bMAESTRIA\b/]]
/** Titoli in maiuscolo dentro la sezione di una sottoclasse: tappe e tratto da incantatore non la chiudono */
const INSIDE = /^(?:PRIVILEGI BASE|SPECIALIZZAZIONE|MAESTRIA|TRATTO DA INCANTATORE)\b/
const HEADING = /\b[A-ZÀ-Ý][A-ZÀ-Ý’'& ]{5,}[A-ZÀ-Ý]\b(?=\s+[A-ZÀ-Ý0-9«“"(])/g
const emptyStages = (): Record<SubclassStageId, ClassFeatureText[]> => ({ foundation: [], specialization: [], mastery: [] })
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Fine della sezione: il primo titolo in maiuscolo che non è una tappa (altra sottoclasse, domande, legami) o il
 * titolo della classe, che può essere più corto («MAGO», «STREGA») ed è seguito dalla sua presentazione.
 */
function sectionEnd(text: string, from: number, className: string): number {
  let end = text.length
  HEADING.lastIndex = from
  for (let m = HEADING.exec(text); m; m = HEADING.exec(text)) {
    if (!INSIDE.test(m[0].trim())) { end = m.index; break }
  }
  if (className) {
    // «RANGER I ranger…», «STREGA Le streghe…», non «STREGA LUNARE»
    const own = new RegExp(`(^|\\s)${escape(className.toLocaleUpperCase('it-IT'))}(?=\\s+[A-ZÀ-Ý](?:[a-zà-ÿ’']|\\s))`, 'g')
    own.lastIndex = from
    const m = own.exec(text)
    if (m && m.index + m[1].length < end) end = m.index + m[1].length
  }
  return end
}

/** Titoli della sottoclasse: il nome in maiuscolo; quelli che non portano a nessuna tappa si scartano dopo */
function headingsAt(text: string, name: string): number[] {
  const folded = fold(text)
  const key = fold(name)
  const out: number[] = []
  for (let at = folded.indexOf(key); at >= 0; at = folded.indexOf(key, at + 1)) {
    const original = text.slice(at, at + name.length)
    const before = at === 0 ? ' ' : text[at - 1]
    // dopo il nome non segue una minuscola: a volte l'estrazione vi attacca un capolettera («MARZIALEI»)
    if (original === original.toLocaleUpperCase('it-IT') && /\s/.test(before) && !/^[a-zà-ÿ]/.test(text.slice(at + name.length, at + name.length + 1))) out.push(at)
  }
  return out
}

/** Privilegi di una tappa: ogni paragrafo che si apre con «Nome:» ne comincia uno, gli altri (anche gli elenchi) proseguono */
function stageFeatures(body: string): ClassFeatureText[] {
  const out: ClassFeatureText[] = []
  for (const raw of body.split('\n')) {
    const line = tidy(raw)
    if (!line) continue
    const named = /^([A-ZÀ-Ý][^:•\n]{0,48}?):\s+(.*)$/.exec(line)
    if (named && !line.startsWith('•')) out.push({ name: named[1].trim(), text: named[2] })
    else if (out.length) out[out.length - 1].text += `\n${line}`
    else out.push({ name: '', text: line })
  }
  // le voci di un elenco unite nello stesso paragrafo tornano ciascuna a capo
  return out.map((f) => ({ ...f, text: f.text.replace(/\s+•\s*/g, '\n• ') }))
}

/** Legge le tappe ancora vuote presenti nel testo, ognuna fino alla tappa seguente */
function readStages(section: string, into: Record<SubclassStageId, ClassFeatureText[]>): void {
  const marks = STAGE_HEADINGS.map(([stage, re]) => ({ stage, at: section.search(re), len: (section.match(re)?.[0] ?? '').length })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at)
  marks.forEach((m, i) => {
    if (into[m.stage].length) return
    into[m.stage] = stageFeatures(section.slice(m.at + m.len, marks[i + 1]?.at ?? section.length))
  })
}

const missing = (stages: Record<SubclassStageId, ClassFeatureText[]>) => STAGE_HEADINGS.some(([stage]) => !stages[stage].length)

/**
 * Privilegi della sottoclasse letti dal manuale importato (base o supplemento, in italiano): il testo resta
 * nel browser dell'utente come quello dei privilegi di classe. L'impaginazione a colonne sposta a volte una tappa
 * dopo il testo della classe o in cima alla pagina seguente: lì si cercano le tappe mancanti.
 */
export function bookSubclassFeatures(index: BookIndex, subclass: string, className = '', siblings: string[] = []): Record<SubclassStageId, ClassFeatureText[]> | null {
  const name = subclass.trim()
  if (!name) return null
  const others = siblings.map((s) => s.trim()).filter((s) => s && fold(s) !== fold(name))
  for (const [i, page] of index.pages.entries()) {
    for (const at of headingsAt(page.text, name)) {
      const stages = emptyStages()
      const start = at + name.length
      const end = sectionEnd(page.text, start, className)
      readStages(page.text.slice(start, end), stages)
      if (missing(stages)) {
        // resto della pagina, fino al titolo di un'altra sottoclasse della stessa classe
        const rest = page.text.slice(end)
        const stop = Math.min(rest.length, ...others.flatMap((o) => headingsAt(rest, o)))
        const orphan = rest.slice(0, stop)
        const first = Math.min(...STAGE_HEADINGS.filter(([stage]) => !stages[stage].length).map(([, re]) => orphan.search(re)).filter((n) => n >= 0))
        if (Number.isFinite(first)) readStages(orphan.slice(first, sectionEnd(orphan, first + 1, className)), stages)
      }
      const next = index.pages[i + 1]?.text.trimStart() ?? ''
      if (missing(stages) && STAGE_HEADINGS.some(([stage, re]) => !stages[stage].length && re.test(next.slice(0, 40)))) readStages(next.slice(0, sectionEnd(next, 0, className)), stages)
      if (STAGE_HEADINGS.some(([stage]) => stages[stage].length)) return stages
    }
  }
  return null
}

/** Privilegi della sottoclasse scelta: classe della casa, poi carte stampabili, poi manuale importato. */
export function subclassFeatures(classId: ClassId, subclass: string, sources: { cards?: PrintedCard[]; book?: BookIndex | null }): SubclassFeatureSet {
  const name = subclass.trim()
  const custom = customClassOf(classId)?.subclasses.find((s) => s.name.trim() === name)
  if (custom) {
    const stages = { ...emptyStages(), ...custom.stages }
    const any = Object.values(stages).some((list) => list.length)
    return { name, stages: any ? stages : { ...emptyStages(), foundation: custom.text.trim() ? [{ name: '', text: custom.text.trim() }] : [] }, source: any || custom.text.trim() ? 'custom' : null }
  }
  const printed = sources.cards ? subclassCards(sources.cards, name) : []
  if (printed.length) {
    const stages = emptyStages()
    for (const card of printed) if (card.stage) stages[card.stage] = card.features.map((f) => ({ name: f.name, text: f.text }))
    return { name, stages, source: 'cards' }
  }
  const info = classInfo(classId)
  const read = sources.book ? bookSubclassFeatures(sources.book, name, info.name, info.subclasses) : null
  return { name, stages: read ?? emptyStages(), source: read ? 'book' : null }
}
