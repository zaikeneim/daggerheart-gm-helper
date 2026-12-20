import { PERSIST_KEY, useStore } from './useStore.ts'
import { rollCommandProblem as checkRollCommand, rollCommandStamp as captureRollCommand } from './rollStateGuard.ts'

export const rollCommandStamp = () => captureRollCommand(useStore.getState)
/** Conferma memoria e salvataggio prima dei dadi e degli effetti del tiro assistito. */
export function rollCommandProblem(expected: string): string | null {
  return checkRollCommand(expected, useStore.getState, PERSIST_KEY)
}
