import { resolveDestiny, type DestinyRequest } from '../rules/destiny.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { LOG_LIMIT, PERSIST_KEY, uid, useStore } from './useStore.ts'

type DestinyTable = Pick<ReturnType<typeof useStore.getState>, 'activeCampaignId' | 'session' | 'fear' | 'campaign' | 'pcs' | 'log'>
export const destinyStamp = (s: DestinyTable) => JSON.stringify([s.activeCampaignId, s.session, s.fear, s.campaign, s.pcs, s.log])
export function applyDestiny(expected: string, request: DestinyRequest): { note?: string; problem?: string } {
  const s = useStore.getState()
  if (destinyStamp(s) !== expected) return { problem: 'Campagna, gruppo, sessione, Paura o diario cambiati: riapri il dialogo.' }
  try {
    const saved = JSON.parse(readPersistedRaw(PERSIST_KEY)).state
    if (!saved || destinyStamp(saved) !== expected) return { problem: 'Salvataggio modificato altrove o incompleto: ricarica prima di applicare.' }
  } catch { return { problem: 'Salvataggio non leggibile: nessuna modifica.' } }
  const result = resolveDestiny(s, request)
  if (!result.campaign || result.fear === undefined) return { problem: result.problem }
  useStore.setState({ campaign: result.campaign, fear: result.fear, log: [{ id: uid('destiny'), ts: Date.now(), kind: 'note' as const, text: result.note! }, ...s.log].slice(0, LOG_LIMIT) })
  return { note: result.note }
}
