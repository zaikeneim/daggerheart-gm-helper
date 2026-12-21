import { resolveRevelations, type RevelationsRequest } from '../rules/revelations.ts'
import type { Rng } from '../rules/dice.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { withRestUndo } from './undo.ts'
import { notifyUndoable } from '../components/ui/undoActions.ts'
import { t } from '../i18n/i18n.ts'

/** Tiro, ricevuta e assegnazioni privati; un salvataggio concorrente blocca prima del primo dado. */
export function applyRevelations(expected: string, request: RevelationsRequest, rng: Rng = Math.random): string | null {
  const guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState(), result = resolveRevelations(before.campaign, request, rng)
  if (!result.state) return result.problem ?? t('Lettura non disponibile.')
  const changed = rollCommandProblem(expected)
  if (changed) return changed
  const note = result.note!
  withRestUndo(() => useStore.setState({ campaign: { ...before.campaign, revelations: result.state }, log: [{ id: uid('revelations'), ts: Date.now(), kind: 'note' as const, text: note }, ...before.log].slice(0, LOG_LIMIT) }), useStore, ['revelations'], t('Rivelazioni'))
  notifyUndoable(note)
  return null
}
