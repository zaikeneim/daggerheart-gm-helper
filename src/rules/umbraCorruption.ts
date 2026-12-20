import type { Campaign, PC } from '../types.ts'
import { hopeMax } from '../store/core.ts'
import { umbraHatredAvailable } from './umbraHatred.ts'

/** Esito narrativo dell'ultima casella segnata, distinto dalla morte del personaggio. */
export function umbraCorruptionOutcome(pc: PC, campaign: Campaign): string | null {
  if (!umbraHatredAvailable(campaign) || pc.dead || pc.scars !== 6 || hopeMax(pc) !== 0) return null
  return 'L’ultima casella Speranza è segnata da una Cicatrice: il PG cede all’Umbra e lascia per sempre il gruppo per unirsi ai suoi orrori. Concordate la sua uscita di scena.'
}
