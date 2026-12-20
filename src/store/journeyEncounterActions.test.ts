// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { emptyCampaign } from '../rules/campaign.ts'
import type { CampaignFrame } from '../types.ts'
import { applyJourneyEncounter, prepareJourneyEncounterCommand } from './journeyEncounterActions.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { newPc, useStore } from './useStore.ts'

const frame: CampaignFrame = { id: 'imp~hf~frame-il-cammino-verso-l-orizzonte', name: 'Viaggio inventato', tagline: '', designers: '', complexity: 4, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'custom' }
const request = { terrain: 2, sides: 6 as const, values: [2, 3], confirmed: true }
const confirmation = { confirmed: true, force: false, forceConfirmed: false }
beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ campaign: { ...emptyCampaign(), frame }, pcs: [{ ...newPc(), id: 'invented', hope: 2 }], fear: 2, log: [] })
})

it('l’anteprima fisica non scrive; conferma, costo e unica nota non emettono eventi di Dualità', () => {
  const before = useStore.getState(), stamp = rollCommandStamp(), rng = vi.fn()
  const draft = prepareJourneyEncounterCommand(stamp, request, rng).draft!
  expect(useStore.getState()).toBe(before); expect(rng).not.toHaveBeenCalled()
  expect(applyJourneyEncounter(stamp, draft, { ...confirmation, force: true, forceConfirmed: true }).problem).toBeUndefined()
  const after = useStore.getState()
  expect(after.fear).toBe(1); expect(after.log).toHaveLength(1)
  expect(after.log[0]).toMatchObject({ kind: 'note', data: { fear: -1 } })
  expect(after.log[0].data?.roll).toBeUndefined()
  expect(after.pcs).toBe(before.pcs); expect(after.campaign).toBe(before.campaign)
  expect(after.lastRoll).toBe(before.lastRoll); expect(after.combat).toBe(before.combat)
  expect(applyJourneyEncounter(stamp, draft, { ...confirmation, force: true, forceConfirmed: true }).problem).toContain('Tavolo modificato')
  expect(useStore.getState()).toBe(after)
})

it('una risoluzione naturale con più 1 non spende Paura e viene registrata una sola volta', () => {
  const stamp = rollCommandStamp(), draft = prepareJourneyEncounterCommand(stamp, { ...request, values: [1, 1] }).draft!
  expect(applyJourneyEncounter(stamp, draft, confirmation).note).toContain('incontro, almeno un 1')
  expect(useStore.getState().fear).toBe(2); expect(useStore.getState().log).toHaveLength(1)
  expect(applyJourneyEncounter(stamp, draft, confirmation).problem).toBeTruthy()
  expect(useStore.getState().log).toHaveLength(1)
})

it.each(['fear', 'log', 'session'] as const)('%s salvato altrove blocca dadi e conferma senza sovrascrivere', (field) => {
  const stamp = rollCommandStamp(), draft = prepareJourneyEncounterCommand(stamp, request).draft!, before = useStore.getState(), rng = vi.fn()
  const key = `daggerheart-gm-helper:${field}`, raw = JSON.stringify(field === 'log' ? [{ id: 'elsewhere', ts: 1, kind: 'note', text: 'Nota privata inventata' }] : 3)
  localStorage.setItem(key, raw)
  expect(prepareJourneyEncounterCommand(stamp, { ...request, values: undefined }, rng).problem).toContain('Tavolo modificato')
  expect(applyJourneyEncounter(stamp, draft, { ...confirmation, force: true, forceConfirmed: true }).problem).toContain('Tavolo modificato')
  expect(rng).not.toHaveBeenCalled(); expect(useStore.getState()).toBe(before); expect(localStorage.getItem(key)).toBe(raw)
})

it('modello differente o cambiato e Paura insufficiente non modificano il tavolo', () => {
  const stamp = rollCommandStamp(), draft = prepareJourneyEncounterCommand(stamp, request).draft!
  useStore.setState({ campaign: { ...useStore.getState().campaign, frame: null } })
  const changed = useStore.getState(), rng = vi.fn()
  expect(applyJourneyEncounter(stamp, draft, confirmation).problem).toBeTruthy()
  expect(prepareJourneyEncounterCommand(rollCommandStamp(), request, rng).problem).toContain('richiede')
  expect(rng).not.toHaveBeenCalled(); expect(useStore.getState()).toBe(changed)
  useStore.setState({ campaign: { ...emptyCampaign(), frame }, fear: 0 })
  const zero = useStore.getState()
  expect(applyJourneyEncounter(rollCommandStamp(), draft, { ...confirmation, force: true, forceConfirmed: true }).problem).toContain('Serve 1 Paura')
  expect(useStore.getState()).toBe(zero)
})

it('il modello inglese usa gli stessi controlli senza cambiare tracciati o attivare la Resistenza', () => {
  useStore.setState({ campaign: { ...emptyCampaign(), frame: { ...frame, id: 'imp-frame-journey-to-horizon' } } })
  expect(prepareJourneyEncounterCommand(rollCommandStamp(), request).draft?.dice).toEqual([2, 3])
  expect(useStore.getState().campaign.trackers).toEqual([])
})
