import type { Campaign, PC } from '../types.ts'
import { addDamageBonus } from './beastform.ts'
import { parseDice } from './dice.ts'
import { umbraHatredAvailable } from './umbraHatred.ts'

/** Danni del PG: bonus fisso una volta per espressione di base, senza aumentare il massimo del critico. */
export function prepareUmbraScarDamage(pc: PC | null, campaign: Campaign, expression: string): { expression?: string; bonus?: number; problem?: string } {
  if (!parseDice(expression)) return { problem: 'Espressione danni non valida: nessuna risorsa spesa.' }
  if (!pc || !umbraHatredAvailable(campaign)) return { expression, bonus: 0 }
  if (!Number.isSafeInteger(pc.scars) || pc.scars < 0 || pc.scars > 6) return { problem: `${pc.name}: correggi le Cicatrici prima di tirare i danni.` }
  return { expression: addDamageBonus(expression, pc.scars), bonus: pc.scars }
}
