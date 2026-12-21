import { resolveWeredragon, type WeredragonRequest } from '../rules/weredragon.ts'
import type { Rng } from '../rules/dice.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { withRestUndo } from './undo.ts'
import { notifyUndoable } from '../components/ui/undoActions.ts'
import { t } from '../i18n/i18n.ts'

export function applyWeredragon(expected: string, request: WeredragonRequest, rng: Rng = Math.random): string | null {
  const guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState(), result = resolveWeredragon(before.campaign, before.pcs, before.combat, request, rng)
  if (!result.state) return result.problem ?? t('Regno non disponibile.')
  const changed = rollCommandProblem(expected)
  if (changed) return changed
  const note = result.note!
  withRestUndo(() => useStore.setState({ campaign: { ...before.campaign, weredragon: result.state }, ...(result.pcs ? { pcs: result.pcs } : {}), ...(result.combat ? { combat: result.combat } : {}), log: [{ id: uid('weredragon'), ts: Date.now(), kind: 'note' as const, text: note }, ...before.log].slice(0, LOG_LIMIT) }), useStore, ['weredragon'], t('Regno del Drago Mannaro'))
  notifyUndoable(note)
  return null
}
