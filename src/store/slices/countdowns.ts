/** Conti alla rovescia */
import { uid, type State, type StoreSet, type StoreGet } from '../core.ts'

export const countdownsSlice = (set: StoreSet, _get: StoreGet): Pick<State, 'addCountdown' | 'updateCountdown' | 'removeCountdown'> => ({
  addCountdown: (cd) => set((s) => ({ countdowns: [...s.countdowns, { ...cd, id: uid('cd'), triggeredTimes: 0 }] })),
  updateCountdown: (id, patch) => set((s) => ({ countdowns: s.countdowns.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
  removeCountdown: (id) => set((s) => ({ countdowns: s.countdowns.filter((c) => c.id !== id) })),
})
