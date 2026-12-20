import type { CampaignCalendar } from '../rules/campaignCalendar.ts'
import { validateCampaignCalendar } from '../rules/campaignCalendar.ts'
import { historyCommandProblem } from './historyCommandGuard.ts'
import { useStore } from './useStore.ts'

/** Una sola scrittura dopo validazione e controllo della campagna e del salvataggio persistito. */
export function saveCampaignCalendar(expected: string, calendar: CampaignCalendar): string | null {
  const changed = historyCommandProblem(expected, 'calendario')
  if (changed) return changed
  try { validateCampaignCalendar(calendar) }
  catch (error) { return error instanceof Error ? error.message : 'Calendario non valido.' }
  useStore.getState().setCampaign({ calendar: structuredClone(calendar) })
  return null
}
