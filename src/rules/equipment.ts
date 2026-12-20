import type { DomainCard, Gold, LootEntry, LootKind, PC, TraitKey, Weapon } from '../types.ts'
import { withProficiency } from './dice.ts'
import { expansionModifiers } from './hopeFear.ts'
import { classInfo } from './classes.ts'
import { coreThresholdBonus, corePhysicalDamageBonus } from './coreBonuses.ts'
import { addDamageBonus } from './beastform.ts'
import { conditionsOf, effectsOf } from './effects.ts'
import { classStage, isUnstoppable } from './classState.ts'
import { subclassOf } from './classAccess.ts'
import { armorProperty, reinforcedActive } from './armorProperties.ts'
import { coreCardThresholds, domainMasteries } from './coreDomainCards.ts'
import { coreCardPassives } from './coreCardRules.ts'
import { tierOfLevel } from './constants.ts'
import { t, tn } from '../i18n/i18n.ts'

export { MAX_LOADOUT } from './loadoutCapacity.ts'
export const MAX_INVENTORY_WEAPONS = 2
export const MAX_ARMOR_SCORE = 12
export const MAX_CONSUMABLE_STACK = 5

const TRAIT_BY_NAME: Record<string, TraitKey> = {
  agility: 'agility',
  strength: 'strength',
  finesse: 'finesse',
  instinct: 'instinct',
  presence: 'presence',
  knowledge: 'knowledge',
}

export interface Modifiers {
  evasion: number
  armorScore: number
  major: number
  severe: number
  traits: Record<TraitKey, number>
  /** Bonus ai tiri d'attacco con l'arma che ha la caratteristica */
  attack: number
  spellcast: number
}

export function emptyModifiers(): Modifiers {
  return {
    evasion: 0,
    armorScore: 0,
    major: 0,
    severe: 0,
    traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 },
    attack: 0,
    spellcast: 0,
  }
}

function num(s: string): number {
  return parseInt(s.replace(/[−–]/g, '-').replace(/\s/g, ''), 10)
}

/**
 * Estrae i modificatori numerici dal testo di una caratteristica di arma/armatura
 * ("Heavy: −1 to Evasion", "Barrier: +2 to Armor Score; −1 to Evasion", …).
 */
export function parseFeatureModifiers(text: string): Modifiers {
  const m = emptyModifiers()
  const re =
    /([+\-−–]\s?\d+)\s+to\s+(all character traits and Evasion|all character traits|Evasion|Armor Score|Agility|Strength|Finesse|Instinct|Presence|Knowledge|attack rolls|Spellcast Rolls|Severe damage threshold|Major damage threshold|damage thresholds)/gi
  for (const match of text.matchAll(re)) {
    const value = num(match[1])
    const target = match[2].toLowerCase()
    if (target.startsWith('all character traits')) {
      for (const k of Object.keys(m.traits) as TraitKey[]) m.traits[k] += value
      if (target.endsWith('evasion')) m.evasion += value
    } else if (target === 'evasion') m.evasion += value
    else if (target === 'armor score') m.armorScore += value
    else if (target === 'attack rolls') m.attack += value
    else if (target === 'spellcast rolls') m.spellcast += value
    else if (target === 'severe damage threshold') m.severe += value
    else if (target === 'major damage threshold') m.major += value
    else if (target === 'damage thresholds') {
      m.major += value
      m.severe += value
    } else if (TRAIT_BY_NAME[target]) m.traits[TRAIT_BY_NAME[target]] += value
  }
  // manuale italiano ed equipaggiamento personalizzato: "−1 all’Evasione", "+1 al Punteggio di Armatura",
  // "+1 ai tiri attacco", "+3 alla soglia di danno Grave", "−1 a tutti i tratti del personaggio e all’Evasione"
  const it =
    /([+\-−–]\s?\d+)\s+(?:a|al|alla|all['’]|allo|ai|alle|agli)\s*(tutti i tratti del personaggio e all['’]Evasione|tutti i tratti del personaggio|Evasione|Punteggio (?:di )?Armatura|Armatura|Agilità|Forza|Astuzia|Finezza|Istinto|Presenza|Conoscenza|tiri d['’]attacco|tir[oi] (?:d['’])?attacco|Tiri Incantesimo|soglia di danno Grave|soglia di danno Maggiore|soglie di danno)/gi
  for (const match of text.matchAll(it)) {
    const value = num(match[1])
    const target = match[2].toLowerCase()
    if (target.startsWith('tutti i tratti')) {
      for (const k of Object.keys(m.traits) as TraitKey[]) m.traits[k] += value
      if (target.endsWith('evasione')) m.evasion += value
    } else if (target === 'evasione') m.evasion += value
    else if (target.includes('armatura')) m.armorScore += value
    else if (target.startsWith('tiri incantesimo')) m.spellcast += value
    else if (target.startsWith('tir')) m.attack += value
    else if (target.endsWith('grave')) m.severe += value
    else if (target.endsWith('maggiore')) m.major += value
    else if (target.startsWith('soglie')) {
      m.major += value
      m.severe += value
    } else m.traits[TRAIT_BY_IT_NAME[target]] += value
  }
  return m
}

const TRAIT_BY_IT_NAME: Record<string, TraitKey> = {
  agilità: 'agility',
  forza: 'strength',
  astuzia: 'finesse',
  finezza: 'finesse',
  istinto: 'instinct',
  presenza: 'presence',
  conoscenza: 'knowledge',
}

/** Reliquie e simili: "You gain a +1 bonus to your Agility.", "Ottenete bonus +1 all’Agilità." (solo oggetti permanenti) */
export function parseItemModifiers(text: string): Modifiers {
  const m = emptyModifiers()
  for (const match of text.matchAll(/([+\-−]\d+) bonus to your (Agility|Strength|Finesse|Instinct|Presence|Knowledge|Evasion)\b(?! Roll)/gi)) {
    const target = match[2].toLowerCase()
    if (target === 'evasion') m.evasion += num(match[1])
    else m.traits[TRAIT_BY_NAME[target]] += num(match[1])
  }
  // gli effetti temporanei ("fino al prossimo riposo") restano esclusi
  for (const match of text.matchAll(/bonus ([+\-−]\d+) (?:a|al|alla|all['’])\s*(Agilità|Forza|Astuzia|Istinto|Presenza|Conoscenza|Evasione)(?=[\s.,;]|$)(?!\s+fino)/gi)) {
    const target = match[2].toLowerCase()
    if (target === 'evasione') m.evasion += num(match[1])
    else m.traits[TRAIT_BY_IT_NAME[target]] += num(match[1])
  }
  return m
}

function add(a: Modifiers, b: Modifiers): Modifiers {
  const traits = { ...a.traits }
  for (const k of Object.keys(traits) as TraitKey[]) traits[k] += b.traits[k]
  return {
    evasion: a.evasion + b.evasion,
    armorScore: a.armorScore + b.armorScore,
    major: a.major + b.major,
    severe: a.severe + b.severe,
    traits,
    attack: 0,
    spellcast: a.spellcast + b.spellcast,
  }
}

export function isZero(m: Modifiers): boolean {
  return (
    !m.evasion && !m.armorScore && !m.major && !m.severe && !m.attack && !m.spellcast && Object.values(m.traits).every((v) => v === 0)
  )
}

export interface ModifierSource {
  source: string
  modifiers: Modifiers
}

export interface PcStats {
  proficiency: number
  attackBonus: number
  damageBonus: number
  evasion: number
  armorScore: number
  major: number
  severe: number
  traits: Record<TraitKey, number>
  spellcastBonus: number
  sources: ModifierSource[]
}

/**
 * Statistiche effettive del PG: base di classe/armatura + livello + modificatori
 * dell'equipaggiamento attivo (arma primaria, secondaria, armatura, oggetti).
 * Le armi nello zaino non danno benefici.
 */
export function pcStats(pc: PC): PcStats {
  const channel = subclassOf(pc, 'druid') === 'Custode degli Elementi' ? pc.classState?.channel : null
  const elementalMastery = subclassOf(pc, 'druid') === 'Custode degli Elementi' && classStage(pc, 'druid') === 'mastery'
  const proficiency = Math.max(1, pc.proficiency + effectsOf(pc).reduce((n, e) => n + (e.modifiers?.proficiency ?? 0), 0) + (elementalMastery && channel?.element === 'fire' ? 1 : 0))
  const sources: ModifierSource[] = []
  const push = (source: string, modifiers: Modifiers) => {
    if (!isZero(modifiers)) sources.push({ source, modifiers })
  }
  const thresholdBonus = coreThresholdBonus(pc)
  const cardThresholds = coreCardThresholds(pc)
  if (cardThresholds.boost) push(t('Armatura Rinforzata · carta dominio'), { ...emptyModifiers(), major: cardThresholds.boost, severe: cardThresholds.boost })
  if (cardThresholds.vitality) push(t('Vitalità · beneficio permanente'), { ...emptyModifiers(), major: cardThresholds.vitality, severe: cardThresholds.vitality })
  const masteries = domainMasteries(pc)
  for (const m of masteries) {
    const base = emptyModifiers()
    push(t('{name} · Padronanza del dominio', { name: m.name }), { ...base, severe: m.bonus.severe ?? 0, armorScore: m.bonus.armorScore ?? 0, spellcast: m.bonus.spellcast ?? 0, traits: { ...base.traits, agility: m.bonus.agility ?? 0 } })
  }
  if (thresholdBonus) push(t('Guardiano Valoroso'), { ...emptyModifiers(), major: thresholdBonus, severe: thresholdBonus })
  if (pc.coreRules === 'automatic') {
    if (subclassOf(pc, 'wizard') === 'Scuola della Guerra' && classStage(pc, 'wizard') !== 'foundation' && pc.hope >= 2) push(t('Evoca Scudo'), { ...emptyModifiers(), evasion: proficiency })
    if (subclassOf(pc, 'rogue') === 'Ombra Notturna' && classStage(pc, 'rogue') === 'mastery') push(t('Ombra Sfuggente'), { ...emptyModifiers(), evasion: 1 })
    if (subclassOf(pc, 'seraph') === 'Sentinella Alata' && classStage(pc, 'seraph') === 'mastery') push(t('Sentinella Alata'), { ...emptyModifiers(), severe: 4 })
  }
  if (pc.armor) push(pc.armor.name, parseFeatureModifiers(pc.armor.feature))
  if (channel?.element === 'earth') push(t('Incarnazione di Terra'), { ...emptyModifiers(), major: proficiency, severe: proficiency })
  if (elementalMastery && channel?.element === 'air') push(t('Dominio di Aria'), { ...emptyModifiers(), evasion: 1 })
  if (pc.primaryWeapon) push(pc.primaryWeapon.name, parseFeatureModifiers(pc.primaryWeapon.feature))
  if (pc.secondaryWeapon) push(pc.secondaryWeapon.name, parseFeatureModifiers(pc.secondaryWeapon.feature))
  for (const item of pc.items) if (item.kind === 'item') push(item.name, parseItemModifiers(item.text))
  // Hope & Fear: classi, discendenze e posizioni con bonus numerici
  const expansion = expansionModifiers(pc)
  for (const x of expansion) {
    push(x.source, { ...emptyModifiers(), evasion: x.evasion ?? 0, armorScore: x.armorScore ?? 0, major: x.major ?? 0, severe: x.severe ?? 0 })
  }
  // Druido: la Forma Bestiale in corso (tratti, Evasione, soglie scritte nei privilegi)
  if (pc.beastform) {
    const base = emptyModifiers()
    push(t('Forma Bestiale: {name}', { name: pc.beastform.name }), {
      ...base,
      evasion: pc.beastform.evasion,
      major: pc.beastform.thresholds,
      severe: pc.beastform.thresholds,
      traits: { ...base.traits, ...pc.beastform.traitBonuses },
    })
  }

  const total = sources.reduce((acc, s) => add(acc, s.modifiers), emptyModifiers())
  // Padronanza della Lama: +2 ai tiri attacco
  let attackBonus = masteries.reduce((n, m) => n + (m.bonus.attack ?? 0), 0)
  let damageBonus = expansion.reduce((n, x) => n + (x.damage ?? 0), 0)
  if (pc.coreRules === 'automatic' && subclassOf(pc, 'rogue') === 'Ombra Notturna' && classStage(pc, 'rogue') !== 'foundation' && conditionsOf(pc).includes('vulnerable')) {
    damageBonus += pc.level
    sources.push({ source: `Adrenalina: +${pc.level} danni mentre Vulnerabile`, modifiers: emptyModifiers() })
  }
  for (const effect of effectsOf(pc)) {
    const m = effect.modifiers
    if (!m) continue
    const modifiers = { ...emptyModifiers(), ...m, traits: { ...emptyModifiers().traits, ...m.traits } }
    sources.push({ source: `${effect.name} (${effect.source})`, modifiers })
    Object.assign(total, add(total, modifiers))
    attackBonus += m.attack ?? 0
    damageBonus += m.damage ?? 0
  }
  if (isUnstoppable(pc)) {
    damageBonus += pc.classState!.unstoppable!.value
    sources.push({ source: `Inarrestabile: +${pc.classState!.unstoppable!.value} danni`, modifiers: emptyModifiers() })
  }
  const traits = { ...pc.traits }
  for (const k of Object.keys(traits) as TraitKey[]) traits[k] += total.traits[k]

  const passives = coreCardPassives(pc, traits, proficiency)
  for (const source of passives.sources) sources.push({ source: `${source.name} · carta dominio`, modifiers: { ...emptyModifiers(), evasion: source.evasion ?? 0, armorScore: source.armorBonus ?? 0, severe: source.severeBonus ?? 0 } })
  const property = armorProperty(pc.armor)
  const armorAutomatic = pc.coreRules === 'automatic' && !pc.resources?.some((r) => r.id === `core:armor-manual:${pc.armor?.id}` && r.current > 0)
  const armorThresholds = armorAutomatic ? property === 'enchanted' && pc.spellcastTrait ? traits[pc.spellcastTrait] : property === 'attuned' ? tierOfLevel(pc.level) : 0 : 0
  const armorBonus = armorAutomatic && property === 'magnificent' ? traits.presence : 0
  if (armorThresholds || armorBonus) sources.push({ source: `${pc.armor!.name} · bonus variabile`, modifiers: { ...emptyModifiers(), armorScore: armorBonus, major: armorThresholds, severe: armorThresholds } })
  const armorBase = pc.armor?.baseScore ?? passives.bareArmorBase ?? 0
  const armorScore = Math.max(0, Math.min(MAX_ARMOR_SCORE, armorBase + total.armorScore + passives.armorBonus + armorBonus))
  // Rinforzato dipende dalle caselle segnate: vale finché non se ne ripara almeno una
  const reinforced = reinforcedActive(pc, armorScore) ? 2 : 0
  if (reinforced) sources.push({ source: `Rinforzato (${pc.armor!.name}): +2 alle soglie finché non ripari una Casella Armatura`, modifiers: { ...emptyModifiers(), major: 2, severe: 2 } })
  return {
    proficiency,
    attackBonus,
    damageBonus,
    evasion: classInfo(pc.classId).evasion + pc.evasionBonus + total.evasion + passives.evasion,
    armorScore,
    // senza armatura: soglie pari a livello e doppio del livello
    major: (pc.armor ? pc.armor.baseMajor + pc.level : passives.baseMajor !== undefined ? passives.baseMajor + pc.level : pc.level) + total.major + reinforced + armorThresholds,
    severe: (pc.armor ? pc.armor.baseSevere + pc.level : passives.baseSevere !== undefined ? passives.baseSevere + pc.level : pc.level * 2) + total.severe + reinforced + armorThresholds + passives.severeBonus,
    traits,
    spellcastBonus: total.spellcast,
    sources,
  }
}

export interface WeaponAttack {
  trait: TraitKey | null
  modifier: number
  damage: string
  warnings: string[]
}

/** Tratto, modificatore e dadi di danno (con la Competenza) per attaccare con un'arma. */
export function weaponAttack(pc: PC, weapon: Weapon, stats: PcStats = pcStats(pc)): WeaponAttack {
  const warnings: string[] = []
  const bound = weapon.boundDamage === true && weapon.category === 'primary' && weapon.burden === 2
  if (weapon.boundDamage === true && !bound) warnings.push(t('Vincolato richiede un Ikonis primario a due mani'))
  let trait: TraitKey | null = TRAIT_BY_NAME[weapon.trait.toLowerCase()] ?? null
  if (weapon.trait.toLowerCase() === 'spellcast') {
    trait = pc.spellcastTrait || null
    if (!trait) warnings.push(t('Serve un tratto da incantatore'))
  }
  if (weapon.damageType.includes('mag') && !weapon.damageType.includes('phy') && !pc.spellcastTrait) {
    warnings.push(t('Le armi magiche richiedono un tratto da incantatore'))
  }
  const attackBonus = parseFeatureModifiers(weapon.feature).attack
  return {
    trait,
    modifier: (trait ? stats.traits[trait] : 0) + attackBonus + stats.attackBonus,
    damage: addDamageBonus(withProficiency(weapon.damage, stats.proficiency), stats.damageBonus + (/^(phy|fis)/i.test(weapon.damageType) ? corePhysicalDamageBonus(pc) : 0) + (bound ? pc.level : 0)),
    warnings,
  }
}

/** Mani occupate dalle armi attive */
export function handsUsed(pc: Pick<PC, 'primaryWeapon' | 'secondaryWeapon'>): number {
  return (pc.primaryWeapon?.burden ?? 0) + (pc.secondaryWeapon?.burden ?? 0)
}

// --- Oro ---------------------------------------------------------------------

export function goldToHandfuls(g: Gold): number {
  return g.chests * 100 + g.bags * 10 + g.handfuls
}

export function handfulsToGold(total: number): Gold {
  const t = Math.max(0, Math.floor(total))
  return { chests: Math.floor(t / 100), bags: Math.floor((t % 100) / 10), handfuls: t % 10 }
}

export function addGold(g: Gold, handfuls: number): Gold {
  const next = handfulsToGold(goldToHandfuls(g) + handfuls)
  return g.coins === undefined ? next : { ...next, coins: g.coins }
}

/** Monete d'oro (regola opzionale): 10 monete fanno una manciata, con resto */
export function addCoins(g: Gold, coins: number): Gold {
  const total = Math.max(0, goldToHandfuls(g) * 10 + (g.coins ?? 0) + coins)
  return { ...handfulsToGold(Math.floor(total / 10)), coins: total % 10 }
}

export function goldLabel(g: Gold): string {
  const parts = []
  if (g.chests) parts.push(tn(g.chests, '{n} forziere', '{n} forzieri'))
  if (g.bags) parts.push(tn(g.bags, '{n} sacco', '{n} sacchi'))
  if (g.handfuls || parts.length === 0) parts.push(tn(g.handfuls, '{n} manciata', '{n} manciate'))
  if (g.coins) parts.push(tn(g.coins, '{n} moneta', '{n} monete'))
  return parts.join(', ')
}

// --- Consumabili ---------------------------------------------------------------

export interface ConsumableEffect {
  track: 'hp' | 'stress' | 'hope'
  /** positivo = segna/guadagna, negativo = libera */
  sign: 1 | -1
  /** Espressione di dadi, numero fisso o "all" */
  amount: string
}

/** Effetti automatizzabili: "Clear 1d4 HP.", "gain 2 Hope", "Mark a Stress and clear a HP", "clear all HP and Stress" */
export function parseConsumableEffects(text: string): ConsumableEffect[] {
  // Questo scanner esegue solo recuperi immediati e congiunti. Scelte, condizioni,
  // tabelle e momenti successivi richiedono una risoluzione esplicita al tavolo:
  // estrarne una parte applicherebbe premi che non sono ancora stati determinati.
  const unresolved = /(?<!\p{L})(?:if|when|whenever|while|until|after|before|during|unless|provided|either|otherwise|choose|or|roll|rest|se|quando|qualora|mentre|finché|finche|fino|dopo|prima|durante|oppure|altrimenti|scegliete|scegliere|lanciate|tirate|riposo|o)(?!\p{L})|\b(?:al|alla|all['’])\s*(?:risveglio|mattino|alba|tramonto|termine|fine|inizio|prossim[oaie])\b|\b(?:on\s+(?:(?:a|an|the)\s+)?(?:\d|success|failure)|at\s+(?:the\s+)?(?:end|start|beginning|dawn|sunrise)|con\s+(?:un\s+)?risultato|in\s+caso)\b/iu
  if (unresolved.test(text)) return []
  const effects: ConsumableEffect[] = []
  const amount = (s: string) => (/^(a|an)$/i.test(s) ? '1' : s.replace(/\s/g, '').toLowerCase())
  for (const m of text.matchAll(/\bmark (a|\d+) Stress\b/gi)) effects.push({ track: 'stress', sign: 1, amount: amount(m[1]) })
  for (const m of text.matchAll(/\bclear (\d*d\d+(?:\s*\+\s*\d+)?|all|a|an|\d+) (HP|Hit Points?|Stress)(?: and (HP|Stress))?/gi)) {
    const track = (t: string) => (/stress/i.test(t) ? 'stress' : 'hp') as 'hp' | 'stress'
    effects.push({ track: track(m[2]), sign: -1, amount: amount(m[1]) })
    if (m[3]) effects.push({ track: track(m[3]), sign: -1, amount: amount(m[1]) })
  }
  for (const m of text.matchAll(/\bgain (a|\d+) Hope\b/gi)) effects.push({ track: 'hope', sign: 1, amount: amount(m[1]) })
  // manuale italiano e consumabili personalizzati: "Recuperate 1d4 PF", "Rimuovete tutto lo Stress",
  // "Marcate uno Stress", "ottenere immediatamente 2 Speranze", "Libera 1d4 PF", "guadagna 2 Speranza"
  const itAmount = (s: string) => (/^(un|uno|una)$/i.test(s) ? '1' : /^tutt/i.test(s) ? 'all' : s.replace(/\s/g, '').toLowerCase())
  const itClear = /(?<![\p{L}])(?:recuperate|recuperare|rimuovete|rimuovere|libera|liberate) (\d*d\d+(?:\s*\+\s*\d+)?|\d+|un|uno|una|tutti i|tutto lo) (PF|Punti Ferita|Punto Ferita|Stress)/giu
  for (const m of text.matchAll(itClear)) {
    effects.push({ track: /stress/i.test(m[2]) ? 'stress' : 'hp', sign: -1, amount: itAmount(m[1]) })
  }
  for (const m of text.matchAll(/(?<![\p{L}])marcate (uno|un|\d+) Stress/giu)) effects.push({ track: 'stress', sign: 1, amount: itAmount(m[1]) })
  for (const m of text.matchAll(/(?<![\p{L}])(?:ottenete|ottenere|guadagnate|guadagna) (?:immediatamente )?(\d*d\d+|\d+|una) Speranz[ae]/giu)) {
    effects.push({ track: 'hope', sign: 1, amount: itAmount(m[1]) })
  }
  return effects
}

// --- Bottino -------------------------------------------------------------------

export const LOOT_RARITIES = [
  { key: 'common', label: t('Comune'), dice: [1, 2] },
  { key: 'uncommon', label: t('Non comune'), dice: [2, 3] },
  { key: 'rare', label: t('Raro'), dice: [3, 4] },
  { key: 'legendary', label: t('Leggendario'), dice: [4, 5] },
] as const

export function rollLoot(entries: LootEntry[], kind: LootKind, diceCount: number, rng: () => number = Math.random): { rolls: number[]; total: number; entry?: LootEntry } {
  const rolls = Array.from({ length: diceCount }, () => Math.floor(rng() * 12) + 1)
  const total = rolls.reduce((a, b) => a + b, 0)
  return { rolls, total, entry: entries.find((e) => e.kind === kind && e.roll === total) }
}

// --- Carte dominio -------------------------------------------------------------

export type CardUsage = 'session' | 'longRest' | 'rest' | null

/** Limite d'uso scritto sulla carta, per sapere quando torna disponibile */
export function cardUsage(text: string): CardUsage {
  if (/per session|volta per sessione/i.test(text)) return 'session'
  if (/per long rest|per (ogni )?riposo lungo/i.test(text)) return 'longRest'
  if (/per (short )?rest|per (ogni )?riposo/i.test(text)) return 'rest'
  return null
}

/** La carta torna disponibile con questo riposo? */
export function refreshesOn(text: string, rest: 'short' | 'long' | 'session'): boolean {
  const usage = cardUsage(text)
  if (rest === 'session') return usage === 'session'
  if (usage === 'session') return false
  if (usage === 'longRest') return rest === 'long'
  return true
}

export interface CardOption {
  card: DomainCard
  /** Carta presa da altri PG (domini condivisi) */
  takenBy: string[]
  owned: boolean
}

/** Carte selezionabili: domini della classe fino al livello del PG, dominio da multiclasse fino a metà livello. */
export function availableCards(pc: PC, library: DomainCard[], party: PC[]): CardOption[] {
  const [d1, d2] = classInfo(pc.classId).domains
  const multiLevel = Math.ceil(pc.level / 2)
  return library
    .filter(
      (c) =>
        ((c.domain === d1 || c.domain === d2) && c.level <= pc.level) ||
        (pc.multiclassDomain && c.domain === pc.multiclassDomain && c.level <= multiLevel),
    )
    .map((card) => ({
      card,
      owned: pc.domainCards.some((d) => d.card.id === card.id),
      takenBy: party.filter((p) => p.id !== pc.id && p.domainCards.some((d) => d.card.id === card.id)).map((p) => p.name),
    }))
    .sort((a, b) => a.card.level - b.card.level || a.card.domain.localeCompare(b.card.domain) || a.card.name.localeCompare(b.card.name))
}
