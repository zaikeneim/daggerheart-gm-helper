/**
 * Compagno animale del Ranger Ferale: Evasione, Stress, dado e portata ricavati dalle opzioni
 * di livello prese; Stress al posto dei danni, uscita di scena all'ultimo Stress e ritorno al riposo.
 */
import type { Companion, CompanionUpgradeId, PC } from '../types.ts'
import { RANGES } from './constants.ts'
import { subclassStage } from './leveling.ts'
import { isBeastbound } from './classAccess.ts'
import { t } from '../i18n/i18n.ts'
export { isBeastbound } from './classAccess.ts'

export const COMPANION_BASE_EVASION = 10
export const COMPANION_BASE_STRESS = 3
const DICE = ['d6', 'd8', 'd10', 'd12']

/** Opzioni di livello: quante volte si possono prendere (dalle caselle della scheda) */
export const COMPANION_UPGRADES: Record<CompanionUpgradeId, { name: string; max: number; hint: string }> = {
  intelligent: { name: t('Intelligente'), max: 3, hint: t('+1 permanente a un’Esperienza del compagno') },
  light: { name: t('Luce nell’Oscurità'), max: 1, hint: t('una casella di Speranza in più per il PG') },
  comfort: { name: t('Conforto'), max: 1, hint: t('una volta per riposo: 1 Speranza, oppure entrambi tolgono 1 Stress') },
  armored: { name: t('Corazzato'), max: 1, hint: t('il PG può segnare una sua Casella Armatura invece di uno Stress del compagno') },
  vicious: { name: t('Feroce'), max: 3, hint: t('dado di danno o portata di una taglia in più') },
  resilient: { name: t('Resistente'), max: 3, hint: t('una casella di Stress in più') },
  bonded: { name: t('Legame'), max: 1, hint: t('all’ultimo PF del PG: tira d6 pari agli Stress liberi del compagno; con un 6 il PG si rialza') },
  aware: { name: t('Consapevole'), max: 3, hint: t('+2 permanente all’Evasione del compagno') },
}

export const COMPANION_UPGRADE_IDS = Object.keys(COMPANION_UPGRADES) as CompanionUpgradeId[]

export function newCompanion(): Companion {
  return { name: '', species: '', experiences: [{ name: '', bonus: 2 }, { name: '', bonus: 2 }], attack: '', damageType: 'phy', stressMarked: 0, upgrades: [], viciousDie: 0, away: false }
}

export const upgradeCount = (c: Pick<Companion, 'upgrades'>, id: CompanionUpgradeId) => c.upgrades.filter((u) => u === id).length

export function companionEvasion(c: Companion): number {
  return COMPANION_BASE_EVASION + 2 * upgradeCount(c, 'aware')
}

export function companionStressMax(c: Companion): number {
  return COMPANION_BASE_STRESS + upgradeCount(c, 'resilient')
}

/** Dado e portata: ogni «Feroce» aumenta l'uno o l'altra */
export function companionAttack(c: Companion): { die: string; range: string; rangeName: string } {
  const vicious = upgradeCount(c, 'vicious')
  const dieSteps = Math.min(c.viciousDie, vicious, DICE.length - 1)
  const rangeSteps = Math.min(vicious - dieSteps, RANGES.length - 1)
  return { die: DICE[dieSteps], range: RANGES[rangeSteps].en, rangeName: RANGES[rangeSteps].name }
}

/** Danni con la Competenza del PG e il dado del compagno */
export const companionDamage = (c: Companion, proficiency: number) => `${proficiency}${companionAttack(c).die}`

/** Il comando usa il tratto della sottoclasse del Ranger, non quello preferito dell'altra classe. */
export function companionSpellcast(pc: PC): PC['spellcastTrait'] {
  return pc.multiclass?.classId === 'ranger' ? pc.multiclass.spellcastTrait : pc.multiclass?.originalSpellcastTrait ?? pc.spellcastTrait
}

/**
 * Opzioni di livello disponibili: una per ogni livello oltre il primo, una con la
 * Specializzazione (Addestramento Intensivo), due con la Maestria (Addestramento Avanzato).
 */
export function upgradeSlots(pc: PC): number {
  const stage = pc.classId === 'ranger' ? subclassStage(pc) : 'foundation'
  return Math.max(0, pc.level - 1) + (stage === 'specialization' ? 1 : stage === 'mastery' ? 3 : 0)
}

/** Il compagno subisce un danno qualsiasi: segna 1 Stress; all'ultimo esce di scena */
export function companionTakesHit(c: Companion): Companion {
  if (c.away) return c
  const stressMarked = Math.min(companionStressMax(c), c.stressMarked + 1)
  return { ...c, stressMarked, away: stressMarked >= companionStressMax(c) }
}

/**
 * Riposo: il compagno uscito di scena torna con 1 Stress recuperato; quando il PG toglie Stress
 * con una mossa di riposo, il compagno ne toglie altrettanti.
 */
export function companionRest(c: Companion, stressClearedByPc: number): Companion {
  let stressMarked = c.stressMarked
  if (c.away) stressMarked = Math.max(0, stressMarked - 1)
  stressMarked = Math.max(0, stressMarked - stressClearedByPc)
  return { ...c, stressMarked, away: false }
}

/** Luce nell'Oscurità: una casella di Speranza in più per il PG */
export function companionHopeBonus(pc: Pick<PC, 'classId' | 'subclass' | 'companion' | 'multiclass'>): number {
  return pc.companion && isBeastbound(pc) && upgradeCount(pc.companion, 'light') > 0 ? 1 : 0
}
