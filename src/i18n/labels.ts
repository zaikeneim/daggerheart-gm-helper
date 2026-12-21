/**
 * Nomi dei dati di gioco nella lingua dell'app. Le chiavi salvate non cambiano (portate e tipi in inglese, origini,
 * comunità e sottoclassi con il nome dell'edizione italiana): cambia solo il nome mostrato. In inglese si usano i nomi
 * del manuale inglese già presenti nelle tabelle; le spiegazioni passano dal dizionario.
 *
 * Il parsing dei PDF italiani continua a leggere le tabelle italiane di `constants.ts`, mai queste funzioni.
 */
import type { AdversaryType, Condition, DomainCardType, EnvironmentType, TraitKey } from '../types.ts'
import {
  ADVERSARY_TYPE_INFO,
  ANCESTRY_NAMES,
  CARD_TYPE_IT,
  CLASSES,
  COMMUNITY_NAMES,
  CONDITIONS,
  DIFFICULTY_LADDER,
  ENVIRONMENT_TYPE_NAME,
  OUTCOME_LABEL,
  OUTCOME_SHORT,
  RANGES,
  SUBCLASS_EN_TO_IT,
  TRAITS,
  type RollOutcome,
} from '../rules/constants.ts'
import { appLang, t } from './i18n.ts'

const english = () => appLang() === 'en'

const ADVERSARY_TYPE_EN: Record<AdversaryType, string> = {
  Bruiser: 'Bruiser', Horde: 'Horde', Leader: 'Leader', Minion: 'Minion', Ranged: 'Ranged',
  Skulk: 'Skulk', Social: 'Social', Solo: 'Solo', Standard: 'Standard', Support: 'Support',
}
const CONDITION_EN: Record<Condition, string> = { hidden: 'Hidden', restrained: 'Restrained', vulnerable: 'Vulnerable' }
const SUBCLASS_IT_TO_EN = Object.fromEntries(Object.entries(SUBCLASS_EN_TO_IT).map(([en, it]) => [it, en]))
const ANCESTRY_EN = Object.fromEntries(ANCESTRY_NAMES)
const COMMUNITY_EN = Object.fromEntries(COMMUNITY_NAMES)

export const rangeLabel = (range: string): string => (english() ? range : (RANGES.find((r) => r.en === range)?.name ?? range))
export const rangeHint = (range: string): string => t(RANGES.find((r) => r.en === range)?.hint ?? '')
export const rangeGrid = (range: string): string => t(RANGES.find((r) => r.en === range)?.grid ?? '')

export const adversaryTypeLabel = (type: AdversaryType): string => (english() ? ADVERSARY_TYPE_EN[type] ?? type : (ADVERSARY_TYPE_INFO[type]?.name ?? type))
export const adversaryTypeHint = (type: AdversaryType): string => t(ADVERSARY_TYPE_INFO[type]?.hint ?? '')

export const environmentTypeLabel = (type: EnvironmentType): string => (english() ? type : (ENVIRONMENT_TYPE_NAME[type] ?? type))

export const traitLabel = (key: TraitKey): string => {
  const trait = TRAITS.find((x) => x.key === key)
  return trait ? (english() ? trait.nameEn : trait.name) : key
}
export const traitVerbs = (key: TraitKey): string => t(TRAITS.find((x) => x.key === key)?.verbs ?? '')

export const conditionLabel = (key: Condition): string => (english() ? CONDITION_EN[key] : (CONDITIONS.find((c) => c.key === key)?.name ?? key))
export const conditionHint = (key: Condition): string => t(CONDITIONS.find((c) => c.key === key)?.hint ?? '')

export const cardTypeLabel = (type: DomainCardType): string => (english() ? type : CARD_TYPE_IT[type] ?? type)

export const outcomeLabel = (outcome: RollOutcome): string => t(OUTCOME_LABEL[outcome])
export const outcomeShort = (outcome: RollOutcome): string => t(OUTCOME_SHORT[outcome])
export const difficultyLabel = (label: string): string => t(label)

/** Classe del manuale (le classi della casa hanno un nome solo, quello scritto dal GM) */
export const classLabel = (id: string, fallback = id): string => {
  const info = (CLASSES as Record<string, (typeof CLASSES)[keyof typeof CLASSES] | undefined>)[id]
  return info ? (english() ? info.nameEn : info.name) : fallback
}
/** Sottoclasse salvata col nome italiano; quelle della casa restano come scritte */
export const subclassLabel = (name: string): string => (english() ? SUBCLASS_IT_TO_EN[name] ?? name : name)
export const ancestryLabel = (name: string): string => (english() ? ANCESTRY_EN[name] ?? name : name)
export const communityLabel = (name: string): string => (english() ? COMMUNITY_EN[name] ?? name : name)

/** Nome italiano con quello inglese fra parentesi (classi, trasformazioni); in inglese basta il secondo */
export const bilingualName = (name: string, nameEn: string): string => (english() ? nameEn : `${name} (${nameEn})`)

/** «PNG» per un solo personaggio: la sigla italiana è invariabile, quella inglese no («PNG» nel dizionario è «NPCs») */
export const npcAbbr = (): string => (english() ? 'NPC' : 'PNG')

/**
 * Privilegi della Speranza e privilegi di classe dei manuali: il nome italiano resta la chiave per cercare il testo nel
 * manuale importato, in inglese si mostra il nome del manuale inglese (Hope & Fear: traduzione da verificare).
 */
const FEATURE_EN: Record<string, string> = {
  Sceneggiata: 'Make a Scene', 'Chiamata A Raccolta': 'Rally',
  Evoluzione: 'Evolution', 'Forma Bestiale': 'Beastform', 'Tocco della Natura': 'Wildtouch',
  'Baluardo in Prima Linea': 'Frontline Tank', Inarrestabile: 'Unstoppable',
  'Tienili a Bada': 'Hold Them Off', 'Focus del Ranger': 'Ranger’s Focus',
  'Schivata del Fuorilegge': 'Rogue’s Dodge', Ammantato: 'Cloaked', 'Attacco Furtivo': 'Sneak Attack',
  'Proteggere la Vita': 'Life Support', 'Dado Preghiera': 'Prayer Dice',
  'Magia Volatile': 'Volatile Magic', 'Percezione Arcana': 'Arcane Sense', 'Illusione minore': 'Minor Illusion', 'Incanalare il Potere Grezzo': 'Channeling Raw Power',
  'Nessuna Tregua': 'No Mercy', 'Attacco di Opportunità': 'Attack of Opportunity', 'Addestrato al Combattimento': 'Combat Training',
  'Non Questa Volta': 'Not This Time', Prestidigitazione: 'Prestidigitation', 'Segni Misteriosi': 'Strange Patterns',
  'Determinazione Letale': 'Deadly Determination', 'Marchiare a Morte': 'Mark for Death', 'Entra & Esci': 'In & Out',
  'Pronto alla Lotta': 'Ready to Brawl', 'Io Sono la Mia Arma': 'I Am the Weapon', 'Combinazione di Colpi': 'Combo Strikes',
  'Dono del Patrono': 'Patron’s Boon', 'Patto del Patrono': 'Patron’s Pact', Favore: 'Favor',
  'Fascino della Strega': 'Witch’s Charm', Maledizione: 'Hex', Comunione: 'Commune',
}
export const featureLabel = (name: string): string => (english() ? FEATURE_EN[name] ?? name : name)

/** Testi delle tabelle che passano da `t()` per via indiretta: il test del dizionario li pretende tradotti */
export const I18N_DATA_KEYS: string[] = [
  ...RANGES.flatMap((r) => [r.hint, r.grid]),
  ...Object.values(ADVERSARY_TYPE_INFO).map((x) => x.hint),
  ...TRAITS.map((x) => x.verbs),
  ...CONDITIONS.map((c) => c.hint),
  ...Object.values(OUTCOME_LABEL),
  ...Object.values(OUTCOME_SHORT),
  ...DIFFICULTY_LADDER.map((d) => d.label),
]
