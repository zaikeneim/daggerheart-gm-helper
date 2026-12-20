/** Paura del GM */
import { MAX_FEAR } from '../../rules/constants.ts'
import { clamp } from '../../rules/damage.ts'
import { type State, type StoreSet, type StoreGet } from '../core.ts'

export const fearSlice = (set: StoreSet, get: StoreGet): Pick<State, 'changeFear' | 'setFear'> => ({
  changeFear: (delta, reason) => {
    const before = get().fear
    const after = clamp(before + delta, 0, MAX_FEAR)
    if (after === before) return
    set({ fear: after })
    if (reason) get().addLog('fear', `Paura ${delta > 0 ? '+' : ''}${after - before} → ${after} (${reason})`, { fear: after - before })
  },
  setFear: (value) => set({ fear: clamp(value, 0, MAX_FEAR) }),
})
