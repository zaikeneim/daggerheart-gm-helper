import type { AdversaryTemplate, AdversaryType, EnvironmentTemplate, EnvironmentType, Experience, Feature, FeatureKind, Tier } from '../../types.ts'
import { canonicalRange, IT_ADVERSARY_TYPES, IT_ENVIRONMENT_TYPES, IT_FEATURE_KINDS } from '../vocab.ts'

/**
 * Schede di avversari e ambienti scritte "a mano" nelle avventure: una riga con "|"
 * o righe separate, etichette in italiano, in inglese o miste. Più tollerante del
 * parser del manuale: ciò che manca viene segnalato per la revisione del GM.
 */

export interface LooseResult<T> {
  template: T
  confidence: 'high' | 'low'
  /** Campi non trovati, con i nomi usati nell'interfaccia */
  missing: string[]
}

const ADVERSARY_TYPES: Record<string, AdversaryType> = {
  bruiser: 'Bruiser',
  horde: 'Horde',
  leader: 'Leader',
  minion: 'Minion',
  ranged: 'Ranged',
  skulk: 'Skulk',
  social: 'Social',
  solo: 'Solo',
  standard: 'Standard',
  support: 'Support',
  ...IT_ADVERSARY_TYPES,
  base: 'Standard',
  sociale: 'Social',
  // traduzioni non ufficiali che si trovano nelle avventure scritte dai GM
  capo: 'Leader',
  picchiatore: 'Bruiser',
  gregario: 'Minion',
  furtivo: 'Skulk',
  distanza: 'Ranged',
}

const ENVIRONMENT_TYPES: Record<string, EnvironmentType> = {
  exploration: 'Exploration',
  social: 'Social',
  traversal: 'Traversal',
  event: 'Event',
  ...IT_ENVIRONMENT_TYPES,
  sociale: 'Social',
}

const RANGE = '(Melee|Very Close|Close|Very Far|Far|Mischia|Prossima|Molto Ravvicinata|Ravvicinata|Molto Lontana|Lontana|Remota)'
const DAMAGE = '(\\d*d\\d+(?:\\s*[+\\-−]\\s*\\d+)?|\\d+)'
const KIND = '(Passive|Passiva|Passivo|Action|Azione|Reaction|Reazione)'

/**
 * "Tier 3 Social / Support" → { tier: 3, words: ["social", "support"] }
 * "Rango: 1; ruolo: Capo (Leader)." → { tier: 1, words: ["capo", "leader"] }
 */
export function parseTierHeader(header: string): { tier: Tier | null; words: string[] } {
  const m = header.match(/\b(?:Tier|Livello|Rango)\s*:?\s*([1-4])\b\s*(.*)$/i)
  if (!m) return { tier: null, words: [] }
  // con le etichette ("ruolo: …", "tipo: …") il tipo è il valore dell'etichetta
  const labelled = m[2].match(/\b(?:ruolo|role|tipo|type)\s*:\s*([^;.\n]+)/i)
  const words = (labelled ? labelled[1] : m[2])
    .split(/[,/|·—–;()]|\s+-\s+/)
    .map((w) => w.trim().toLowerCase().replace(/\.$/, ''))
    .filter(Boolean)
  return { tier: parseInt(m[1], 10) as Tier, words }
}

export function adversaryTypeOf(words: string[]): AdversaryType | null {
  for (const w of words) {
    const first = w.split(/\s+/)[0]
    // anche al plurale ("Bruisers")
    const t = ADVERSARY_TYPES[w] ?? ADVERSARY_TYPES[first] ?? ADVERSARY_TYPES[first.replace(/s$/, '')]
    if (t) return t
  }
  return null
}

export function environmentTypeOf(words: string[]): EnvironmentType | null {
  for (const w of words) {
    const t = ENVIRONMENT_TYPES[w] ?? ENVIRONMENT_TYPES[w.split(/\s+/)[0]]
    if (t) return t
  }
  return null
}

/** Il testo sembra la scheda di un avversario (ha PF e Stress, in numeri o come caselle) */
export function looksLikeAdversary(text: string): boolean {
  return (
    (/\b(?:HP|PF)\s*:?\s*(?:\d|[Oo○◯□](?:\s|$))/.test(text) && /\bStress\s*:?\s*(?:\d|[Oo○◯□](?:\s|$))/i.test(text)) ||
    /\b(?:HP|PF)\s*\/\s*Stress\s*:\s*\d+\s*\/\s*\d+/i.test(text)
  )
}

/** Il testo sembra la scheda di un ambiente (ha impulsi o un tipo d'ambiente) */
export function looksLikeEnvironment(text: string): boolean {
  return /\b(?:Impulses|Impulsi|Impeti)\s*:/i.test(text)
}

function num(s: string): number {
  return parseInt(s.replace(/[−\s]/g, (c) => (c === '−' ? '-' : '')), 10)
}

/** Righe da ignorare: caselle di tracciamento ("HP: O O O", "Tracciamento: …") e copie numerate ("Nome #2") */
function dropTrackingLines(text: string): string {
  return text
    .split('\n')
    .filter((l) => !/^\s*(?:HP|PF|Stress)\s*:\s*(?:[Oo○◯□]\s*)+(?:(?:HP|PF|Stress)\s*:\s*(?:[Oo○◯□]\s*)+)?$/.test(l))
    .filter((l) => !/#\d+\s*$/.test(l))
    .filter((l) => !/^\s*(?:Tracciamento|Tracking)\s*:/i.test(l))
    .join('\n')
}

const COUNT_WORDS: Record<string, number> = {
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
}

export function countWord(w: string): number | null {
  if (/^\d{1,2}$/.test(w)) return parseInt(w, 10)
  return COUNT_WORDS[w.toLowerCase()] ?? null
}

/**
 * Quante creature usano la stessa scheda: "(riferimento comune per tre creature)",
 * "Reference" con copie numerate ("Nome #3", "n. 3"). null se non indicato.
 */
export function referenceCount(name: string, body: string): number | null {
  const declared = `${name}\n${body}`.match(/\b(?:per|for)\s+(\d{1,2}|due|tre|quattro|cinque|sei|sette|otto|two|three|four|five|six|seven|eight)\s+(?:creature|creatures|copie|copies)\b/i)
  if (declared) return countWord(declared[1])
  const copies = [...body.matchAll(/(?:#|\bn\.\s*)(\d{1,2})\b/g)].map((m) => parseInt(m[1], 10))
  return copies.length > 1 ? Math.max(...copies) : null
}

function damageTypeOf(s: string | undefined): string {
  const t = (s ?? '').toLowerCase()
  if (/^(mag|magic|magico|magici|magica|magiche)/.test(t)) return 'mag'
  if (/^(fis|phy)/.test(t)) return 'phy'
  if (/^(dir|direct|diretti|diretto)/.test(t)) return 'direct'
  return 'phy'
}

function featureKindOf(w: string): FeatureKind {
  const k = w.toLowerCase()
  if (k === 'passive' || k === 'action' || k === 'reaction') return (k.charAt(0).toUpperCase() + k.slice(1)) as FeatureKind
  return IT_FEATURE_KINDS[k === 'passivo' ? 'passiva' : k] ?? 'Passive'
}

function fearCostOf(text: string): number | undefined {
  const m = text.match(/\bspend[ie]?(?:te)?\s+(a|an|una|un|\d+)\s+(?:Fear|Paur[ae])/i)
  if (!m) return undefined
  return /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : 1
}

/**
 * Capacità nel testo: "Nome, Action: …", "Nome - Reaction: …", "Nome — Passiva: …", e nelle avventure
 * ufficiali "Nome – Passive. …". Iniziano a inizio riga o dopo la fine di una frase.
 */
export function parseFeatures(text: string): { features: Feature[]; start: number } {
  const re = new RegExp(`(?:^|\\n|(?<=[.!?»”)]\\s))([A-ZÀ-Ý][^\\n,:.|]{0,60}?(?:\\s*\\(\\d+(?:\\s*/\\s*(?:HP|PF))?\\))?)\\s*(?:,|\\s[-–—]|[-–—])\\s*${KIND}\\s*(?::|\\.(?=\\s))\\s*`, 'g')
  const hits: { name: string; kind: FeatureKind; at: number; body: number }[] = []
  for (const m of text.matchAll(re)) {
    const at = (m.index ?? 0) + (m[0].startsWith('\n') ? 1 : 0)
    hits.push({ name: m[1].trim(), kind: featureKindOf(m[2]), at, body: (m.index ?? 0) + m[0].length })
  }
  const features = hits.map((h, i) => {
    const body = text
      .slice(h.body, i + 1 < hits.length ? hits[i + 1].at : undefined)
      .replace(/\s*\n\s*/g, ' ')
      .trim()
    const fearCost = fearCostOf(body)
    const f: Feature = { name: h.name, kind: h.kind, text: body }
    return fearCost ? { ...f, fearCost } : f
  })
  return { features, start: hits.length ? hits[0].at : text.length }
}

function parseExperiences(s: string | undefined): Experience[] {
  if (!s) return []
  return s
    .split(',')
    .map((p) => p.trim())
    .map((p) => {
      const m = p.match(/^(.+?)\s*([+\-−]\s*\d+)$/)
      return m ? { name: m[1].trim(), bonus: num(m[2]) } : { name: p, bonus: 0 }
    })
    .filter((e) => e.name.length > 0)
}

/** Primo campo "Etichetta: valore" fino a fine frase o fine riga */
function field(text: string, labels: string): string | undefined {
  const m = text.match(new RegExp(`(?:^|\\n|\\.\\s)(?:${labels})\\s*:\\s*([^\\n]+?)(?=\\.\\s|\\n|$|\\s(?:Difficulty|Difficoltà)\\b)`, 'i'))
  if (!m) return undefined
  let value = m[1]
  // PDF: il valore va a capo a metà frase ("…spread the" / "party thin") o dopo una virgola
  let rest = text.slice((m.index ?? 0) + m[0].length)
  for (;;) {
    const cont = rest.match(/^\n([^\n]+)/)
    const v = value.trim()
    if (!cont || /[.!?]$/.test(v) || /^[^\n:]{1,30}:/.test(cont[1]) || !(/^[a-zà-ÿ]/.test(cont[1]) || /,$/.test(v))) break
    value = `${v} ${cont[1].trim()}`
    rest = rest.slice(cont[0].length)
  }
  return value.trim().replace(/\.$/, '')
}

export function parseLooseAdversary(input: { id: string; name: string; header: string; body: string }): LooseResult<AdversaryTemplate> {
  const text = dropTrackingLines(`${input.header}\n${input.body}`)
  const missing: string[] = []
  const { tier, words } = parseTierHeader(input.header)
  const tierInBody = tier === null ? parseTierHeader(text.split('\n').find((l) => /\b(?:Tier|Livello|Rango)\s*:?\s*[1-4]\b/i.test(l)) ?? '') : null
  const finalTier = tier ?? tierInBody?.tier ?? null
  const type = adversaryTypeOf(words.length ? words : (tierInBody?.words ?? []))
  if (finalTier === null) missing.push('Tier')
  if (!type) missing.push('Tipo')

  const diff = text.match(/\b(?:Difficulty|Difficoltà)\s*:?\s*(\d{1,2})\b/i)
  if (!diff) missing.push('Difficoltà')
  const th =
    text.match(/\b(?:Thresholds|Soglie)\s*:?\s*(\d+|—|–|-|none|nessuna)(?:\s*\/\s*(\d+|none|nessuna|—|–))?/i) ??
    text.match(/\b(?:Major|Maggiore)\s*:?\s*(\d+)\s*[|,;]?\s*(?:Severe|Grave)\s*:?\s*(\d+|nessuna|none|—|–)/i)
  const toThreshold = (s: string | undefined) => (s && /^\d+$/.test(s) ? parseInt(s, 10) : null)
  // senza un numero, PF e Stress si contano dalle caselle ("HP: O O O")
  const raw = `${input.header}\n${input.body}`
  const boxes = (label: RegExp): number | null => {
    const m = raw.match(label)
    return m ? m[1].replace(/\s+/g, '').length : null
  }
  const combinedVitality = text.match(/\b(?:HP|PF)\s*\/\s*Stress\s*:\s*(\d{1,2})\s*\/\s*(\d{1,2})/i)
  const hpMatch = text.match(/\b(?:HP|PF)\s*:?\s*(\d{1,2})\b/)
  const hp = combinedVitality ? parseInt(combinedVitality[1], 10) : hpMatch ? parseInt(hpMatch[1], 10) : boxes(/\b(?:HP|PF)\s*:\s*((?:[Oo○◯□]\s*)+)/)
  if (hp === null) missing.push('PF')
  const stressMatch = text.match(/\bStress\s*:?\s*(\d{1,2})\b/i)
  const stress = combinedVitality ? parseInt(combinedVitality[2], 10) : stressMatch ? parseInt(stressMatch[1], 10) : boxes(/\bStress\s*:\s*((?:[Oo○◯□]\s*)+)/i)
  if (stress === null) missing.push('Stress')
  const atk = text.match(/\b(?:ATK|ATT|Attacco|Attack Modifier|Modificatore d['’]attacco)\s*:?\s*([+\-−]\s*\d+)/i)
  if (!atk) missing.push('Attacco')

  // "Artiglio: Very Close | 2d8+3 phy", "Bite - Melee - 1d6+3 phy" oppure "Attacco: Morso, Mischia, 1d6+3 danni fisici"
  const attackSource = field(text, 'Attacco|Attack') ?? text
  const attack =
    attackSource.match(new RegExp(`([A-ZÀ-Ý][^|·,;\\n]{1,40}?)\\s*[|·,;\\-–—]\\s*${RANGE}\\s*[|·,;\\-–—]\\s*${DAMAGE}\\s*(?:danni\\s+)?([A-Za-zà]+)?`, 'i')) ??
    text.match(new RegExp(`([A-ZÀ-Ý][^:|\\n]{1,40}?)\\s*(?::|\\s[-–—])\\s*${RANGE}\\s*[|\\-–—]\\s*${DAMAGE}\\s*(?:danni\\s+)?([A-Za-zà]+)?`, 'i'))
  if (!attack) missing.push('Arma')

  const { features, start } = parseFeatures(text)
  const minion = text.match(/\b(?:Minion|Seguace)\s*\((\d+)\)/i)
  const horde = text.match(/\b(?:Horde|Orda)\s*\((\d+)\s*\/\s*(?:HP|PF)\)/i)
  if (!th && type !== 'Minion') missing.push('Soglie')

  const motives = field(text.slice(0, start), 'Motives\\s*&\\s*Tactics|Motives|Motivazioni\\s*e\\s*Tattiche|Motivazioni|Motivi') ?? ''
  const experiences = parseExperiences(field(text.slice(0, start), 'Experiences?|Esperienz[ae]'))

  const template: AdversaryTemplate = {
    id: input.id,
    name: input.name,
    tier: finalTier ?? 1,
    type: type ?? 'Standard',
    description: '',
    motives,
    difficulty: diff ? parseInt(diff[1], 10) : 10,
    major: th ? toThreshold(th[1]) : null,
    severe: th ? toThreshold(th[2]) : null,
    hp: hp ?? 1,
    stress: stress ?? 1,
    atk: atk ? num(atk[1]) : 0,
    attackName: attack ? attack[1].replace(/^.*[|.]\s*/, '').trim() : '',
    range: attack ? looseRange(attack[2]) : 'Melee',
    damage: attack ? attack[3].replace(/\s+/g, '').replace(/−/g, '-') : '',
    damageType: damageTypeOf(attack?.[4]),
    experiences,
    features,
    source: 'custom',
  }
  if (minion) template.minionThreshold = parseInt(minion[1], 10)
  if (horde) template.hordePerHp = parseInt(horde[1], 10)
  return { template, confidence: missing.length ? 'low' : 'high', missing }
}

export function parseLooseEnvironment(input: { id: string; name: string; header: string; body: string }): LooseResult<EnvironmentTemplate> {
  const text = `${input.header}\n${input.body}`
  const missing: string[] = []
  const { tier, words } = parseTierHeader(input.header)
  const type = environmentTypeOf(words)
  if (tier === null) missing.push('Tier')
  if (!type) missing.push('Tipo')
  const diff = text.match(/\b(?:Difficulty|Difficoltà)\s*:?\s*(\d{1,2})\b/i)
  const { features, start } = parseFeatures(text)
  if (features.length === 0) missing.push('Caratteristiche')
  const impulses = field(text.slice(0, start), 'Impulses|Impulsi|Impeti') ?? ''
  if (!impulses) missing.push('Impeti')
  // "Adversaries:" nelle avventure ufficiali
  const potential = field(text, 'Potential Adversaries|Potenziali avversari|Adversaries|Avversari') ?? ''
  const template: EnvironmentTemplate = {
    id: input.id,
    name: input.name,
    tier: tier ?? 1,
    type: type ?? 'Event',
    description: '',
    impulses,
    difficulty: diff ? parseInt(diff[1], 10) : null,
    potentialAdversaries: potential,
    features,
    source: 'custom',
  }
  return { template, confidence: missing.length ? 'low' : 'high', missing }
}

// Portate scritte con traduzioni non ufficiali nelle avventure dei GM ("Molto Ravvicinata" per Prossima)
const LOOSE_RANGES: Record<string, string> = { 'molto ravvicinata': 'Very Close', 'molto lontana': 'Very Far' }

/** Portata canonica, accettando anche le traduzioni non ufficiali */
export function looseRange(s: string): string {
  return LOOSE_RANGES[s.trim().toLowerCase()] ?? canonicalRange(s.trim())
}
