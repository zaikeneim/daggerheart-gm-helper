import type { DomainCard, DomainCardType, PC, PcDomainCard, PcEffect, TraitKey } from '../types.ts'
import { tierOfLevel } from './constants.ts'
import { t } from '../i18n/i18n.ts'

type CoreCardIdentity = { domain: string; level: number; type: DomainCardType; names: readonly string[] }

/** Identità delle carte verificate nel Manuale Base 1.2; il testo importato non viene eseguito. */
export const CORE_CARDS = {
  infamous: { domain: 'Grace', level: 10, type: 'Ability', names: ['Famigerato', 'Notorious'] },
  professionSecrets: { domain: 'Grace', level: 9, type: 'Ability', names: ['Segreti del Mestiere', 'Master of the Craft'] },
  untouchable: { domain: 'Bone', level: 1, type: 'Ability', names: ['Intoccabile', 'Untouchable'] },
  bareBones: { domain: 'Valor', level: 1, type: 'Ability', names: ['A Petto Nudo', 'Bare Bones'] },
  armorer: { domain: 'Valor', level: 5, type: 'Ability', names: ['Armaiolo', 'Armorer'] },
  standTall: { domain: 'Valor', level: 6, type: 'Ability', names: ['In Piedi!', 'Rise Up'] },
  counterspell: { domain: 'Arcana', level: 3, type: 'Spell', names: ['Contromagia', 'Counterspell'] },
  iSeeItComing: { domain: 'Bone', level: 1, type: 'Ability', names: ['In Arrivo', 'I See It Coming'] },
  rapidRiposte: { domain: 'Bone', level: 6, type: 'Ability', names: ['Botta e Risposta', 'Rapid Riposte'] },
  arcanaTouched: { domain: 'Arcana', level: 7, type: 'Ability', names: ["Padronanza dell'Arcano", 'Arcana-Touched'] },
  bladeTouched: { domain: 'Blade', level: 7, type: 'Ability', names: ['Padronanza della Lama', 'Blade-Touched'] },
  boneTouched: { domain: 'Bone', level: 7, type: 'Ability', names: ['Padronanza delle Ossa', 'Bone-Touched'] },
  codexTouched: { domain: 'Codex', level: 7, type: 'Ability', names: ['Padronanza del Codice', 'Codex-Touched'] },
  graceTouched: { domain: 'Grace', level: 7, type: 'Ability', names: ['Padronanza della Grazia', 'Grace-Touched'] },
  midnightTouched: { domain: 'Midnight', level: 7, type: 'Ability', names: ['Padronanza della Mezzanotte', 'Midnight-Touched'] },
  sageTouched: { domain: 'Sage', level: 7, type: 'Ability', names: ['Padronanza della Saggezza', 'Sage-Touched'] },
  splendorTouched: { domain: 'Splendor', level: 7, type: 'Ability', names: ['Padronanza dello Splendore', 'Splendor-Touched'] },
  valorTouched: { domain: 'Valor', level: 7, type: 'Ability', names: ['Padronanza del Valore', 'Valor-Touched'] },
  healingHands: { domain: 'Splendor', level: 2, type: 'Spell', names: ['Mani Guaritrici', 'Healing Hands'] },
  recovery: { domain: 'Bone', level: 6, type: 'Ability', names: ['Recupero', 'Recovery'] },
  soothingSpeech: { domain: 'Grace', level: 4, type: 'Ability', names: ['Parole di Conforto', 'Soothing Speech'] },
  forager: { domain: 'Sage', level: 6, type: 'Ability', names: ['Foraggiare', 'Forager'] },
  safeHaven: { domain: 'Codex', level: 8, type: 'Spell', names: ['Rifugio Sicuro', 'Safe Haven'] },
  sigilOfRetribution: { domain: 'Codex', level: 6, type: 'Spell', names: ['Sigillo del Castigo', 'Sigil of Retribution'] },
  flight: { domain: 'Arcana', level: 3, type: 'Spell', names: ['Volare', 'Flight'] },
  invisibility: { domain: 'Grace', level: 3, type: 'Spell', names: ['Invisibilità', 'Invisibility'] },
  zoneOfProtection: { domain: 'Splendor', level: 6, type: 'Spell', names: ['Aura di Protezione', 'Zone of Protection'] },
  chainLightning: { domain: 'Arcana', level: 5, type: 'Spell', names: ['Fulmine a Catena', 'Chain Lightning'] },
  splinteringStrike: { domain: 'Bone', level: 9, type: 'Ability', names: ['Colpo Frammentante', 'Splintering Strike'] },
  deathRun: { domain: 'Bone', level: 10, type: 'Ability', names: ['Corsa di Morte', 'Deathrun'] },
  transcendentUnion: { domain: 'Codex', level: 10, type: 'Spell', names: ['Unione Trascendente', 'Transcendent Union'] },
  bookOfVyola: { domain: 'Codex', level: 8, type: 'Grimoire', names: ['Tomo di Vyola', 'Book of Vyola'] },
  bookOfExota: { domain: 'Codex', level: 4, type: 'Grimoire', names: ['Tomo di Exota', 'Book of Exota'] },
  midnightSpirit: { domain: 'Midnight', level: 2, type: 'Spell', names: ['Spirito di Mezzanotte', 'Midnight Spirit'] },
  naturalFamiliar: { domain: 'Sage', level: 2, type: 'Spell', names: ['Famiglio della Natura', 'Natural Familiar'] },
} as const satisfies Record<string, CoreCardIdentity>

export type CoreCardKey = keyof typeof CORE_CARDS
export type CoreDomain = 'arcana' | 'blade' | 'bone' | 'codex' | 'grace' | 'midnight' | 'sage' | 'splendor' | 'valor'
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/[‐‑‒–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()
const DOMAIN_ALIASES: Record<string, CoreDomain> = { arcana: 'arcana', arcano: 'arcana', blade: 'blade', lame: 'blade', bone: 'bone', ossa: 'bone', codex: 'codex', codice: 'codex', grace: 'grace', grazia: 'grace', midnight: 'midnight', mezzanotte: 'midnight', sage: 'sage', saggezza: 'sage', splendor: 'splendor', splendore: 'splendor', valor: 'valor', valore: 'valor' }
const coreDomain = (s: unknown): CoreDomain | undefined => typeof s === 'string' && Object.hasOwn(DOMAIN_ALIASES, fold(s)) ? DOMAIN_ALIASES[fold(s)] : undefined

export function isCoreCard(raw: unknown, key: CoreCardKey): raw is DomainCard {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.hasOwn(CORE_CARDS, key)) return false
  const card = raw as Partial<DomainCard>, known = CORE_CARDS[key]
  return typeof card.name === 'string' && typeof card.domain === 'string' && coreDomain(card.domain) === coreDomain(known.domain)
    && card.level === known.level && card.type === known.type && known.names.some((name) => fold(card.name!) === fold(name))
}

/** Un uso consumato non rimuove gli altri benefici della carta: ciascun comando verifica i propri limiti. */
export function activeCoreCard(pc: Pick<PC, 'domainCards'>, key: CoreCardKey): PcDomainCard | undefined {
  return pc.domainCards.find((d) => d.inLoadout && !d.permanentVault && isCoreCard(d.card, key))
}

const MASTERY_KEYS: Record<CoreDomain, CoreCardKey> = { arcana: 'arcanaTouched', blade: 'bladeTouched', bone: 'boneTouched', codex: 'codexTouched', grace: 'graceTouched', midnight: 'midnightTouched', sage: 'sageTouched', splendor: 'splendorTouched', valor: 'valorTouched' }
export function coreMasteryActive(pc: Pick<PC, 'domainCards'>, domain: string): boolean {
  const normalized = coreDomain(domain)
  if (!normalized || !activeCoreCard(pc, MASTERY_KEYS[normalized])) return false
  return new Set(pc.domainCards.filter((d) => d.inLoadout && !d.permanentVault && coreDomain(d.card.domain) === normalized).map((d) => d.id)).size >= 4
}

/** Opt-out per carta posseduta quando il bonus è già compreso nelle statistiche manuali. */
export const CORE_CARD_MANUAL = 'core:card-manual:'
export type CorePassiveKey = 'untouchable' | 'bareBones' | 'armorer' | 'standTall'
export interface CoreCardPassiveSource {
  cardId: string
  key: CorePassiveKey
  name: string
  evasion?: number
  armorBonus?: number
  bareArmorBase?: number
  baseMajor?: number
  baseSevere?: number
  severeBonus?: number
}
export interface CoreCardPassives {
  evasion: number
  armorBonus: number
  /** Basi alternative di A Petto Nudo: le soglie non includono il livello del PG. */
  bareArmorBase?: number
  baseMajor?: number
  baseSevere?: number
  severeBonus: number
  sources: CoreCardPassiveSource[]
}
const PASSIVE_FIELDS: Record<CorePassiveKey, (keyof NonNullable<PcEffect['modifiers']>)[]> = { untouchable: ['evasion'], bareBones: ['armorScore', 'major', 'severe'], armorer: ['armorScore'], standTall: ['severe'] }

function passiveCard(pc: PC, key: CorePassiveKey): PcDomainCard | undefined {
  const copies = pc.domainCards.filter((d) => d.inLoadout && !d.permanentVault && isCoreCard(d.card, key))
  if (copies.some((d) => pc.resources?.some((r) => r.id === `${CORE_CARD_MANUAL}${d.id}` && r.current > 0))) return undefined
  if (pc.effects?.some((e) => copies.some((d) => e.cardId === d.id) && PASSIVE_FIELDS[key].some((field) => typeof e.modifiers?.[field] === 'number' && e.modifiers[field] !== 0))) return undefined
  return copies[0]
}

/** Calcoli leaf; il chiamante fornisce tratti effettivi e Competenza, poi applica basi e bonus una sola volta. */
export function coreCardPassives(pc: PC, effectiveTraits: Record<TraitKey, number>, proficiency: number): CoreCardPassives {
  const result: CoreCardPassives = { evasion: 0, armorBonus: 0, severeBonus: 0, sources: [] }
  if (pc.coreRules !== 'automatic') return result
  const add = (card: PcDomainCard, key: CorePassiveKey, values: Omit<CoreCardPassiveSource, 'cardId' | 'key' | 'name'>) => result.sources.push({ cardId: card.id, key, name: card.card.name, ...values })
  const untouchable = passiveCard(pc, 'untouchable')
  if (untouchable && Number.isSafeInteger(effectiveTraits.agility)) {
    // Manuale Base 1.2, regola generale: le frazioni si arrotondano per eccesso.
    result.evasion = Math.ceil(effectiveTraits.agility / 2) || 0
    add(untouchable, 'untouchable', { evasion: result.evasion })
  }
  const bareBones = passiveCard(pc, 'bareBones')
  if (bareBones && !pc.armor && Number.isSafeInteger(effectiveTraits.strength) && Number.isInteger(pc.level) && pc.level >= 1 && pc.level <= 10) {
    const [major, severe] = [[9, 19], [11, 24], [13, 31], [15, 38]][tierOfLevel(pc.level) - 1]
    result.bareArmorBase = 3 + effectiveTraits.strength
    result.baseMajor = major; result.baseSevere = severe
    add(bareBones, 'bareBones', { bareArmorBase: result.bareArmorBase, baseMajor: major, baseSevere: severe })
  }
  const armorer = passiveCard(pc, 'armorer')
  if (armorer && pc.armor) { result.armorBonus = 1; add(armorer, 'armorer', { armorBonus: 1 }) }
  const standTall = passiveCard(pc, 'standTall')
  if (standTall && Number.isSafeInteger(proficiency) && proficiency >= 1) { result.severeBonus = proficiency; add(standTall, 'standTall', { severeBonus: proficiency }) }
  return result
}

export const PROFESSION_SECRETS_RECEIPT = 'core:profession-secrets:acquired'
export interface ProfessionSecretSelection { experienceIndex: number; bonus: 2 | 3 }

/** Incrementi e ritiro sono atomici; la ricevuta permanente impedisce di riapplicare il beneficio con altre copie. */
export function acquireProfessionSecrets(pc: PC, cardId: string, selections: ProfessionSecretSelection[], confirmed: boolean, alreadyApplied = false): { pc?: PC; note?: string; problem?: string } {
  const matching = pc.domainCards.filter((d) => d.id === cardId), card = matching[0]
  if (confirmed !== true || matching.length !== 1 || !card || !isCoreCard(card.card, 'professionSecrets') || card.permanentVault || pc.resources?.some((r) => r.id === PROFESSION_SECRETS_RECEIPT)) return { problem: t('Conferma Segreti del Mestiere non ancora acquisiti: il beneficio permanente si applica una sola volta.') }
  if (typeof alreadyApplied !== 'boolean' || !Array.isArray(selections) || !((selections.length === 1 && selections[0]?.bonus === 3) || (selections.length === 2 && Array.from(selections).every((s) => s?.bonus === 2)))) return { problem: t('Scegli +3 a una Esperienza oppure +2 a due Esperienze distinte.') }
  if (selections.some((s) => !s || !Number.isSafeInteger(s.experienceIndex) || s.experienceIndex < 0 || s.experienceIndex >= pc.experiences.length) || new Set(selections.map((s) => s.experienceIndex)).size !== selections.length) return { problem: t('Seleziona Esperienze esistenti e distinte.') }
  for (const selection of selections) {
    const experience = pc.experiences[selection.experienceIndex]
    if (!experience || typeof experience.name !== 'string' || !experience.name.trim() || !Number.isSafeInteger(experience.bonus) || !alreadyApplied && !Number.isSafeInteger(experience.bonus + selection.bonus)) return { problem: t('Nome o bonus della Esperienza selezionata non valido.') }
  }
  if ((pc.resources?.length ?? 0) >= 100) return { problem: t('Serve spazio nelle risorse per conservare la provenienza permanente di Segreti del Mestiere.') }
  const description = selections.map((s) => `+${s.bonus} ${pc.experiences[s.experienceIndex].name.trim()}`).join(', ')
  return {
    pc: { ...pc, experiences: pc.experiences.map((experience, index) => {
      const selected = selections.find((s) => s.experienceIndex === index)
      return selected && !alreadyApplied ? { ...experience, bonus: experience.bonus + selected.bonus } : experience
    }), resources: [...pc.resources ?? [], { id: PROFESSION_SECRETS_RECEIPT, name: t('Segreti del Mestiere · {description}{alreadyApplied}', { description, alreadyApplied: alreadyApplied ? t(' · già applicati') : '' }).slice(0, 120), source: `Carta dominio · ${card.card.name} · ${card.card.id}`.slice(0, 120), current: 1, max: 1, refresh: 'manual' }],
    domainCards: pc.domainCards.map((d) => d.id === card.id ? { ...d, inLoadout: false, permanentVault: true } : d) },
    note: t('{name}: Segreti del Mestiere, {description}{alreadyApplied}; carta ritirata nello stesso passaggio.', { name: pc.name, description, alreadyApplied: alreadyApplied ? t(' già applicati manualmente: conservata solo la provenienza') : t(' acquisiti permanentemente') }),
  }
}
