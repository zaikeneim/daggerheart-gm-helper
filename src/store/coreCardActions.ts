import { resolveCoreCardAction, coreCardEvent, type CoreCardRequest, type CoreCardActionResult, type CoreCardEvent } from '../rules/coreCardActions.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { useStore, uid, LOG_LIMIT } from './useStore.ts'
import { withRestUndo } from './undo.ts'

/** Il resolver costruisce tutte le conseguenze prima dell'unica pubblicazione annullabile. */
export function applyCoreCardAction(expected: string, request: CoreCardRequest): CoreCardActionResult {
  const problem = rollCommandProblem(expected)
  if (problem) return { problem }
  const state = useStore.getState()
  let result: CoreCardActionResult
  try { result = resolveCoreCardAction(state.pcs, state.combat, state.fear, request) }
  catch { return { problem: 'Dati della carta non validi: nessuna modifica applicata.' } }
  if (!result.pcs || result.problem) return result
  withRestUndo(() => useStore.setState({ pcs: result.pcs!, ...(result.combat ? { combat: result.combat } : {}), ...(result.fear !== undefined ? { fear: result.fear } : {}), log: [{ id: uid('core-card'), ts: Date.now(), kind: 'note' as const, text: result.note ?? 'Carta dominio risolta' }, ...state.log].slice(0, LOG_LIMIT) }), useStore, [], 'Carta dominio')
  return result
}

export function applyCoreCardEvent(expected: string, event: CoreCardEvent): string | null {
  const problem = rollCommandProblem(expected)
  if (problem) return problem
  const state = useStore.getState()
  try {
    const pcs = coreCardEvent(state.pcs, event)
    withRestUndo(() => useStore.setState({ pcs }), useStore, [], 'Evento delle carte')
    return null
  } catch { return 'Evento delle carte non valido: nessuna modifica applicata.' }
}
