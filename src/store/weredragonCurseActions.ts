import { resolveWeredragonCurse, type WeredragonCurseRequest } from '../rules/weredragonCurses.ts'
import { revelationsAvailable } from '../rules/revelations.ts'
import { pcsInPlay } from '../rules/party.ts'
import { prepareFuryBonus, rollFuryDamage } from '../rules/umbraFury.ts'
import type { Rng } from '../rules/dice.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { withRestUndo } from './undo.ts'
import { notifyUndoable } from '../components/ui/undoActions.ts'
import { t } from '../i18n/i18n.ts'

export function applyWeredragonCurse(expected: string, request: WeredragonCurseRequest, rng: Rng = Math.random): string | null {
  const guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState()
  const result = resolveWeredragonCurse(before.pcs, before.combat, request)
  if (!result.pcs) return result.problem ?? t('Maledizione non disponibile.')
  if (!revelationsAvailable(before.campaign) && request.kind !== 'cure' && request.kind !== 'recover') return t('Serve il modello Il Regno del Drago Mannaro.')
  const party = pcsInPlay(before.pcs, before.campaign), targetIds = request.kind === 'cure' ? request.pcIds : [request.pcId]
  if (targetIds.some((id) => !party.some((p) => p.id === id))) return t('Scegli soltanto PG presenti nel gruppo dell’avventura.')
  let note = result.note!
  const rampages = result.pcs.filter((p) => {
    const old = before.pcs.find((o) => o.id === p.id)!
    return p.hf?.transformation === 'werewolf' && p.hf.wolfForm && p.stressMarked > old.stressMarked && p.stressMarked === p.stressMax
  }).map((pc) => ({ pc, ...prepareFuryBonus(pc, before.campaign) }))
  const invalid = rampages.find((entry) => entry.problem)
  if (invalid) return invalid.problem!
  const changed = rollCommandProblem(expected)
  if (changed) return changed
  for (const entry of rampages) {
    note += `; ${rollFuryDamage(entry.pc, entry.bonus, rng).note}`
    result.pcs = result.pcs.map((p) => p.id === entry.pc.id ? { ...p, hf: { ...p.hf, wolfForm: false } } : p)
  }
  const afterDice = rollCommandProblem(expected)
  if (afterDice) return afterDice
  withRestUndo(() => useStore.setState({ pcs: result.pcs!, combat: result.combat === undefined ? before.combat : result.combat, log: [{ id: uid('curse'), ts: Date.now(), kind: 'note' as const, text: note }, ...before.log].slice(0, LOG_LIMIT) }), useStore, [], t('Maledizione del Regno'))
  notifyUndoable(note)
  return null
}
