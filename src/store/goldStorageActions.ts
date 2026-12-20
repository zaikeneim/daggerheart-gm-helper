import { addCoins, addGold } from '../rules/equipment.ts'
import { goldStorageNeedsDeposit, goldStorageProblem, resolveGoldTransfer, type GoldTransferRequest } from '../rules/goldStorage.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { withRestUndo } from './undo.ts'

export function applyGoldTransfer(expected: string, pcId: string, request: GoldTransferRequest): string | null {
  const guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState(), pc = before.pcs.find((p) => p.id === pcId)
  if (!pc) return 'PG non più disponibile.'
  const result = resolveGoldTransfer(pc, request)
  if (!result.pc) return result.problem!
  const changed = rollCommandProblem(expected)
  if (changed) return changed
  withRestUndo(() => useStore.setState({ pcs: before.pcs.map((p) => p.id === pcId ? result.pc! : p), log: [{ id: uid('gold'), ts: Date.now(), kind: 'note' as const, text: result.note! }, ...before.log].slice(0, LOG_LIMIT) }), useStore, [], 'Trasferimento oro')
  return null
}

/** Mantiene i pulsanti esistenti; prima di altro carico richiede la custodia prevista dal manuale. */
export function changeCarriedGold(expected: string, pcId: string, delta: number, unit: 'coins' | 'handfuls'): string | null {
  const guard = rollCommandProblem(expected)
  if (guard) return guard
  const before = useStore.getState(), pc = before.pcs.find((p) => p.id === pcId)
  if (!pc || !Number.isSafeInteger(delta) || !Number.isSafeInteger(delta * (unit === 'coins' ? 1 : 10))) return 'PG o quantità di oro non validi.'
  const invalid = goldStorageProblem(pc)
  if (invalid) return invalid
  if (delta > 0 && goldStorageNeedsDeposit(pc)) return 'Prima di caricare altro oro, custodisci parte di quello trasportato: supera un forziere.'
  const next = { ...pc, gold: unit === 'coins' ? addCoins(pc.gold, delta) : addGold(pc.gold, delta) }
  const problem = goldStorageProblem(next)
  if (problem) return problem
  withRestUndo(() => useStore.setState({ pcs: before.pcs.map((p) => p.id === pcId ? next : p) }), useStore, [], 'Oro trasportato')
  return null
}
