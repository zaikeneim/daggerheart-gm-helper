import type { State } from './core.ts'
import { readPersistedRaw } from './layeredStorage.ts'

type RollState = Pick<State, 'activeCampaignId' | 'pcs' | 'campaign' | 'combat' | 'fear' | 'lastRoll' | 'countdowns' | 'log' | 'session'>
const stamp = (s: RollState) => JSON.stringify([s.activeCampaignId, s.pcs, s.campaign, s.combat, s.fear, s.lastRoll, s.countdowns, s.log, s.session])
export const rollCommandStamp = (getState: () => RollState) => stamp(getState())

/** Conferma memoria e salvataggio prima dei dadi e degli effetti del tiro assistito. */
export function rollCommandProblem(expected: string, getState: () => RollState, persistenceKey: string): string | null {
  const changed = 'Tavolo modificato in un’altra finestra: ricarica prima di tirare. Nessun costo applicato.'
  if (rollCommandStamp(getState) !== expected) return changed
  try {
    const saved = JSON.parse(readPersistedRaw(persistenceKey)).state
    if (!saved || stamp(saved) !== expected) return changed
  } catch { return 'Salvataggio non leggibile: nessun tiro o costo applicato.' }
  return null
}
