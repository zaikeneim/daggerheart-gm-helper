import type { Campaign, PC } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { ignoresBurden } from './coreBonuses.ts'
import { t } from '../i18n/i18n.ts'

export const quickFireAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['colossus-of-the-drylands']

/** La scelta esplicita prepara costo e bonus: il chiamante paga con gli altri costi prima dei dadi. */
export function prepareQuickFire(pc: PC, campaign: Campaign, secondaryId: string, primaryId: string, confirmed: boolean): { hopeCost: number; damageBonus: number; sourceId?: string; targetId?: string; problem?: string } {
  const fail = (problem: string) => ({ hopeCost: 0, damageBonus: 0, problem })
  if (typeof confirmed !== 'boolean') return fail(t('Conferma di Tiro Rapido non valida.'))
  if (!confirmed) return { hopeCost: 0, damageBonus: 0 }
  if (!quickFireAvailable(campaign)) return fail(t('Tiro Rapido richiede il modello Il Colosso delle Terre Aride.'))
  const source = pc.secondaryWeapon, target = pc.primaryWeapon
  if (typeof secondaryId !== 'string' || !secondaryId.trim() || typeof primaryId !== 'string' || !primaryId.trim() || secondaryId === primaryId || !source || source.id !== secondaryId || source.category !== 'secondary' || source.burden !== 1 || !target || target.id !== primaryId || target.category !== 'primary' || ![1, 2].includes(target.burden) || target.burden === 2 && !ignoresBurden(pc) || pc.inventoryWeapons?.some((w) => w.id === secondaryId || w.id === primaryId)) return fail(t('Tiro Rapido richiede una secondaria a una mano e una primaria impugnabile insieme a essa, con identificatori distinti e univoci.'))
  if (pc.dead || pc.unconscious || !Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax) return fail(t('Il PG non è disponibile per usare Tiro Rapido.'))
  if (pc.beastform) return fail(t('Tiro Rapido non è disponibile in Forma Bestiale.'))
  if (!Number.isSafeInteger(pc.hope) || pc.hope < 2) return fail(t('Tiro Rapido richiede 2 Speranze disponibili.'))
  return { hopeCost: 2, damageBonus: 4, sourceId: source.id, targetId: target.id }
}
