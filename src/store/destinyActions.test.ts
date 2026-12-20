// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { newPc, PERSIST_KEY, useStore } from './useStore.ts'
import { applyDestiny, destinyStamp } from './destinyActions.ts'
import { emptyCampaign } from '../rules/campaign.ts'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', level: 8 }], campaign: emptyCampaign(), session: 3, fear: 2 })
})
it('pubblica campagna, Paura e diario insieme; non duplica l’attivazione', () => {
  const request = { mode: 'activate' as const, boxes: [], confirmed: true }, before = destinyStamp(useStore.getState())
  expect(applyDestiny(before, request).problem).toBeUndefined()
  expect(useStore.getState().campaign.destiny?.startedSession).toBe(3)
  const after = useStore.getState()
  expect(applyDestiny(before, request).problem).toBeTruthy(); expect(useStore.getState()).toBe(after)
})
it('una variazione del tavolo in memoria rifiuta il comando obsoleto senza log', () => {
  const before = destinyStamp(useStore.getState())
  useStore.setState({ fear: 3 }); const fresh = useStore.getState()
  expect(applyDestiny(before, { mode: 'activate', boxes: [], confirmed: true }).problem).toContain('cambiati')
  expect(useStore.getState()).toBe(fresh)
})
it('una variazione già nel salvataggio non è accettata come nuova base', () => {
  const before = destinyStamp(useStore.getState())
  localStorage.setItem(`${PERSIST_KEY}:fear`, '4')
  const fresh = useStore.getState()
  expect(applyDestiny(before, { mode: 'activate', boxes: [], confirmed: true }).problem).toContain('altrove')
  expect(useStore.getState()).toBe(fresh); expect(localStorage.getItem(`${PERSIST_KEY}:fear`)).toBe('4')
})
it('un campo richiesto mancante nel salvataggio non viene scambiato per primo avvio', () => {
  const before = destinyStamp(useStore.getState())
  localStorage.removeItem(`${PERSIST_KEY}:campaign`)
  expect(applyDestiny(before, { mode: 'activate', boxes: [], confirmed: true }).problem).toBeTruthy()
  expect(useStore.getState().campaign.destiny).toBeUndefined()
})
it('una nuova nota salvata altrove non viene sovrascritta dalla conferma', () => {
  const before = destinyStamp(useStore.getState())
  const log = JSON.stringify([{ id: 'new', ts: 1, kind: 'note', text: 'Nota privata inventata' }])
  localStorage.setItem(`${PERSIST_KEY}:log`, log)
  const memory = useStore.getState()
  expect(applyDestiny(before, { mode: 'activate', boxes: [], confirmed: true }).problem).toContain('altrove')
  expect(useStore.getState()).toBe(memory)
  expect(localStorage.getItem(`${PERSIST_KEY}:log`)).toBe(log)
})
