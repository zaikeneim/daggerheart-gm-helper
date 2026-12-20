import type {
  AdversaryTemplate,
  AdversaryType,
  EnvironmentTemplate,
  EnvironmentType,
  Experience,
  Feature,
  FeatureKind,
  Tier,
} from '../types.ts'
import { canonicalDamageType, canonicalRange, IT_ADVERSARY_TYPES, IT_ENVIRONMENT_TYPES, IT_FEATURE_KINDS, titleCaseName, UPPER, type BookLang } from './vocab.ts'

/**
 * Converte il testo estratto dalle pagine delle schede (capitolo 4 del manuale)
 * in avversari e ambienti strutturati. Funziona sul testo, non sul PDF: così è
 * testabile senza pdfjs e riutilizzabile con altre fonti testuali.
 * Supporta il manuale inglese e quello italiano.
 */

export interface PageText {
  page: number
  text: string
}

export interface ParseResult {
  adversaries: AdversaryTemplate[]
  environments: EnvironmentTemplate[]
  warnings: string[]
}

type Kind = 'adversary' | 'environment'

const ADVERSARY_TYPES: AdversaryType[] = [
  'Bruiser',
  'Horde',
  'Leader',
  'Minion',
  'Ranged',
  'Skulk',
  'Social',
  'Solo',
  'Standard',
  'Support',
]
const ENVIRONMENT_TYPES: EnvironmentType[] = ['Exploration', 'Social', 'Traversal', 'Event']

type Field = 'description' | 'motives' | 'impulses' | 'stats' | 'atk' | 'experience' | 'potential' | 'features'

interface TierLine {
  type: AdversaryType | EnvironmentType
  /** Tipo di scheda deducibile dal solo nome del tipo (in inglese "Social" vale per entrambi) */
  kind: Kind | null
  explicitTier?: number
  rest: string
}

interface Vocab {
  section: RegExp
  sectionKind: (word: string) => Kind
  /** Titoli che aprono una sezione senza indicare il tier (il tier è scritto in ogni scheda) */
  sectionStart: [RegExp, Kind][]
  sectionEnd: RegExp
  footer: RegExp
  tierLine: (text: string) => TierLine | null
  labels: [RegExp, Field][]
  impulses: RegExp
  difficulty: RegExp
  thresholds: RegExp
  none: string
  hp: RegExp
  feature: RegExp
  featureKind: (word: string) => FeatureKind
  fear: RegExp
  hordeName: RegExp
  hordeSize: RegExp
  hordeDamage: RegExp
  minionName: RegExp
  minionEvery: RegExp
  /** Parole che, a fine o inizio riga, indicano un nome spezzato su due righe */
  nameConnectors: RegExp
}

const EN: Vocab = {
  section: /^TIER\s+(\d)\s+(ADVERSARIES|ENVIRONMENTS)\b/,
  sectionKind: (w) => (w === 'ADVERSARIES' ? 'adversary' : 'environment'),
  sectionStart: [],
  // Titoli che chiudono la sezione schede (es. pagine introduttive agli ambienti)
  sectionEnd: /^(Using (Adversaries|Environments)|Adversary Stat Blocks|Environment Stat Blocks|CHAPTER\b)/,
  footer: /^\d+\s*Chapter\s+\d+:/,
  // "Tier  Solo" (la cifra del tier spesso si perde nell'estrazione) o "Tier 2 Solo"
  tierLine: (text) => {
    const m = text.match(/^Tier\s*(\d)?\s+([A-Z][a-z]+)\b(.*)$/)
    if (!m) return null
    const word = m[2]
    const isAdv = ADVERSARY_TYPES.includes(word as AdversaryType)
    const isEnv = ENVIRONMENT_TYPES.includes(word as EnvironmentType)
    if (!isAdv && !isEnv) return null
    return {
      type: word as AdversaryType | EnvironmentType,
      kind: isAdv && isEnv ? null : isAdv ? 'adversary' : 'environment',
      explicitTier: m[1] ? parseInt(m[1], 10) : undefined,
      rest: m[3].trim(),
    }
  },
  labels: [
    [/^Motives\s*&\s*Tactics\s*:/, 'motives'],
    [/^Impulses\s*:/, 'impulses'],
    [/^Difficulty\s*:/, 'stats'],
    [/^ATK\s*:/, 'atk'],
    [/^Experiences?\s*:/, 'experience'],
    [/^Potential Adversaries\s*:/, 'potential'],
    [/^FEATURES\s*$/, 'features'],
  ],
  impulses: /^Impulses\s*:/,
  difficulty: /Difficulty\s*:\s*(\d+)/,
  thresholds: /Thresholds\s*:\s*(\d+|None)(?:\s*\/\s*(\d+|None))?/,
  none: 'None',
  hp: /\bHP\s*:\s*(\d+)/,
  feature: /^(.{2,80}?)\s+[-–—‐]\s+(Passive|Action|Reaction)\s*:\s*(.*)$/,
  featureKind: (w) => w as FeatureKind,
  fear: /spend\s+(a|an|\d+)\s+Fear/i,
  hordeName: /^Horde\b/,
  hordeSize: /\((\d+)\s*\/\s*HP\)/,
  hordeDamage: /deals?\s+(\d*d\d+(?:\s*[+\-−]\s*\d+)?|\d+)\s+(?:physical|magic|direct)/i,
  minionName: /^Minion\b/,
  minionEvery: /For every\s+(\d+)\s+damage/i,
  nameConnectors: /(:|\b(OF|THE|AND))$/,
}

const IT: Vocab = {
  section: /^(AVVERSARI|AMBIENTI) DI RANGO\s*(\d)\b/,
  sectionKind: (w) => (w === 'AVVERSARI' ? 'adversary' : 'environment'),
  sectionStart: [
    [/^Blocchi Statistiche degli Avversari$/i, 'adversary'],
    [/^Blocchi Statistiche degli Ambienti$/i, 'environment'],
  ],
  sectionEnd: /^(UTILIZZARE GLI (AVVERSARI|AMBIENTI)|USARE GLI AVVERSARI|CAPITOLO\b)/,
  footer: /^\d*\s*Capitolo\s+\d+:/,
  // "Orda di Rango 1 (5/PF)", "Avversario Base di Rango 2", "Contesto Sociale di Rango 1"
  tierLine: (text) => {
    const m = text.match(/^(.+?)\s+di rango\s*(\d)?\s*(.*)$/i)
    if (!m) return null
    const word = m[1].toLowerCase()
    const adv = IT_ADVERSARY_TYPES[word]
    const env = IT_ENVIRONMENT_TYPES[word]
    if (!adv && !env) return null
    return { type: adv ?? env, kind: adv ? 'adversary' : 'environment', explicitTier: m[2] ? parseInt(m[2], 10) : undefined, rest: m[3].trim() }
  },
  labels: [
    [/^Motivazioni\s*e\s*Tattiche\s*:/i, 'motives'],
    [/^Impeti\s*:/i, 'impulses'],
    [/^Difficoltà\s*:/i, 'stats'],
    [/^ATT\s*:/, 'atk'],
    [/^Esperienz[ae]\s*:/i, 'experience'],
    [/^Potenziali avversari\s*:/i, 'potential'],
    [/^CARATTERISTICH?[EA]\s*$/, 'features'],
  ],
  impulses: /^Impeti\s*:/i,
  difficulty: /Difficoltà\s*:\s*(\d+)/i,
  thresholds: /Soglie\s*:\s*(\d+|Nessuna)(?:\s*\/\s*(\d+|Nessuna))?/i,
  none: 'Nessuna',
  hp: /\bPF\s*:\s*(\d+)/,
  feature: /^(.{2,80}?)\s*[-–—‐]\s+(Passiv[ao]|Azione|Reazione)\s*:\s*(.*)$/i,
  featureKind: (w) => IT_FEATURE_KINDS[w.toLowerCase().replace(/^passivo$/, 'passiva')],
  fear: /spendete\s+(una|un|\d+)\s+Paur[ae]/i,
  hordeName: /^Orda\b/,
  hordeSize: /\((\d+)\s*\/\s*PF\)/,
  hordeDamage: /infligge(?:\s+invece)?\s+(\d*d\d+(?:\s*[+\-−]\s*\d+)?|\d+)\s+danni\s+(?:fisici|magici|diretti)/i,
  minionName: /^Seguace\b/,
  minionEvery: /Per ogni\s+(\d+)\s+danni/i,
  nameConnectors: /(:|\b(DI|DEL|DELLA|DELLO|DELLE|DEI|DEGLI|DA|E|CON|IN)|\bDELL['’])$/,
}

export const STAT_VOCAB: Record<BookLang, Vocab> = { en: EN, it: IT }

const CAPS_RE = new RegExp(`^[${UPPER}0-9 :,'’()&.!\\-–]+$`)
const IT_NAME_START = /^(DI|DEL|DELLA|DELLO|DELLE|DEI|DEGLI|DELL['’])\b/
// Intestazioni correnti (nomi in maiuscolo) incollate a fine riga dopo la punteggiatura
const TRAILING_HEADER_RE = new RegExp(`([.!?)”"])\\s*[${UPPER}][${UPPER}0-9 '’:,-]{3,}$`)
// ...o varianti minuscolo+maiuscolo incollate (es. "realm-breakerFALLEN WARLORD:: ...")
const GLUED_HEADER_RE = new RegExp(`([.!?)”"])\\s*\\S*[a-zà-ù][${UPPER}]{3,}.*$`)
const TRAILING_NAME_RE = new RegExp(`^(.*[.!?)”"])\\s*([${UPPER}][${UPPER}0-9 '’:,-]{3,})$`)

/**
 * Il manuale stampa alcune cifre (tier, "Horde (X/HP)", "Minion (X)") con un
 * font decorativo mappato nell'area Unicode privata: U+E53F = 0, U+E541..E549 = 1..9.
 */
const PRIVATE_USE_RE = new RegExp(`[${String.fromCharCode(0xe000)}-${String.fromCharCode(0xf8ff)}]`, 'g')

function decodePrivateDigits(s: string): string {
  return s.replace(PRIVATE_USE_RE, (ch) => {
    const code = ch.charCodeAt(0)
    if (code === 0xe53f) return '0'
    if (code >= 0xe541 && code <= 0xe549) return String(code - 0xe540)
    return ''
  })
}

export function cleanLine(raw: string): string {
  return (
    decodePrivateDigits(raw)
      .replace(/\xa0/g, ' ')
      .replace(/\s+/g, ' ')
      // legature spezzate dall'estrazione: "confl ict" -> "conflict", "profi t" -> "profit"
      .replace(/(fi|fl) (?=[a-zà-ù])/g, '$1')
      .trim()
  )
}

function toNumber(s: string): number {
  return parseInt(s.replace(/[−–]/g, '-').replace(/\s/g, ''), 10)
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function parseExperiences(s: string): Experience[] {
  if (!s) return []
  return s
    .split(',')
    .map((part) => part.trim())
    .map((part) => {
      const m = part.match(/^(.+?)\s*([+\-−]\s*\d+)$/)
      return m ? { name: m[1].trim(), bonus: toNumber(m[2]) } : { name: part, bonus: 0 }
    })
    .filter((e) => e.name.length > 0)
}

function fearCostOf(text: string, v: Vocab): number | undefined {
  const m = text.match(v.fear)
  if (!m) return undefined
  return /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : 1
}

function splitPrompts(text: string): { text: string; prompts?: string } {
  // Le domande in corsivo degli ambienti seguono il testo della regola.
  const m = text.match(new RegExp(`^([\\s\\S]*?[.!)”"])\\s+((?:[${UPPER}¿][^.!?]*\\?\\s*)+)$`))
  if (!m) return { text }
  return { text: m[1].trim(), prompts: m[2].trim() }
}

/** Unisce una riga alla precedente (le righe spezzate del manuale italiano sono già senza sillabazione) */
function joinLine(prev: string, line: string, sep = ' '): string {
  return prev ? `${prev}${sep}${line}` : line
}

interface RawBlock {
  name: string
  type: AdversaryType | EnvironmentType
  typeRest: string
  explicitTier?: number
  sectionTier: number
  sectionKind: Kind
  lines: string[]
  page: number
}

function splitBlocks(pages: PageText[], v: Vocab, lang: BookLang, warnings: string[]): RawBlock[] {
  const lines: { text: string; page: number }[] = []
  for (const p of pages) {
    for (const raw of p.text.split(/\r?\n/)) {
      const text = cleanLine(raw)
      if (!text || v.footer.test(text)) continue
      // titolo di sezione con il nome della prima scheda incollato: "…(LIVELLI 2–4)APPRENDISTA"
      const glued = v.section.test(text) ? text.match(/^(.*?\))\s*(\S.*)$/) : null
      if (glued) {
        lines.push({ text: glued[1], page: p.page }, { text: glued[2], page: p.page })
        continue
      }
      lines.push({ text, page: p.page })
    }
  }
  // nome della scheda incollato alla fine dell'ultima riga della scheda precedente:
  // "…diventano immediatamente Protagoniste. MELMA VERDE PICCOLA" / "Seguace di Rango 1"
  for (let i = lines.length - 2; i >= 0; i--) {
    const m = lines[i].text.match(TRAILING_NAME_RE)
    if (m && v.tierLine(lines[i + 1].text)) lines.splice(i, 1, { text: m[1], page: lines[i].page }, { text: m[2], page: lines[i].page })
  }

  let section: { tier: number; kind: Kind } | null = null
  const starts: { index: number; nameStart: number; block: RawBlock }[] = []

  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].text
    if (v.sectionEnd.test(text)) {
      section = null
      continue
    }
    const start = v.sectionStart.find(([re]) => re.test(text))
    if (start) {
      section = { tier: 0, kind: start[1] }
      continue
    }
    const sec = text.match(v.section)
    if (sec) {
      section = lang === 'it' ? { tier: parseInt(sec[2], 10), kind: v.sectionKind(sec[1]) } : { tier: parseInt(sec[1], 10), kind: v.sectionKind(sec[2]) }
      continue
    }
    const tl = v.tierLine(text)
    if (!tl || !section || i === 0) continue
    const prev = lines[i - 1].text
    if (!CAPS_RE.test(prev) || v.section.test(prev)) continue
    let name = prev
    let nameStart = i - 1
    const prev2 = i >= 2 ? lines[i - 2].text : ''
    const samePage = i >= 2 && lines[i - 2].page === lines[i - 1].page
    if (samePage && CAPS_RE.test(prev2) && !v.section.test(prev2) && (v.nameConnectors.test(prev2) || (lang === 'it' && IT_NAME_START.test(prev)))) {
      name = `${prev2} ${prev}`
      nameStart = i - 2
    }
    starts.push({
      index: i,
      nameStart,
      block: {
        name: titleCaseName(name, lang),
        type: tl.type,
        typeRest: tl.rest,
        explicitTier: tl.explicitTier,
        sectionTier: section.tier,
        sectionKind: section.kind,
        lines: [],
        page: lines[i].page,
      },
    })
  }

  for (let s = 0; s < starts.length; s++) {
    const end = s + 1 < starts.length ? starts[s + 1].nameStart : lines.length
    const body: string[] = []
    for (let j = starts[s].index + 1; j < end; j++) {
      const t = lines[j].text
      if (v.section.test(t) || v.sectionEnd.test(t)) break
      body.push(t.replace(TRAILING_HEADER_RE, '$1').replace(GLUED_HEADER_RE, '$1'))
    }
    starts[s].block.lines = body
  }

  if (starts.length === 0) warnings.push('Nessuna scheda trovata: le pagine selezionate non sembrano contenere avversari o ambienti.')
  return starts.map((s) => s.block)
}

function collectFields(lines: string[], v: Vocab) {
  const fields: Record<Exclude<Field, 'features'>, string> = {
    description: '',
    motives: '',
    impulses: '',
    stats: '',
    atk: '',
    experience: '',
    potential: '',
  }
  const featureLines: string[] = []
  let current: Field = 'description'
  for (const line of lines) {
    const label = v.labels.find(([re]) => re.test(line))
    if (label && current !== 'features') {
      current = label[1]
      if (current === 'features') continue
      // la riga delle statistiche contiene più etichette: la teniamo intera
      fields[current] = current === 'stats' ? line : line.replace(label[0], '').trim()
      continue
    }
    if (current === 'features') featureLines.push(line)
    else fields[current] = joinLine(fields[current], line)
  }
  return { fields, featureLines }
}

// "Nome della caratteristica -" a fine riga, tipo e testo sulla riga dopo
const SPLIT_FEATURE_HEAD = /\s[-–—‐]$/
const FEATURE_KIND_START = /^(Passive|Action|Reaction|Passiv[ao]|Azione|Reazione)\s*:/i

function parseFeatures(rawLines: string[], v: Vocab): Feature[] {
  const lines: string[] = []
  for (const line of rawLines) {
    const prev = lines[lines.length - 1]
    if (prev !== undefined && SPLIT_FEATURE_HEAD.test(prev) && FEATURE_KIND_START.test(line)) lines[lines.length - 1] = `${prev} ${line}`
    else lines.push(line)
  }
  const out: Feature[] = []
  for (const line of lines) {
    const m = line.match(v.feature)
    if (m) {
      out.push({ name: m[1].trim(), kind: v.featureKind(m[2]), text: m[3].trim() })
      continue
    }
    // intestazioni correnti in maiuscolo stampate a fondo pagina
    if (CAPS_RE.test(line) && line.length > 3) continue
    const last = out[out.length - 1]
    if (!last) continue
    last.text = joinLine(last.text, line, line.startsWith('•') ? '\n' : ' ')
  }
  return out.map((f) => {
    const fearCost = fearCostOf(f.text, v)
    return fearCost ? { ...f, fearCost } : f
  })
}

function parseAdversary(b: RawBlock, v: Vocab, warnings: string[]): AdversaryTemplate | null {
  const { fields, featureLines } = collectFields(b.lines, v)
  const stats = fields.stats
  const diff = stats.match(v.difficulty)
  const hp = stats.match(v.hp)
  const stress = stats.match(/Stress\s*:\s*(\d+)/)
  if (!diff || !hp) {
    warnings.push(`${b.name}: statistiche non riconosciute ("${stats.slice(0, 60)}")`)
    return null
  }
  let major: number | null = null
  let severe: number | null = null
  const th = stats.match(v.thresholds)
  if (th) {
    major = th[1] === v.none ? null : parseInt(th[1], 10)
    severe = th[2] && th[2] !== v.none ? parseInt(th[2], 10) : null
  }

  let atk = 0
  let attackName = ''
  let range = ''
  let damage = ''
  let damageType = 'phy'
  let atkDice: string | undefined
  const a = fields.atk.match(/^([+\-−–]?\s*(?:\d*d\d+|\d+))\s*\|\s*(.+?)\s*:\s*(.+?)\s*\|\s*(.+)$/)
  if (a) {
    // alcuni avversari hanno un modificatore a dadi (es. "+2d4")
    if (/d/.test(a[1])) atkDice = a[1].replace(/[+\s]/g, '')
    else atk = toNumber(a[1])
    attackName = a[2].trim()
    range = canonicalRange(a[3].trim())
    const dmg = a[4].trim().match(/^(.+?)\s+((?:phy|mag|fis)(?:\s*\/\s*(?:phy|mag|fis))?)\b/)
    damage = (dmg ? dmg[1] : a[4]).replace(/[−–]/g, '-').replace(/\s+/g, '')
    damageType = dmg ? canonicalDamageType(dmg[2].replace(/\s/g, '')) : 'phy'
  } else {
    warnings.push(`${b.name}: attacco non riconosciuto ("${fields.atk.slice(0, 60)}")`)
  }

  const features = parseFeatures(featureLines, v)
  const type = b.type as AdversaryType
  const tier = (b.explicitTier ?? (b.sectionTier || 1)) as Tier

  const result: AdversaryTemplate = {
    id: `imp-adv-${tier}-${slug(b.name)}`,
    name: b.name,
    tier,
    type,
    description: fields.description,
    motives: fields.motives,
    difficulty: parseInt(diff[1], 10),
    major,
    severe,
    hp: parseInt(hp[1], 10),
    stress: stress ? parseInt(stress[1], 10) : 0,
    atk,
    attackName,
    range,
    damage,
    damageType,
    experiences: parseExperiences(fields.experience),
    features,
    source: 'import',
  }
  if (atkDice) result.atkDice = atkDice

  if (type === 'Horde') {
    const size = b.typeRest.match(v.hordeSize)
    if (size) result.hordePerHp = parseInt(size[1], 10)
    const horde = features.find((f) => v.hordeName.test(f.name))
    const m = horde?.text.match(v.hordeDamage)
    if (m) result.hordeDamage = m[1].replace(/\s+/g, '').replace(/−/g, '-')
  }
  if (type === 'Minion') {
    const minion = features.find((f) => v.minionName.test(f.name))
    const m = minion?.text.match(v.minionEvery) ?? minion?.name.match(/\((\d+)\)/)
    if (m) result.minionThreshold = parseInt(m[1], 10)
  }
  return result
}

function parseEnvironment(b: RawBlock, v: Vocab, warnings: string[]): EnvironmentTemplate | null {
  const { fields, featureLines } = collectFields(b.lines, v)
  if (!fields.impulses) {
    warnings.push(`${b.name}: ambiente senza impulsi, ignorato`)
    return null
  }
  const diff = fields.stats.match(/(\d+)/)
  const tier = (b.explicitTier ?? (b.sectionTier || 1)) as Tier
  return {
    id: `imp-env-${tier}-${slug(b.name)}`,
    name: b.name,
    tier,
    type: b.type as EnvironmentType,
    description: fields.description,
    impulses: fields.impulses,
    difficulty: diff ? parseInt(diff[1], 10) : null,
    potentialAdversaries: fields.potential,
    features: parseFeatures(featureLines, v).map((f) => ({ ...f, ...splitPrompts(f.text) })),
    source: 'import',
  }
}

export function parseStatBlocks(pages: PageText[], lang: BookLang = 'en'): ParseResult {
  const v = STAT_VOCAB[lang]
  const warnings: string[] = []
  const adversaries = new Map<string, AdversaryTemplate>()
  const environments = new Map<string, EnvironmentTemplate>()

  for (const b of splitBlocks(pages, v, lang, warnings)) {
    const isEnvBlock = b.lines.some((l) => v.impulses.test(l))
    // Esempi esplicativi fuori sezione (es. un ambiente d'esempio tra gli avversari): scartati
    if (isEnvBlock !== (b.sectionKind === 'environment')) continue
    if (isEnvBlock) {
      const env = parseEnvironment(b, v, warnings)
      if (env && !environments.has(env.id)) environments.set(env.id, env)
    } else {
      const adv = parseAdversary(b, v, warnings)
      if (adv && !adversaries.has(adv.id)) adversaries.set(adv.id, adv)
    }
  }
  return { adversaries: [...adversaries.values()], environments: [...environments.values()], warnings }
}
