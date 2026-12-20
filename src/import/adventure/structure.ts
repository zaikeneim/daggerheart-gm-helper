import type {
  Adventure,
  AdventureEntry,
  AdventureOriginKind,
  AdventurePart,
  AdventurePregen,
  AdventureRule,
  AdventureScene,
  AdversaryTemplate,
  EnvironmentTemplate,
  Tier,
} from '../../types.ts'
import { slug } from '../parseStatBlocks.ts'
import { canonicalTrait, titleCaseName } from '../vocab.ts'
import { type DocBlock, cleanLeadIn, splitLeadIn, splitRole } from './docBlocks.ts'
import {
  countWord,
  type LooseResult,
  looksLikeAdversary,
  looksLikeEnvironment,
  parseLooseAdversary,
  parseLooseEnvironment,
  parseTierHeader,
  referenceCount,
} from './looseStatBlock.ts'
import { parsePregen, pregenSubsection } from './pregens.ts'

/**
 * Da blocchi di documento a bozza d'avventura, con euristiche in italiano e inglese.
 * Il risultato va sempre rivisto dal GM: ciò che non viene riconosciuto finisce in
 * appendice invece di essere scartato.
 */

export interface AdventureDraft {
  adventure: Adventure
  adversaries: LooseResult<AdversaryTemplate>[]
  environments: LooseResult<EnvironmentTemplate>[]
}

export interface StructureOptions {
  fileName: string
  kind: AdventureOriginKind
  now?: number
  /** Generatore di ID (nei test deterministico) */
  makeId?: (prefix: string) => string
  /** Campagne narrative: i titoli interni indicano sezioni giocabili, non categorie del formato strutturato. */
  sectionScenes?: boolean
}

type Section =
  | 'front'
  | 'skip'
  | 'premise'
  | 'safety'
  | 'pregens'
  | 'cast'
  | 'locations'
  | 'factions'
  | 'epilogues'
  | 'rewards'
  | 'rules'
  | 'part'
  | 'appendix'

const SECTION_PATTERNS: [Section, RegExp][] = [
  ['skip', /^(indice|sommario|contents|table of contents|credits|crediti)\b/],
  ['pregens', /(pregenerat|pre-generat|pregen\b|personaggi pronti|ready-made characters)/],
  ['safety', /(accordo di tavolo|sicurezza|safety|temi sensibili|content warning|avvertenz|linee e veli|lines and veils)/],
  ['epilogues', /(epilog|conclusion|beyond the adventure|dopo l['’]avventura)/],
  ['rewards', /(ricompens|rewards|\bloot\b|tesor|bottino|^items$|^oggetti$|consumabil|consumables|^equipment$|^equipaggiamento$)/],
  ['factions', /(fazion|factions)/],
  ['cast', /(\bcast\b|protagonist|\bpng\b|\bnpc|personaggi non giocanti|comprimari|dramatis personae|\bcharacters\b)/],
  ['locations', /(luoghi|locations|ambientazione|\bsetting\b|places|geografia|landmarks|settlements|insediamenti|punti di riferimento)/],
  ['rules', /(regol|\brules\b|meccanic|mechanic|homebrew|tracciat|\btraccia\b|\btrack\b)/],
  ['premise', /(premessa|promessa|introduzion|introduction|premise|panoramica|overview|sinossi|synopsis|background|la verità|the truth)/],
  ['appendix', /(appendic|appendix|avversari|adversaries|ambienti|environments|stat block|^resources$|^risorse$|^rumou?rs$|dicerie|^voci$)/],
]

// «arco» solo con il numero: «Arco lungo» è un'arma, non un capitolo
const PART_RE = /^(?:(?:sessione|session|atto|act|parte|part|capitolo|chapter)\b|(?:arco|arc)\s+(?:\d+|[ivxlc]+)\b)/
/** Sottosezioni della presentazione nelle avventure ufficiali ("PITCH", "TONE & FEEL", "Complexity Rating: ••") */
const PREMISE_PART_RE = /^(pitch|tone\s*(?:&|and)\s*feel|touchstones|play style|adventure structure|complexity rating\b|tono e atmosfera|ispirazioni|stile di gioco|struttura dell['’]avventura|livello di complessità\b)/
/** Riga del rango di una scheda ("Tier 1 Ranged", "Rango 2 Sociale") */
const TIER_LINE_RE = /^\s*(?:Tier|Livello|Rango)\s*[1-4]\s+\p{L}/iu
/** Carta di un PNG da ritagliare: nome in maiuscolo (o "NAME:" se vuota), descrizione, legame */
const NPC_CARD_RE = /^(?:(\p{Lu}[\p{Lu}’'. -]{2,40}?)|NAME:)\s+(?:Description|Descrizione):\s*(.*?)\s*(?:(?:Connection|Legame):\s*(.*))?$/su
/** "Highborne Goblin (she/her)": la riga sotto il nome di un PNG */
const PRONOUNS_RE = /\((?:she|he|they|xe|ze|it|lei|lui|loro)\s*\/\s*\p{L}+(?:\s*\/\s*\p{L}+)?\)/iu
const SCENE_RE = /^(scena|scene)\b/
/** Qualifica di un PNG presentato nel testo: «Umano della comunità dei boschi, pronomi neutri», «Nana, lei» */
const INLINE_NPC_TAG_RE = /\b(?:pronom[ei]|lui|lei|loro|he|she|they)\b/i
/** «Arrivo a Hush», «Arrival at Hush»: il luogo è il resto del titolo */
const ARRIVAL_RE = /^(?:arrivo|arrivati|giunti|ingresso|entrata)\s+(?:a|ad|al|allo|alla|ai|agli|alle|in|nel|nello|nella|nei|negli|nelle)\s+(.+)$|^(?:arrival|arriving|entering)\s+(?:at|in|to)?\s*(?:the\s+)?(.+)$/i
/** «La Taverna del Trifoglio», «La Valle Aperta», «The Old Mill»: un titolo che nomina un posto */
const PLACE_TITLE_RE =
  /^(?:(?:il|lo|la|i|gli|le|the)\s+|l['’]\s*)?(?:taverna|locanda|osteria|valle|villaggio|paese|citt[aà]|cittadina|capitale|foresta|bosco|tempio|santuario|torre|castello|fortezza|rocca|grotta|caverna|porto|mercato|casa|rovine|palude|fiume|lago|ponte|miniera|accampamento|covo|rifugio|cripta|biblioteca|piazza|radura|cascata|isola|faro|abbazia|monastero|tavern|inn|village|town|city|forest|woods|temple|shrine|tower|castle|keep|fortress|cave|cavern|harbor|port|market|house|manor|ruins|swamp|marsh|river|lake|bridge|mine|camp|hideout|crypt|library|square|clearing|vale|valley|island|lighthouse|abbey)\b/i
/** "Scheda: Madre strige-lupo", "Scheda ambiente: Valle Aperta", "Stat block: …" */
const STAT_HEADING_RE = /^(?:scheda|stat\s*block|statblock)(\s+(?:ambiente|dell['’]ambiente|environment))?\s*[:—–-]\s*(.+)$/i
/** "Bandit Hideout - Tier 1 Exploration" in una riga sola (supplementi di luogo) */
const INLINE_STAT_HEADER_RE = /^(.{2,60}?)\s*[-–—]\s*((?:Tier|Livello|Rango)\s*:?\s*[1-4]\s+\p{L}.*)$/iu
/** Suffissi dei titoli di scena che indicano solo il testo da leggere */
const READ_ALOUD_SUFFIX_RE = /\s*[—–-]\s*(?:da leggere|read aloud|leggi ad alta voce)\s*$/i
const READ_ALOUD_CUE = /(read\s+(?:the\s+following\s+)?aloud|leggi(?:te)?\s+(?:ad\s+alta\s+voce|ai\s+giocatori)|da\s+leggere\s+ai\s+giocatori)[^.:]*:\s*$/i
const TRUTH_RE = /(verità del gm|gm['’]s truth|the truth|segret|secret|retroscena|background)/i

const TRAITS = 'Agility|Strength|Finesse|Instinct|Presence|Knowledge|Spellcast|Agilità|Forza|Astuzia|Istinto|Presenza|Conoscenza'
const DIFFICULTY_RE = new RegExp(`\\b(${TRAITS})(?:\\s+(?:Reaction\\s+)?Roll|\\s+Reaction|\\s+Reazione)?\\s*\\(?(\\d{1,2})\\)?(?!\\s*(?:PF|HP|danni|damage))`, 'g')
const COUNTDOWN_RE =
  /(?:(Progress|Consequence|progresso|conseguenza|di progresso|di conseguenza)\s+)?(?:Countdown|conto alla rovescia)(?:\s+(di progresso|di conseguenza))?\s*[«"“]?([^()«»"“”\n]{3,60}?)[»"”]?\s*\((\d{1,2})\)/gi

const IT_NUMBERS: Record<string, number> = { una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }

/** Numero di capitolo con il punto mediano davanti al titolo: «3 · ATTO I», «12 • Premessa» */
const DOT_NUMBER_RE = /^\s*\d+\s*[·•]\s+/

/** "4. SESSIONE I — Le ombre" e "3 · ATTO I: La discesa" → "sessione i — le ombre", "atto i: la discesa" */
function normHeading(text: string): string {
  return text
    .replace(/^\s*(?:\d+|[IVXLC]+)[.)]\s+/i, '')
    .replace(DOT_NUMBER_RE, '')
    .trim()
    .toLowerCase()
}

function sectionOf(text: string): Section | null {
  const h = normHeading(text)
  if (PART_RE.test(h)) return 'part'
  for (const [section, re] of SECTION_PATTERNS) if (re.test(h)) return section
  return null
}

/** Il titolo verrebbe letto come un atto o come una sezione (PNG, luoghi, regole…) invece che come scena */
export function isReservedHeading(text: string): boolean {
  return sectionOf(text) !== null
}

/** Il titolo apre un atto, una sessione o una parte */
export function isPartHeading(text: string): boolean {
  return sectionOf(text) === 'part' && !SCENE_RE.test(normHeading(text))
}

const ROMAN = /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)[.,:]?$/

/**
 * Titolo leggibile, numerazione tolta. Il TUTTO MAIUSCOLO diventa "Iniziali Maiuscole"
 * (i nomi propri restano riconoscibili), conservando i numeri romani e la maiuscola
 * dopo il trattino: "SESSIONE I — LE OMBRE DI VALDENERA" → "Sessione I — Le Ombre di Valdenera".
 */
function displayTitle(text: string, lang: 'it' | 'en'): string {
  const t = text.replace(/^\s*\d+[.)]\s+/, '').trim()
  if (t !== t.toUpperCase() || !/\p{Lu}{3}/u.test(t)) return t
  const original = t.split(' ')
  return titleCaseName(t, lang)
    .split(' ')
    .map((w, i) => {
      if (ROMAN.test(original[i] ?? '')) return original[i]
      const afterDash = i > 0 && /^[—–:]$/.test(original[i - 1] ?? '')
      return afterDash ? w.charAt(0).toUpperCase() + w.slice(1) : w
    })
    .join(' ')
    // soprannomi tra virgolette: CROWN PRINCESS “GERDI” → Crown Princess “Gerdi”
    .replace(/(^|\s)([“"‘(])(\p{Ll})/gu, (_m, space: string, quote: string, c: string) => `${space}${quote}${c.toUpperCase()}`)
}

export function detectAdventureLang(blocks: DocBlock[]): 'it' | 'en' {
  const text = blocks
    .map((b) => (b.kind === 'table' ? b.rows.flat().join(' ') : b.text))
    .join(' ')
    .toLowerCase()
  const count = (re: RegExp) => (text.match(re) ?? []).length
  const it = count(/\b(il|della|degli|che|non|sono|una|scena|sessione|personaggi)\b/g)
  const en = count(/\b(the|and|of|you|they|scene|session|players|characters)\b/g)
  return it >= en ? 'it' : 'en'
}

export function parseMeta(text: string): Adventure['meta'] {
  const party = text.match(/(\d+\s*[–-]\s*\d+|\d+)\s+(?:personaggi|PG|giocatori|players|characters|PCs)/i)
  const level = text.match(/(?:livello|level)\s+(\d+(?:\s*[–-]\s*\d+)?)|(\d+)(?:st|nd|rd|th)?[-\s]level/i)
  const tier = text.match(/\bTier\s*([1-4])\b/i)
  const sessions = text.match(/\b(\d+|una|due|tre|quattro|cinque|sei|one|two|three|four|five|six)\s+(?:sessioni|sessione|sessions?)\b/i)
  const sessionsN = sessions ? (/^\d+$/.test(sessions[1]) ? parseInt(sessions[1], 10) : (IT_NUMBERS[sessions[1].toLowerCase()] ?? null)) : null
  const parts = text.split(/\s+·\s+/)
  return {
    partySize: party ? party[1].replace(/\s+/g, '') : '',
    level: level ? (level[1] ?? level[2]).replace(/\s+/g, '') : '',
    tier: tier ? (parseInt(tier[1], 10) as Tier) : null,
    sessions: sessionsN,
    tone: parts.length > 2 ? parts[parts.length - 1].trim() : '',
  }
}

function looksLikeMeta(text: string): boolean {
  const m = parseMeta(text)
  return [m.partySize, m.level, m.tier, m.sessions].filter((x) => x !== '' && x !== null).length >= 2
}

/** Domande per il tavolo: frasi che finiscono con "?" (senza il "Chiedete:" iniziale) */
export function extractQuestions(text: string): string[] {
  return text
    .split(/(?<=[.?!])\s+/)
    .filter((s) => s.trim().endsWith('?'))
    .map((s) => s.replace(/^.*:\s+(?=\p{Lu})/u, '').trim())
    .filter((s) => s.length > 8)
}

const TRAIT_ROLL_DIFFICULTY_RE = new RegExp(`\\b(${TRAITS})\\s+(?:Reaction\\s+)?Roll\\b[^.]{0,40}?\\bdifficulty\\s+(?:of\\s+)?(\\d{1,2})\\b`, 'gi')
/** "tiro di Istinto, Difficoltà 14" */
const TRAIT_COMMA_DIFFICULTY_RE = new RegExp(`\\b(${TRAITS})\\s*[,:]\\s*(?:Difficoltà|Difficulty)\\s*:?\\s*(\\d{1,2})\\b`, 'gi')
const GENERIC_DIFFICULTY_RE = /\b(?:difficulty\s+of|con\s+difficoltà|a\s+difficoltà)\s+(\d{1,2})\b/gi

/** Difficoltà nel testo: "Instinct 14", "Spellcast Roll (13)", "Instinct Roll with a difficulty of 14", "a difficulty of 10" */
export function extractDifficulties(text: string): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = []
  const push = (label: string, value: number) => {
    if (value < 5 || value > 30) return
    // una difficoltà generica non ripete quella già associata a un tratto
    if (out.some((d) => d.value === value && (d.label === label || label === 'Difficulty'))) return
    out.push({ label, value })
  }
  for (const m of text.matchAll(TRAIT_ROLL_DIFFICULTY_RE)) push(canonicalTrait(m[1]), parseInt(m[2], 10))
  for (const m of text.matchAll(TRAIT_COMMA_DIFFICULTY_RE)) push(canonicalTrait(m[1]), parseInt(m[2], 10))
  for (const m of text.matchAll(DIFFICULTY_RE)) push(canonicalTrait(m[1]), parseInt(m[2], 10))
  for (const m of text.matchAll(GENERIC_DIFFICULTY_RE)) push('Difficulty', parseInt(m[1], 10))
  return out
}

/** "un d8 che mostri 8", "a d6 showing 6", "countdown die set to 8" */
const COUNTDOWN_DIE_RE = /\bd(\d{1,2})\s+(?:che\s+mostr[ia]|che\s+indic[ahi]|showing|set\s+(?:to|at)|impostato\s+su|su)\s+(?:il\s+)?(\d{1,2})\b/i

export function extractCountdowns(text: string, sceneTitle = ''): AdventureScene['countdowns'] {
  const out: AdventureScene['countdowns'] = []
  for (const m of text.matchAll(COUNTDOWN_RE)) {
    const kindWord = (m[1] ?? m[2] ?? '').toLowerCase()
    const kind = /progress/.test(kindWord) ? 'progress' : /conse/.test(kindWord) ? 'consequence' : 'standard'
    const name = m[3].trim().replace(/^(?:di|per|the)\s+/i, '')
    const start = parseInt(m[4], 10)
    if (name && !out.some((c) => c.name === name)) out.push({ name, start, kind })
  }
  // conto alla rovescia con un dado sul tavolo: il nome viene dal titolo della scena
  const die = text.match(COUNTDOWN_DIE_RE)
  if (out.length === 0 && die && /(conto alla rovescia|countdown)/i.test(text)) {
    const name =
      sceneTitle
        .replace(/^(?:scena|scene)\s+\d+[a-z]?[.:)]\s*/i, '')
        .replace(/^(?:il\s+)?(?:conto alla rovescia|countdown)\s*(?:del(?:la|lo|l['’])?|di|of the|of)?\s*/i, '')
        .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
        .trim() || (/\bthe\b/i.test(text) ? 'Countdown' : 'Conto alla rovescia')
    out.push({ name, start: parseInt(die[2], 10), kind: 'standard' })
  }
  return out
}

export function ruleSuggestion(title: string, text: string): AdventureRule['suggestion'] {
  const all = `${title}\n${text}`
  const states = all.match(/\b(ostile|hostile)\s*\/\s*(\p{L}+)\s*\/\s*(\p{L}+)/iu)
  if (states) return { kind: 'factionStates', states: [states[1], states[2], states[3]].map((s) => s.toLowerCase()) }
  const range = title.match(/(\d+)\s*[–-]\s*(\d+)/) ?? (/(tracciat|traccia|track|segnalini|tokens)/i.test(all) ? all.match(/(\d+)\s*[–-]\s*(\d+)/) : null)
  if (range && /(tracciat|traccia|track|segnalini|tokens|homebrew)/i.test(all)) {
    const perPc = /(ogni giocatore|ciascun giocatore|ogni PG|ogni personaggio|each player|each PC|per PG)/i.test(all)
    return { kind: 'tracker', perPc, min: parseInt(range[1], 10), max: parseInt(range[2], 10) }
  }
  return null
}

/** "Quickstart-Adventure-5-20-2025.pdf" → "Quickstart Adventure" */
export function titleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/(\s+\d+){1,3}\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function tableToMarkdown(rows: string[][]): string {
  if (rows.length === 0) return ''
  const width = Math.max(...rows.map((r) => r.length))
  const pad = (r: string[]) => [...r, ...Array(width - r.length).fill('')]
  const line = (r: string[]) => `| ${pad(r).join(' | ')} |`
  return [line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n')
}

function paraMarkdown(text: string, leadIn: string | undefined): string {
  const split = splitLeadIn(text, leadIn)
  return split ? `**${split.lead}.** ${split.rest}`.trim() : text
}

/** Nome del luogo nominato da un titolo di scena o d'atto, se ne nomina uno */
export function placeFromTitle(title: string): string | null {
  const t = title
    .replace(READ_ALOUD_SUFFIX_RE, '')
    .replace(/^(?:atto|act|parte|part|capitolo|chapter)\s+[\wÀ-ÿ]+\s*[—–:-]\s*/i, '')
    .replace(/\s*\((?:originale|original)[^)]*\)\s*$/i, '')
    .replace(/\s*,\s*parte\s+\w+$/i, '')
    .trim()
  if (!t || t.length > 60) return null
  const arrival = ARRIVAL_RE.exec(t)
  if (arrival) return (arrival[1] ?? arrival[2]).trim()
  return PLACE_TITLE_RE.test(t) ? t : null
}

/** «La Valle Aperta» e «Valle Aperta» sono lo stesso luogo */
const placeKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(?:(?:il|lo|la|i|gli|le|the)\s+|l['’]\s*)/, '')
    .trim()

/**
 * Luoghi che l'avventura non elenca in una sezione propria: dai titoli delle scene e degli atti
 * («Arrivo a Hush», «La Taverna del Trifoglio»), solo se l'avventura non ha una sezione dei luoghi.
 * La descrizione è il testo da leggere ai giocatori.
 */
function addPlacesFromTitles(adventure: Adventure, makeId: (prefix: string) => string): void {
  // con una sezione dei luoghi, l'elenco è quello dell'autore
  if (adventure.locations.length > 0) return
  const known = new Set(adventure.locations.map((l) => placeKey(l.name)))
  const it = adventure.lang === 'it'
  const add = (name: string | null, text: string, where: string) => {
    if (!name || known.has(placeKey(name))) return
    known.add(placeKey(name))
    adventure.locations.push({ id: makeId('entry'), name, tag: '', text: [text, `${it ? 'Nell’avventura' : 'In the adventure'}: ${where}`].filter(Boolean).join('\n\n') })
  }
  for (const part of adventure.parts) {
    add(placeFromTitle(part.title), part.summary || part.scenes[0]?.readAloud.join('\n\n') || '', part.title)
    for (const s of part.scenes) add(placeFromTitle(s.title), s.readAloud.join('\n\n'), `${part.title} › ${s.title}`)
  }
}

function defaultIds(): (prefix: string) => string {
  return (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

interface StatCapture {
  name: string
  header: string
  lines: string[]
  /** Da un titolo "Scheda ambiente: …" */
  environment?: boolean
  /** Titolo originale, con l'eventuale nota "(riferimento comune per tre creature)" */
  rawName?: string
}

/** Blocchi di un personaggio pregenerato, raccolti fino al successivo */
interface PregenCapture {
  name: string
  level: number
  blocks: DocBlock[]
}

/** "Aggressore della Gente-Cardo (riferimento comune per tre creature)" → nome senza la nota tra parentesi */
function statName(raw: string): string {
  return raw
    .replace(/\s*\((?:riferimento|reference|ref\.?)[^)]*\)\s*$/i, '')
    .replace(/\s*\((?:[^)]*\b(?:creature|creatures|copie|copies)\b[^)]*)\)\s*$/i, '')
    .trim()
}

/**
 * Quante creature di una scheda sono citate nel testo: "quattro Scheletri antichi",
 * "i tre Aggressori della Gente-Cardo", "two Forest Wraiths". null se non indicato.
 */
export function mentionedCount(lowerText: string, name: string): number | null {
  let best: number | null = null
  for (const variant of name.split(/\s*\/\s*/).map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 4)) {
    const pattern = variant
      .split(/\s+/)
      .map((w) => {
        const e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return w.length >= 4 && /\p{L}$/u.test(w) ? `${e.slice(0, -1)}\\p{L}{0,2}` : e
      })
      .join('\\s+')
    const re = new RegExp(`(?<!\\p{L})(\\d{1,2}|due|tre|quattro|cinque|sei|sette|otto|two|three|four|five|six|seven|eight)\\s+(?:\\p{L}+\\s+)?${pattern}(?!\\p{L})`, 'gu')
    for (const m of lowerText.matchAll(re)) {
      const n = countWord(m[1])
      if (n !== null && n <= 12) best = Math.max(best ?? 0, n)
    }
  }
  return best
}

export function structureAdventure(blocks: DocBlock[], opts: StructureOptions): AdventureDraft {
  const makeId = opts.makeId ?? defaultIds()
  const lang = detectAdventureLang(blocks)
  const adventure: Adventure = {
    id: makeId('advn'),
    schemaVersion: 1,
    title: '',
    subtitle: '',
    lang,
    origin: { kind: opts.kind, fileName: opts.fileName, importedAt: opts.now ?? Date.now() },
    shareable: opts.kind !== 'pdf',
    meta: { partySize: '', level: '', tier: null, sessions: null, tone: '' },
    premise: '',
    gmTruth: '',
    safety: { contentNotes: '', questions: [] },
    rules: [],
    parts: [],
    cast: [],
    locations: [],
    epilogues: [],
    rewards: [],
    appendix: [],
    adversaryIds: [],
    environmentIds: [],
  }
  const adversaries: LooseResult<AdversaryTemplate>[] = []
  const environments: LooseResult<EnvironmentTemplate>[] = []

  let section: Section = 'front'
  let part: AdventurePart | null = null
  let partLevel = 1
  /** L'atto corrente è un capitolo numerato «3 · ATTO I»: i capitoli numerati dello stesso livello aprono una parte */
  let partNumbered = false
  let scene: AdventureScene | null = null
  let rule: AdventureRule | null = null
  let entry: AdventureEntry | null = null
  let stat: StatCapture | null = null
  let pendingNpc: string | null = null
  let readAloudNext = false
  const inlineAdversaries = new Map<string, string[]>()
  const inlineEnvironment = new Map<string, string>()
  /** Creature per scheda dichiarate nella scheda stessa ("riferimento comune per tre creature") */
  const referenceCounts = new Map<string, number>()
  let pregenSection: { level: number } | null = null
  let pregen: PregenCapture | null = null
  const pregens: AdventurePregen[] = []
  const factions: AdventureEntry[] = []
  const premise: string[] = []
  const truth: string[] = []
  const safety: string[] = []

  const append = (base: string, more: string) => (base ? `${base}\n\n${more}` : more)

  const flushPregen = () => {
    if (!pregen) return
    const parsed = parsePregen(makeId('pregen'), pregen.name, pregen.blocks)
    if (parsed) pregens.push(parsed)
    else {
      // non era un personaggio: il testo resta consultabile in appendice
      const text = pregen.blocks
        .filter((b) => b.kind !== 'heading')
        .map((b) => (b.kind === 'table' ? tableToMarkdown(b.rows) : b.text))
        .join('\n\n')
      if (text.trim()) adventure.appendix.push({ id: makeId('app'), name: pregen.name, tag: '', text })
    }
    pregen = null
  }

  const flushStat = () => {
    if (!stat) return
    // schede senza tier nel titolo ("Scheda: …"): l'intestazione è la riga con rango/tier. In Markdown le
    // righe consecutive formano un solo paragrafo: si cerca la riga, e il corpo non la ripete
    const lines = stat.lines.join('\n').split('\n')
    const header = stat.header || lines.find((l) => /\b(?:Tier|Livello|Rango)\s*:?\s*[1-4]\b/i.test(l)) || ''
    const body = stat.header ? stat.lines.join('\n') : lines.filter((l) => l !== header).join('\n')
    const { tier, words } = parseTierHeader(header)
    const isEnvByHeader = /\b(?:Difficulty|Difficoltà)\b/i.test(header) && !looksLikeAdversary(body)
    const idBase = slug(stat.name) || 'x'
    const sceneId = section === 'part' && scene ? scene.id : null
    const isEnvironment =
      stat.environment ||
      isEnvByHeader ||
      (!looksLikeAdversary(`${header}\n${body}`) &&
        (looksLikeEnvironment(body) || (tier !== null && words.some((w) => /explor|social|travers|event|esplor|attravers|evento|sociale/.test(w)))))
    if (!isEnvironment && looksLikeAdversary(`${header}\n${body}`)) {
      const parsed = parseLooseAdversary({ id: makeId(`adv-${idBase}`), name: stat.name, header, body })
      adversaries.push(parsed)
      const count = referenceCount(stat.rawName ?? stat.name, body)
      if (count) referenceCounts.set(parsed.template.id, count)
      // la scheda sta dentro la scena: l'avversario le appartiene anche se il testo non lo nomina
      if (sceneId) inlineAdversaries.set(sceneId, [...(inlineAdversaries.get(sceneId) ?? []), parsed.template.id])
    } else if (isEnvironment) {
      const parsed = parseLooseEnvironment({ id: makeId(`env-${idBase}`), name: stat.name, header, body })
      environments.push(parsed)
      if (sceneId) inlineEnvironment.set(sceneId, parsed.template.id)
    } else {
      adventure.appendix.push({ id: makeId('app'), name: stat.name, tag: header, text: body })
    }
    stat = null
  }

  const newScene = (title: string): AdventureScene => {
    if (!part) {
      part = { id: makeId('part'), title: lang === 'it' ? 'Avventura' : 'Adventure', summary: '', scenes: [] }
      adventure.parts.push(part)
    }
    const s: AdventureScene = {
      id: makeId('scene'),
      title,
      readAloud: [],
      gmText: '',
      difficulties: [],
      adversaryIds: [],
      environmentId: null,
      countdowns: [],
    }
    part.scenes.push(s)
    return s
  }

  const pushEntry = (list: AdventureEntry[], name: string, tag: string, text: string): AdventureEntry => {
    const e: AdventureEntry = { id: makeId('entry'), name, tag, text }
    entry = e
    list.push(e)
    return e
  }

  const listFor = (s: Section): AdventureEntry[] | null =>
    s === 'cast'
      ? adventure.cast
      : s === 'locations'
        ? adventure.locations
        : s === 'factions'
          ? factions
          : s === 'epilogues'
            ? adventure.epilogues
            : s === 'rewards'
              ? adventure.rewards
              : s === 'appendix'
                ? adventure.appendix
                : null

  const handleText = (text: string, style: 'body' | 'readAloud', leadIn?: string) => {
    // "Bandit Hideout - Tier 1 Exploration": inizia una scheda che raccoglie i paragrafi seguenti
    const firstLine = text.split('\n')[0]
    const inlineHeader = firstLine.match(INLINE_STAT_HEADER_RE)
    if (inlineHeader && parseTierHeader(inlineHeader[2]).words.length > 0) {
      flushStat()
      stat = { name: inlineHeader[1].trim(), header: inlineHeader[2].trim(), lines: text.split('\n').slice(1).filter((l) => l.trim()) }
      entry = null
      return
    }
    if (stat) {
      stat.lines.push(text)
      return
    }
    const cue = READ_ALOUD_CUE.test(text)
    const isReadAloud = style === 'readAloud' || readAloudNext
    readAloudNext = cue

    // Schede senza titolo proprio ("Nome (Reference)\nTier 1 Standard\n…"), come nei PDF ufficiali
    const lines = text.split('\n')
    const tierLine = lines.findIndex((l) => /^\s*(?:Tier|Livello)\s*[1-4]\s+\p{L}/iu.test(l))
    if (tierLine >= 0 && looksLikeAdversary(text)) {
      const nameLine = tierLine > 0 ? lines[tierLine - 1] : ''
      const before = lines.slice(0, Math.max(0, tierLine - 1)).join('\n').trim()
      if (before) handleText(before, style)
      const name = nameLine.replace(/\s*\((?:Reference|Riferimento)\)\s*$/i, '').trim() || lines[tierLine]
      const parsed = parseLooseAdversary({ id: makeId(`adv-${slug(name) || 'x'}`), name, header: lines[tierLine], body: lines.slice(tierLine + 1).join('\n') })
      adversaries.push(parsed)
      // la scheda sta dentro la scena: l'avversario le appartiene anche se il testo non lo nomina
      if (section === 'part' && scene) inlineAdversaries.set(scene.id, [...(inlineAdversaries.get(scene.id) ?? []), parsed.template.id])
      return
    }

    switch (section) {
      case 'front':
        if (!adventure.meta.partySize && !adventure.meta.level && looksLikeMeta(text)) {
          adventure.meta = parseMeta(text)
          return
        }
        premise.push(paraMarkdown(text, leadIn))
        return
      case 'skip':
        return
      case 'premise': {
        const split = splitLeadIn(text, leadIn)
        if (split && TRUTH_RE.test(split.lead)) truth.push(split.rest)
        else premise.push(paraMarkdown(text, leadIn))
        return
      }
      case 'safety':
        safety.push(text)
        adventure.safety.questions.push(...extractQuestions(text))
        return
      case 'rules':
        if (!rule) {
          rule = { id: makeId('rule'), title: lang === 'it' ? 'Regola' : 'Rule', text: '', suggestion: null }
          adventure.rules.push(rule)
        }
        rule.text = append(rule.text, paraMarkdown(text, leadIn))
        return
      case 'part':
        if (!scene && isReadAloud) scene = newScene(lang === 'it' ? 'Apertura' : 'Opening')
        if (!scene) {
          if (part) part.summary = append(part.summary, paraMarkdown(text, leadIn))
          return
        }
        if (isReadAloud && !cue) scene.readAloud.push(text)
        else {
          scene.gmText = append(scene.gmText, paraMarkdown(text, leadIn))
          // «**Fidget — Umano dei boschi, pronomi neutri.** Un bambino…»: un PNG presentato nella scena
          const split = splitLeadIn(text, leadIn)
          const role = split ? splitRole(split.lead) : null
          if (split && role?.tag && role.name.split(/\s+/).length <= 5 && INLINE_NPC_TAG_RE.test(role.tag) && !adventure.cast.some((c) => c.name === role.name)) {
            adventure.cast.push({ id: makeId('entry'), name: role.name, tag: role.tag, text: append(split.rest, lang === 'it' ? `Scena: ${scene.title}` : `Scene: ${scene.title}`) })
          }
        }
        return
      default: {
        const list = listFor(section)!
        // carta di un PNG da ritagliare ("BARONESS ILRYELLE Description: … Connection: …"); quelle vuote ("NAME:") no
        const card = section === 'cast' ? text.match(NPC_CARD_RE) : null
        if (card) {
          if (card[1] && card[2].trim()) {
            pushEntry(adventure.cast, displayTitle(card[1].trim(), lang), '', [card[2].trim(), card[3]?.trim() ? `Connection: ${card[3].trim()}` : ''].filter(Boolean).join('\n\n'))
            // il testo che segue le carte non appartiene all'ultima
            entry = null
          }
          return
        }
        const split = splitLeadIn(text, leadIn)
        if (split) {
          const { name, tag } = splitRole(split.lead)
          // in una sezione del cast, le voci senza ruolo ("Locanda del Gufo.") sono luoghi
          const target = section === 'cast' && !tag ? adventure.locations : list
          pushEntry(target, name, tag, split.rest)
        } else if (entry && (list.includes(entry) || (section === 'cast' && adventure.locations.includes(entry)))) {
          // voce aperta da un titolo o da un attacco in grassetto: il testo seguente le appartiene
          entry.text = append(entry.text, text)
        } else if (section === 'appendix' || section === 'cast' || section === 'locations') {
          pushEntry(adventure.appendix, '', '', text)
        } else {
          pushEntry(list, '', '', text)
        }
      }
    }
  }

  let seenTitle = false
  let emptyHeading: AdventureEntry | null = null
  /** Livello del titolo che ha aperto la sezione corrente, e da che livello i titoli diventano voci */
  let sectionLevel = 1
  let entriesLevel = 2
  let textSinceSection = false
  /** Titolo della sezione corrente, normalizzato ("characters & locations") */
  let sectionTitle = ''
  /** PNG aperti dalla riga dei pronomi prima del titolo della loro sezione */
  let castByPronouns = false
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi]
    if (b.kind === 'heading') {
      const pendingRunning = emptyHeading
      emptyHeading = null
      flushStat()
      pendingNpc = null
      readAloudNext = false
      if (!seenTitle) {
        // "A LOCATION FOR DAGGERHEART" sopra "SABLEWOOD": il titolo vero è il successivo di livello 1
        const next = blocks[bi + 1]
        if (b.level > 1 && next?.kind === 'heading' && next.level === 1 && sectionOf(next.text) === null) {
          adventure.subtitle = displayTitle(b.text, lang)
          continue
        }
        seenTitle = true
        // un documento che inizia con una sezione ("Narrative Overview", un PDF letto da metà) prende il titolo dal file
        if (opts.sectionScenes || sectionOf(b.text) === null) {
          const t = b.text.trim()
          adventure.title = t === t.toUpperCase() ? titleCaseName(t, lang) : t
          continue
        }
        adventure.title = titleFromFileName(opts.fileName)
      }
      // Sottotitolo: titoli subito dopo il titolo, prima di qualunque testo o sezione riconosciuta
      if (!opts.sectionScenes && section === 'front' && premise.length === 0 && !adventure.meta.partySize && sectionOf(b.text) === null && b.level > 1 && !PREMISE_PART_RE.test(normHeading(b.text))) {
        adventure.subtitle = adventure.subtitle ? `${adventure.subtitle} — ${displayTitle(b.text, lang)}` : displayTitle(b.text, lang)
        // "A tier 1 Daggerheart adventure for 3–5 players…": il sottotitolo dice anche rango e giocatori
        if (!adventure.meta.level && !adventure.meta.tier && looksLikeMeta(b.text)) adventure.meta = parseMeta(b.text)
        continue
      }

      // Personaggi pregenerati: un titolo per personaggio, le sue sottosezioni fino al successivo
      if (pregenSection) {
        const kind = sectionOf(b.text)
        const sub = pregenSubsection(b.text)
        if (kind !== null && kind !== 'pregens' && sub === null) {
          flushPregen()
          pregenSection = null
        } else if (pregen && (sub !== null || b.level > pregen.level)) {
          pregen.blocks.push(b)
          continue
        } else if (!pregen || b.level <= pregen.level) {
          flushPregen()
          pregen = { name: displayTitle(b.text, lang), level: b.level, blocks: [] }
          continue
        }
      }
      if (sectionOf(b.text) === 'pregens') {
        flushPregen()
        pregenSection = { level: b.level }
        section = 'pregens'
        scene = null
        continue
      }

      // "Scheda: Madre strige-lupo" / "Scheda ambiente: Valle Aperta": la scheda resta nella scena corrente
      const statHeading = b.text.replace(/^\s*\d+[.)]\s+/, '').match(STAT_HEADING_RE)
      if (statHeading) {
        const rawName = statHeading[2].trim()
        stat = { name: statName(rawName), rawName, header: '', lines: [], environment: !!statHeading[1] }
        entry = null
        continue
      }

      // "Nome — Tier 3 Standard": scheda; "Appendice — avversari, Tier 3" (senza tipo) no
      const { tier, words } = parseTierHeader(b.text)
      if (tier !== null && words.length > 0) {
        const [name, ...rest] = b.text.split(/\s+[—–-]\s+/)
        stat = { name: name.trim(), header: rest.join(' — ') || b.text, lines: [] }
        entry = null
        continue
      }

      // Avventure ufficiali: il nome in un titolo e, nel paragrafo sotto, "Tier 1 Ranged" o "Highborne Goblin (she/her)"
      const next = blocks[bi + 1]
      const nextLines = next?.kind === 'para' ? next.text.split('\n').map((l) => l.trim()).filter(Boolean) : []
      if (nextLines.length > 0 && TIER_LINE_RE.test(nextLines[0]) && parseTierHeader(nextLines[0]).words.length > 0) {
        stat = { name: displayTitle(b.text, lang), header: nextLines[0], lines: nextLines.slice(1) }
        entry = null
        bi++
        continue
      }
      if (opts.sectionScenes && b.level > 1) {
        section = 'part'
        scene = newScene(displayTitle(b.text, lang).replace(READ_ALOUD_SUFFIX_RE, ''))
        continue
      }
      if (section !== 'part' && nextLines.length > 0 && nextLines.length <= 3 && PRONOUNS_RE.test(nextLines[0]) && sectionOf(b.text) === null) {
        section = 'cast'
        castByPronouns = true
        // i titoli dello stesso livello che seguono sono voci (PNG o, senza pronomi, luoghi)
        entriesLevel = Math.min(entriesLevel, b.level)
        scene = null
        rule = null
        pushEntry(adventure.cast, displayTitle(b.text, lang), nextLines.join(' · '), '')
        bi++
        continue
      }
      if (PREMISE_PART_RE.test(normHeading(b.text)) && (section === 'front' || section === 'premise')) {
        section = 'premise'
        scene = null
        rule = null
        entry = null
        premise.push(`**${displayTitle(b.text, lang)}**`)
        continue
      }

      const h = normHeading(b.text)
      const npc = b.text.match(/^(.+?)\s+come\s+(?:PNG|antagonista)$/i)
      if (npc) {
        pendingNpc = `${npc[1].trim()} — ${b.text.replace(/^.+?\s+come\s+/i, '')}`
        continue
      }
      const kind = sectionOf(b.text)
      entry = null

      // «7 · CHIAVE DELLE STANZE» dopo «6 · ATTO IV»: capitolo fratello, non una scena dell'atto
      const siblingChapter = section === 'part' && kind === null && partNumbered && b.level === partLevel && DOT_NUMBER_RE.test(b.text)
      if ((kind === 'part' && !SCENE_RE.test(h)) || siblingChapter) {
        // un titolo di pagina senza testo subito prima dell'atto ne diventa il sottotitolo ("Act One — The merchant cart")
        const running = pendingRunning
        let title = displayTitle(b.text.replace(DOT_NUMBER_RE, ''), lang)
        if (running) {
          title = `${title} — ${running.name}`
          adventure.appendix = adventure.appendix.filter((e) => e !== running)
          adventure.locations = adventure.locations.filter((e) => e !== running)
        }
        part = { id: makeId('part'), title, summary: '', scenes: [] }
        partLevel = b.level
        partNumbered = DOT_NUMBER_RE.test(b.text)
        adventure.parts.push(part)
        scene = null
        rule = null
        section = 'part'
        continue
      }
      // dentro un atto, un titolo non riconosciuto dello stesso livello o più piccolo è una scena
      // (nei PDF atto e scene hanno spesso la stessa dimensione)
      if (SCENE_RE.test(h) || (section === 'part' && kind === null && b.level >= partLevel)) {
        section = 'part'
        scene = newScene(displayTitle(b.text, lang).replace(READ_ALOUD_SUFFIX_RE, ''))
        continue
      }
      if (kind === 'rules' || (section === 'rules' && kind === null && b.level > 1)) {
        section = 'rules'
        rule = { id: makeId('rule'), title: displayTitle(b.text, lang), text: '', suggestion: null }
        adventure.rules.push(rule)
        continue
      }
      // "LOOT" seguito da "ITEMS", "CONSUMABLES": sottotitoli della stessa sezione a voci
      // (non "CHARACTERS & LOCATIONS" dopo PNG riconosciuti dai pronomi: è il titolo della sezione)
      if (kind && kind === section && kind !== 'appendix' && listFor(kind) && !(kind === 'cast' && castByPronouns)) {
        pushEntry(listFor(kind)!, displayTitle(b.text, lang), '', '')
        continue
      }
      if (kind) {
        section = kind
        sectionTitle = h
        castByPronouns = false
        scene = null
        rule = null
        sectionLevel = b.level
        entriesLevel = b.level + 1
        textSinceSection = false
        continue
      }
      // Nelle sezioni a voci (luoghi, fazioni, PNG, ricompense, epiloghi) un titolo apre una voce.
      // Se il titolo della sezione è seguito subito da titoli dello stesso livello (PDF), valgono anche quelli.
      const list = listFor(section)
      if (list && section !== 'appendix') {
        if (b.level === sectionLevel && !textSinceSection && entriesLevel > sectionLevel) entriesLevel = sectionLevel
        if (b.level >= entriesLevel) {
          const { name, tag } = splitRole(displayTitle(b.text, lang))
          // "CHARACTERS & LOCATIONS": senza la riga dei pronomi sotto il nome, la voce è un luogo
          const asPlace = section === 'cast' && /locat|luogh/.test(sectionTitle) && !tag && !PRONOUNS_RE.test(nextLines[0] ?? '')
          const added = pushEntry(asPlace ? adventure.locations : list, name, tag, '')
          // senza testo prima di un atto è un titolo di pagina ("A CITY IN CELEBRATION" sopra "ACT ONE")
          if (asPlace) emptyHeading = added
          textSinceSection = true
          continue
        }
      }
      // titolo non riconosciuto: nuova voce d'appendice che raccoglie il testo seguente
      section = 'appendix'
      scene = null
      emptyHeading = pushEntry(adventure.appendix, displayTitle(b.text, lang), '', '')
      continue
    }
    emptyHeading = null
    textSinceSection = true

    // testo di un personaggio pregenerato: lo legge parsePregen
    if (pregenSection) {
      if (pregen) pregen.blocks.push(b)
      else if (b.kind === 'para') pushEntry(adventure.appendix, lang === 'it' ? 'Personaggi pregenerati' : 'Pregenerated characters', '', b.text)
      continue
    }

    if (b.kind === 'table') {
      if (stat) {
        const rows = b.rows[0]?.length === 2 && /^(Voce|Field)$/i.test(b.rows[0][0]) ? b.rows.slice(1) : b.rows
        stat.lines.push(rows.map((r) => (r.length === 2 ? `${r[0]}: ${r[1]}` : r.join(' | '))).join('\n'))
        continue
      }
      handleText(tableToMarkdown(b.rows), 'body')
      continue
    }

    if (!seenTitle && b.text.trim()) {
      adventure.title = cleanLeadIn(b.text).slice(0, 80)
      seenTitle = true
      continue
    }
    if (pendingNpc) {
      const { tier } = parseTierHeader(b.text)
      if (tier !== null) {
        const [epithet] = b.text.split(/\s*[·|]\s*Tier\s*/i)
        stat = { name: `${pendingNpc} — ${epithet.trim()}`, header: b.text, lines: [] }
        pendingNpc = null
        continue
      }
    }
    handleText(b.text, b.style, b.leadIn)
  }
  flushStat()
  flushPregen()

  addPlacesFromTitles(adventure, makeId)
  adventure.premise = premise.join('\n\n')
  adventure.gmTruth = truth.join('\n\n')
  adventure.safety.contentNotes = safety.join('\n\n')
  // un titolo non riconosciuto senza testo (titolo di pagina, sezione vuota) non serve in appendice
  adventure.appendix = adventure.appendix.filter((e) => e.text.trim())
  // il titolo del capitolo ("Regole di scena") senza testo proprio non è una regola
  adventure.rules = adventure.rules.filter((r) => r.text.trim())
  for (const r of adventure.rules) r.suggestion = ruleSuggestion(r.title, r.text)

  // voci aperte da un titolo che non ha testo proprio ("Settlements" sopra i singoli insediamenti)
  for (const key of ['cast', 'locations', 'epilogues', 'rewards'] as const) adventure[key] = adventure[key].filter((e) => e.text.trim())

  // la stessa scheda ripetuta (riquadro d'esempio e scheda completa): resta la prima, la più completa
  for (let i = adversaries.length - 1; i >= 0; i--) {
    const a = adversaries[i]
    const first = adversaries.findIndex((x) => x.template.name.toLowerCase() === a.template.name.toLowerCase())
    if (first === i) continue
    const keep = adversaries[first].confidence === 'low' && a.confidence === 'high' ? i : first
    const drop = keep === i ? first : i
    const keptId = adversaries[keep].template.id
    const droppedId = adversaries[drop].template.id
    for (const [sceneId, ids] of inlineAdversaries) inlineAdversaries.set(sceneId, [...new Set(ids.map((id) => (id === droppedId ? keptId : id)))])
    if (referenceCounts.has(droppedId) && !referenceCounts.has(keptId)) referenceCounts.set(keptId, referenceCounts.get(droppedId)!)
    adversaries.splice(drop, 1)
  }

  // Collegamenti delle scene: difficoltà, conti alla rovescia, avversari e ambienti citati per nome
  for (const p of adventure.parts) {
    for (const s of p.scenes) {
      const text = [...s.readAloud, s.gmText].join('\n')
      s.difficulties = extractDifficulties(s.gmText)
      s.countdowns = extractCountdowns(text, s.title)
      const lower = text.toLowerCase()
      const inline = inlineAdversaries.get(s.id) ?? []
      s.adversaryIds = adversaries.filter((a) => inline.includes(a.template.id) || nameMentioned(lower, a.template.name)).map((a) => a.template.id)
      s.environmentId = inlineEnvironment.get(s.id) ?? environments.find((e) => nameMentioned(lower, e.template.name))?.template.id ?? null

      // Scontro preparato: se la scena contiene una scheda o dice quante creature compaiono
      const entries = s.adversaryIds.map((id) => {
        const a = adversaries.find((x) => x.template.id === id)!
        const mentioned = mentionedCount(lower, a.template.name)
        return { adversaryId: id, count: mentioned ?? referenceCounts.get(id) ?? 1, explicit: mentioned !== null || inline.includes(id) }
      })
      if (entries.some((e) => e.explicit)) {
        s.encounter = { entries: entries.map(({ adversaryId, count }) => ({ adversaryId, count })), environmentId: s.environmentId }
      }
    }
  }
  pruneEncounters(adventure.parts.flatMap((p) => p.scenes))
  adventure.adversaryIds = adversaries.map((a) => a.template.id)
  adventure.environmentIds = environments.map((e) => e.template.id)
  if (pregens.length > 0) adventure.pregens = pregens
  if (factions.length > 0) adventure.factions = factions.filter((f) => f.name || f.text.trim())
  if (!adventure.title) adventure.title = opts.fileName.replace(/\.[^.]+$/, '')
  return { adventure, adversaries, environments }
}

/**
 * Uno scontro contenuto in un altro (stesse schede, non più creature) è la stessa battaglia
 * vista da un'altra scena: la scheda descritta a parte, la preparazione della mappa.
 * Resta il primo scontro più completo, che eredita l'ambiente se non ne ha uno.
 */
export function pruneEncounters(scenes: AdventureScene[]): void {
  const withEncounter = scenes.filter((s) => s.encounter)
  const covers = (big: AdventureScene, small: AdventureScene) =>
    small.encounter!.entries.every((e) => big.encounter!.entries.some((b) => b.adversaryId === e.adversaryId && b.count >= e.count))
  for (const s of withEncounter) {
    const keeper = withEncounter.find((o) => o !== s && o.encounter && covers(o, s) && (!covers(s, o) || withEncounter.indexOf(o) < withEncounter.indexOf(s)))
    if (!keeper || !s.encounter) continue
    keeper.encounter!.environmentId ??= s.encounter.environmentId
    delete s.encounter
  }
}

/**
 * Nome citato nel testo, anche al plurale ("Ombre della Caccia" per "Ombra della Caccia").
 * Per nomi composti ("Satiro del Crepuscolo / Aconito") basta una delle varianti.
 */
export function nameMentioned(lowerText: string, name: string): boolean {
  return name
    .split(/\s*\/\s*/)
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n.length >= 4)
    .some((n) => {
      const pattern = n
        .split(/\s+/)
        .map((w) => {
          const e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          // le parole lunghe tollerano la desinenza (singolare/plurale, maschile/femminile)
          return w.length >= 4 && /\p{L}$/u.test(w) ? `${e.slice(0, -1)}\\p{L}{0,2}` : e
        })
        .join('\\s+')
      return new RegExp(`(?<!\\p{L})${pattern}(?!\\p{L})`, 'u').test(lowerText)
    })
}
