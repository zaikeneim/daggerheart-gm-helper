// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { useStore } from './useStore.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { rollCommandProblem as checkState, rollCommandStamp as captureState } from './rollStateGuard.ts'
import { PERSIST_KEY } from './core.ts'

const clock = { id: 'c', name: 'Conto inventato', start: 6, current: 6, mode: 'standard' as const, kind: 'normal' as const, longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }
beforeEach(() => { useStore.getState().resetAll(); useStore.setState({ pcs: [], countdowns: [] }) })
it('la guardia della sezione PG controlla il getter ricevuto senza usare lo store globale', () => {
  let state = useStore.getState()
  const get = () => state, expected = captureState(get), originalFear = state.fear
  state = { ...state, fear: state.fear + 1 }
  expect(checkState(expected, get, PERSIST_KEY)).toContain('Tavolo modificato')
  expect(useStore.getState().fear).toBe(originalFear)
})
it('uno snapshot coerente resta valido anche con nuovi riferimenti ma stessi valori', () => {
  const stamp = rollCommandStamp(); useStore.setState({ countdowns: [] })
  expect(rollCommandProblem(stamp)).toBeNull()
})
it('un conto cambiato in memoria invalida la conferma senza alterarlo', () => {
  const stamp = rollCommandStamp(); useStore.setState({ countdowns: [clock] })
  expect(rollCommandProblem(stamp)).toContain('Tavolo modificato')
  expect(useStore.getState().countdowns).toEqual([clock])
})
it('un conto modificato solo nel salvataggio non viene sovrascritto da una finestra obsoleta', () => {
  const stamp = rollCommandStamp(), saved = JSON.stringify([clock])
  localStorage.setItem('daggerheart-gm-helper:countdowns', saved)
  expect(rollCommandProblem(stamp)).toContain('Tavolo modificato')
  expect(localStorage.getItem('daggerheart-gm-helper:countdowns')).toBe(saved)
  expect(useStore.getState().countdowns).toEqual([])
})
it.each(['log', 'session'] as const)('anche %s salvato altrove invalida un tiro preparato', (field) => {
  const stamp = rollCommandStamp()
  const saved = JSON.stringify(field === 'session' ? 2 : [{ id: 'new', ts: 1, kind: 'note', text: 'Nota privata inventata' }])
  localStorage.setItem(`daggerheart-gm-helper:${field}`, saved)
  expect(rollCommandProblem(stamp)).toContain('Tavolo modificato')
  expect(localStorage.getItem(`daggerheart-gm-helper:${field}`)).toBe(saved)
})
