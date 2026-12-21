import type { LastRoll, PC } from '../types.ts'
import { ritualStateProblem, type RitualsState } from '../rules/rituals.ts'
import { notifyUndoable } from '../components/ui/undoActions.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { withRitualUndo } from './undo.ts'
import { type State, useStore } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

export interface RitualChange {
  state?: RitualsState
  pcs?: PC[]
  fearDelta?: number
  lastRoll?: LastRoll
  countdowns?: State['countdowns']
  note?: string
  problem?: string
}

/** Una sola pubblicazione: nessun costo o dado se memoria e salvataggio divergono. */
export function runRitualAction(action: (state: State) => RitualChange): string | null {
  const expected = rollCommandStamp()
  const guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState()
  const result = action(before)
  if (result.problem) return result.problem
  if (!result.state) return t('Nessuna modifica rituale da salvare.')
  const issue = ritualStateProblem(result.state) ?? rollCommandProblem(expected)
  if (issue) return issue
  if (result.fearDelta !== undefined && (!Number.isSafeInteger(result.fearDelta) || result.fearDelta < 0)) return t('Variazione di Paura rituale non valida.')
  const note = result.note ?? t('Rituali di Dominio aggiornati.')
  withRitualUndo(() => {
    useStore.setState({
      campaign: { ...before.campaign, domainRituals: result.state },
      ...(result.pcs ? { pcs: result.pcs } : {}),
      ...(result.fearDelta !== undefined ? { fear: Math.max(0, Math.min(12, before.fear + result.fearDelta)) } : {}),
      ...(result.lastRoll ? { lastRoll: result.lastRoll } : {}),
      ...(result.countdowns ? { countdowns: result.countdowns } : {}),
    })
    useStore.getState().addLog('note', note)
  })
  notifyUndoable(note)
  return null
}
