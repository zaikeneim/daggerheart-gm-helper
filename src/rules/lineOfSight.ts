import type { Campaign, PC } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { t } from '../i18n/i18n.ts'

export const lineOfSightAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['colossus-of-the-drylands']

/** Prepara la scelta del GM; spesa e vantaggio si compongono con gli altri costi prima dei dadi. */
export function prepareLineOfSight(pc: PC, campaign: Campaign, weaponId: string, confirmed: boolean): { hopeCost: number; advantage: number; problem?: string } {
  const fail = (problem: string) => ({ hopeCost: 0, advantage: 0, problem })
  if (typeof confirmed !== 'boolean') return fail(t('Conferma di Linea di Tiro non valida.'))
  if (!confirmed) return { hopeCost: 0, advantage: 0 }
  if (!lineOfSightAvailable(campaign)) return fail(t('Linea di Tiro richiede il modello Il Colosso delle Terre Aride.'))
  const weapon = pc.primaryWeapon
  if (typeof weaponId !== 'string' || !weaponId.trim() || !weapon || weapon.id !== weaponId || weapon.category !== 'primary' || weapon.burden !== 2 || pc.secondaryWeapon?.id === weaponId || pc.inventoryWeapons?.some((w) => w.id === weaponId)) return fail(t('Linea di Tiro richiede un’arma primaria a due mani equipaggiata con un identificatore univoco.'))
  if (pc.dead || pc.unconscious || !Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax) return fail(t('Il PG non è disponibile per usare Linea di Tiro.'))
  if (pc.beastform) return fail(t('Linea di Tiro non è disponibile in Forma Bestiale.'))
  if (!Number.isSafeInteger(pc.hope) || pc.hope < 2) return fail(t('Linea di Tiro richiede 2 Speranze disponibili.'))
  return { hopeCost: 2, advantage: 1 }
}
