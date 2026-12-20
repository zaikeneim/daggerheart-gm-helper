import type { DomainCard, PC } from '../types.ts'
import { t } from '../i18n/i18n.ts'

export type VitalityBenefit = 'hp' | 'stress' | 'thresholds'
export const VITALITY_LABEL: Record<VitalityBenefit, string> = { hp: t('+1 casella Punti Ferita'), stress: t('+1 casella Stress'), thresholds: t('+2 a entrambe le soglie') }
export const VITALITY_RECEIPT = 'core:vitality:acquired'
export const VITALITY_THRESHOLDS = 'core:vitality:thresholds'
export const BOOST_MANUAL = 'core:boost:already-included'
const identity = (card: DomainCard, level: number, names: string[]) => card.type === 'Ability' && card.level === level && ['blade', 'lame'].includes(card.domain.trim().toLowerCase()) && names.includes(card.name.trim().toLowerCase())
export const isBoostCard = (card: DomainCard) => identity(card, 4, ['armatura rinforzata', 'fortified armor'])
export const isVitalityCard = (card: DomainCard) => identity(card, 5, ['vitalità', 'vitality'])
export function coreCardThresholds(pc: PC): { boost: number; vitality: number } {
  const available = pc.domainCards.filter((d) => isBoostCard(d.card) && d.inLoadout && !d.exhausted && !d.permanentVault)
  const included = pc.resources?.some((r) => r.id === BOOST_MANUAL && r.current > 0)
    || pc.effects?.some((e) => available.some((d) => e.cardId === d.id) && (e.modifiers?.major ?? 0) >= 2 && (e.modifiers?.severe ?? 0) >= 2)
  return { boost: pc.armor && available.length && !included ? 2 : 0, vitality: pc.resources?.some((r) => r.id === VITALITY_THRESHOLDS) ? 2 : 0 }
}

/** Selezione dei due benefici e ritiro costituiscono una sola modifica permanente. */
export function acquireVitality(pc: PC, cardId: string, benefits: VitalityBenefit[], confirmed: boolean, alreadyApplied = false): { pc?: PC; note?: string; problem?: string } {
  const card = pc.domainCards.find((d) => d.id === cardId)
  if (!confirmed || !card || !isVitalityCard(card.card) || card.permanentVault || pc.resources?.some((r) => r.id === VITALITY_RECEIPT)) return { problem: t('Conferma una Vitalità non ancora acquisita; i benefici permanenti non si applicano due volte.') }
  if (!Array.isArray(benefits) || benefits.length !== 2 || new Set(benefits).size !== 2 || benefits.some((b) => !Object.hasOwn(VITALITY_LABEL, b)) || typeof alreadyApplied !== 'boolean') return { problem: t('Scegli due benefici distinti di Vitalità.') }
  if (![pc.hpMax, pc.stressMax].every((n) => Number.isSafeInteger(n) && n > 0 && n < 99)) return { problem: t('Tracce PF/Stress non valide per acquisire Vitalità.') }
  const addThresholds = benefits.includes('thresholds') && !alreadyApplied
  if ((pc.resources?.length ?? 0) + 1 + Number(addThresholds) > 100) return { problem: t('Serve spazio nelle risorse per conservare la provenienza permanente di Vitalità.') }
  const source = t('Carta dominio · {name} · {id}', { name: card.card.name, id: card.card.id }).slice(0, 120)
  return {
    pc: { ...pc, hpMax: pc.hpMax + Number(benefits.includes('hp') && !alreadyApplied), stressMax: pc.stressMax + Number(benefits.includes('stress') && !alreadyApplied),
      resources: [...pc.resources ?? [], { id: VITALITY_RECEIPT, name: t('Vitalità · {v}{alreadyApplied}', { v: benefits.map((b) => VITALITY_LABEL[b]).join(', '), alreadyApplied: alreadyApplied ? t(' · già applicati') : '' }), source, current: 1, max: 1, refresh: 'manual' }, ...(addThresholds ? [{ id: VITALITY_THRESHOLDS, name: t('Vitalità · +2 alle soglie permanenti'), source, current: 1, max: 1, refresh: 'manual' as const }] : [])],
      domainCards: pc.domainCards.map((d) => d.id === card.id ? { ...d, inLoadout: false, permanentVault: true } : d),
    }, note: t('{name}: Vitalità, {v}{alreadyApplied}; carta ritirata nello stesso passaggio.', { name: pc.name, v: benefits.map((b) => VITALITY_LABEL[b]).join(' e '), alreadyApplied: alreadyApplied ? t(' già applicati manualmente: conservata solo la provenienza') : t(' acquisiti permanentemente') }),
  }
}

/**
 * Padronanze di livello 7: con 4 o più carte del proprio dominio in dotazione, i benefici numerici fissi entrano
 * nelle statistiche. Gli altri benefici (usi per riposo, scelte al tavolo) restano comandi generici della carta.
 */
type MasteryBonus = { attack?: number; severe?: number; armorScore?: number; spellcast?: number; agility?: number }
const MASTERY: Record<string, { names: string[]; bonus: MasteryBonus }> = {
  arcana: { names: ["padronanza dell'arcano", 'arcana-touched'], bonus: { spellcast: 1 } },
  blade: { names: ['padronanza della lama', 'blade-touched'], bonus: { attack: 2, severe: 4 } },
  bone: { names: ['padronanza delle ossa', 'bone-touched'], bonus: { agility: 1 } },
  splendor: { names: ['padronanza dello splendore', 'splendor-touched'], bonus: { severe: 3 } },
  valor: { names: ['padronanza del valore', 'valor-touched'], bonus: { armorScore: 1 } },
}
export const MASTERY_MANUAL = 'core:mastery-manual:'
const domainKey = (d: string) => d.trim().toLowerCase()
const DOMAIN_ALIASES: Record<string, string> = { lame: 'blade', ossa: 'bone', splendore: 'splendor', valore: 'valor', arcano: 'arcana' }
const canonDomain = (d: string) => DOMAIN_ALIASES[domainKey(d)] ?? domainKey(d)
export function masteryOf(card: DomainCard): MasteryBonus | undefined {
  const entry = MASTERY[canonDomain(card.domain)]
  return entry && card.type === 'Ability' && card.level === 7 && entry.names.includes(card.name.trim().toLowerCase().replaceAll('’', "'")) ? entry.bonus : undefined
}
export const isMasteryCard = (card: DomainCard) => !!masteryOf(card)
/** Padronanze attive: carta in dotazione, 4+ carte del dominio in dotazione, nessun bonus già modellato a mano. */
export function domainMasteries(pc: PC): { name: string; bonus: MasteryBonus }[] {
  const loadout = pc.domainCards.filter((d) => d.inLoadout && !d.permanentVault)
  return loadout.flatMap((d) => {
    const bonus = masteryOf(d.card)
    if (!bonus || loadout.filter((x) => canonDomain(x.card.domain) === canonDomain(d.card.domain)).length < 4) return []
    if (pc.resources?.some((r) => r.id === `${MASTERY_MANUAL}${d.id}` && r.current > 0) || pc.effects?.some((e) => e.cardId === d.id && e.modifiers)) return []
    return [{ name: d.card.name, bonus }]
  }).filter((m, i, all) => all.findIndex((x) => x.name.toLowerCase() === m.name.toLowerCase()) === i)
}
