import type { StateCreator, StoreMutatorIdentifier } from 'zustand'
import type { State } from './core.ts'
import { reconcileColossi } from '../rules/colossusCombat.ts'

/** Un solo stato pubblicato: azioni degli slice e setState diretti rispettano gli stessi legami. */
export function withColossusState<M extends [StoreMutatorIdentifier, unknown][] = []>(initializer: StateCreator<State, [], M>): StateCreator<State, [], M> {
  return (set, get, api) => {
    const guarded: typeof set = (partial, replace?) => {
      const state = get()
      const patch = typeof partial === 'function' ? partial(state) : partial
      const next = patch.combat && patch.combat !== state?.combat ? { ...patch, combat: reconcileColossi(state?.combat, patch.combat) } : patch
      if (replace) set(next as State, true)
      else set(next)
    }
    api.setState = guarded
    return initializer(guarded, get, api)
  }
}
