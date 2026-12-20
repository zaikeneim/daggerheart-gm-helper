import { resolveAdversaryAction, type AdversaryActionRequest } from '../rules/adversaryActions.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import type { LogEntry } from '../types.ts'
import { colossusOf } from '../rules/colossusCombat.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'

export function commitAdversaryAction(id: string, request: AdversaryActionRequest) {
  const state = useStore.getState()
  if (!state.combat) return { problem: 'Nessuno scontro attivo.' }
  if (colossusOf(state.combat, id)) {
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return { problem: changed }
  }
  const result = resolveAdversaryAction(state.combat, state.fear, id, request)
  if (!result.combat || result.fear === undefined) return result
  const entry: LogEntry = { id: uid('log'), ts: Date.now(), kind: 'combat', text: result.note!, ...(result.spent ? { data: { fear: -result.spent } } : {}) }
  useStore.setState({ combat: result.combat, fear: result.fear, log: [entry, ...state.log].slice(0, LOG_LIMIT) })
  return result
}
