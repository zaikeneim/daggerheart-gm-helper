import { resolveEnduranceTravel, type EnduranceRequest } from '../rules/journeyEndurance.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { PERSIST_KEY, uid, useStore } from './useStore.ts'

type TravelState = Pick<ReturnType<typeof useStore.getState>, 'activeCampaignId' | 'campaign' | 'pcs'>
export const travelStamp = (s: TravelState) => JSON.stringify([s.activeCampaignId, s.campaign, s.pcs])
export function travelProblem(expected: string): string | null {
  const s = useStore.getState()
  if (expected !== travelStamp(s)) return 'Gruppo o campagna cambiati: riapri il dialogo prima di applicare.'
  try {
    const saved = JSON.parse(readPersistedRaw(PERSIST_KEY)).state
    if (!saved || expected !== travelStamp(saved)) return 'Salvataggio modificato in un’altra finestra o incompleto: ricarica prima di applicare.'
  } catch { return 'Salvataggio non leggibile: nessun tiro o modifica applicata.' }
  return null
}
/** Convalida gruppo e salvataggio prima del RNG; schede e Resistenza vengono pubblicate insieme. */
export function applyEnduranceTravel(trackerId: string, expected: string, request: EnduranceRequest): { notes?: string[]; problem?: string } {
  const problem = travelProblem(expected)
  if (problem) return { problem }
  const s = useStore.getState()
  const tracker = s.campaign.trackers.find((t) => t.id === trackerId)
  if (!tracker) return { problem: 'Tracciato non più disponibile.' }
  const result = resolveEnduranceTravel(s.pcs, s.campaign, tracker, request, uid('journey'), undefined, s.campaign)
  if (!result.pcs || !result.tracker) return { problem: result.problem }
  useStore.setState({ pcs: result.pcs, campaign: { ...s.campaign, trackers: s.campaign.trackers.map((t) => t.id === trackerId ? result.tracker! : t) } })
  s.addLog('note', `Esagono selvaggio: ${(result.notes ?? []).join('; ')}`)
  return { notes: result.notes }
}
