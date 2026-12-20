import { notifyUndoable } from '../components/ui/undoActions.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { withRestUndo } from './undo.ts'
import { type State, useStore } from './useStore.ts'
import { clearDreadJoltOnHpLoss, dreadSpellOnHpLoss } from '../rules/dreadSpells.ts'

export interface DomainChange {
  pcs?: State['pcs']
  combat?: State['combat']
  fearDelta?: number
  lastRoll?: State['lastRoll']
  countdowns?: State['countdowns']
  note?: string
  problem?: string
}

/** Il pagamento, il risultato e le conseguenze di una carta sono una sola modifica. */
export function runDomainAction(action: (state: State) => DomainChange): string | null {
  const expected = rollCommandStamp(), guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState(), result = action(before)
  if (result.problem) return result.problem
  const changed = rollCommandProblem(expected)
  if (changed) return changed
  if (result.fearDelta !== undefined && !Number.isSafeInteger(result.fearDelta)) return 'Variazione di Paura non valida.'
  if (!result.pcs && result.combat === undefined && result.fearDelta === undefined && !result.lastRoll && !result.countdowns) return 'Nessuna conseguenza da registrare.'
  const note = result.note ?? 'Carta dominio risolta.'
  const pcs = result.pcs?.map((pc) => dreadSpellOnHpLoss(pc, pc.hpMarked - (before.pcs.find((p) => p.id === pc.id)?.hpMarked ?? pc.hpMarked)))
  let combat = result.combat
  if (combat && before.combat?.id === combat.id) for (const enemy of combat.adversaries) combat = clearDreadJoltOnHpLoss(combat, enemy.id, enemy.hpMarked - (before.combat.adversaries.find((a) => a.id === enemy.id)?.hpMarked ?? enemy.hpMarked))
  withRestUndo(() => {
    useStore.setState({
      ...(pcs ? { pcs } : {}),
      ...(combat !== undefined ? { combat } : {}),
      ...(result.fearDelta !== undefined ? { fear: Math.max(0, Math.min(12, before.fear + result.fearDelta)) } : {}),
      ...(result.lastRoll !== undefined ? { lastRoll: result.lastRoll } : {}),
      ...(result.countdowns ? { countdowns: result.countdowns } : {}),
    })
    useStore.getState().addLog('note', note)
  }, useStore, [], 'Carta dominio', true)
  notifyUndoable(note)
  return null
}
