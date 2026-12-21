import type { State } from './core.ts'
import { readPersistedFields } from './layeredStorage.ts'

type RollState = Pick<State, 'activeCampaignId' | 'pcs' | 'campaign' | 'combat' | 'fear' | 'lastRoll' | 'countdowns' | 'log' | 'session'>
const ROLL_FIELDS = ['activeCampaignId', 'pcs', 'campaign', 'combat', 'fear', 'lastRoll', 'countdowns', 'log', 'session'] as const satisfies readonly (keyof RollState)[]
const stamp = (s: RollState) => JSON.stringify(ROLL_FIELDS.map((f) => s[f]))
export const rollCommandStamp = (getState: () => RollState) => stamp(getState())

/** Conferma memoria e salvataggio prima dei dadi e degli effetti del tiro assistito. */
export function rollCommandProblem(expected: string, getState: () => RollState, persistenceKey: string): string | null {
  const changed = 'Tavolo modificato in un’altra finestra: ricarica prima di tirare. Nessun costo applicato.'
  if (rollCommandStamp(getState) !== expected) return changed
  try {
    const saved = readPersistedFields(persistenceKey, ROLL_FIELDS) as RollState | null
    if (!saved || stamp(saved) !== expected) return changed
  } catch { return 'Salvataggio non leggibile: nessun tiro o costo applicato.' }
  return null
}
