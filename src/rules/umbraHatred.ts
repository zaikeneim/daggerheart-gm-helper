import type { Campaign } from '../types.ts'
import type { D20Result } from './dice.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'

export const umbraHatredAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['the-age-of-umbra']

/** La Forza dell’Odio: il tipo Toccato dall’Umbra richiede conferma, conta soltanto il dado tenuto. */
export function applyUmbraHatred(roll: D20Result, confirmed: boolean): D20Result {
  if (!confirmed || (roll.kept !== 19 && roll.kept !== 20)) return roll
  return { ...roll, crit: true, ...(roll.target !== undefined ? { success: true } : {}) }
}
