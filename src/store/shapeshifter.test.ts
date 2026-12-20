// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { currentAncestryKey } from '../rules/heritage.ts'
import { changeShapeshifter, configureShapeshifter } from '../rules/shapeshifter.ts'
import { newPc, useStore } from './useStore.ts'

const hero = () => useStore.getState().pcs.find((p) => p.id === 'p')!

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Eroe inventato', stressMax: 9, stressMarked: 9, hf: { transformation: 'werewolf', wolfForm: true, feedTokens: 4, favor: 8 } }, { ...newPc(), id: 'other' }] })
})

describe('store Mutaforma: un solo passaggio numerico', () => {
  it('rifiuta l’attivazione senza scelta e applica una Maschera iniziale esplicita una volta sola', () => {
    const before = structuredClone(hero()), other = useStore.getState().pcs[1]
    useStore.getState().updatePcHf('p', { transformation: 'shapeshifter' })
    expect(hero()).toEqual(before)
    useStore.getState().updatePcHf('p', { transformation: 'shapeshifter', shapeshifter: { ancestry: currentAncestryKey(hero()), feature: 1 } })
    expect(hero()).toMatchObject({ stressMax: 8, stressMarked: 8, hf: { transformation: 'shapeshifter', wolfForm: false, feedTokens: 4, favor: 8 } })
    useStore.getState().updatePcHf('p', { transformation: 'shapeshifter', favor: 9 })
    expect(hero()).toMatchObject({ stressMax: 8, stressMarked: 8, hf: { favor: 9 } })
    useStore.getState().updatePcHf('p', { transformation: null })
    expect(hero()).toMatchObject({ stressMax: 9, hf: { shapeshifter: { feature: 1 }, feedTokens: 4, favor: 9 } })
    expect(useStore.getState().pcs[1]).toBe(other)
  })

  it('updatePc condivide il blocco dei cambi senza riposo e delle origini che renderebbero obsoleta la Maschera', () => {
    const active = configureShapeshifter(hero(), 0).pc!
    useStore.setState({ pcs: [active] })
    useStore.getState().updatePc(active.id, { ancestry: 'Gigante' })
    expect(hero()).toEqual(active)
    useStore.getState().updatePcHf(active.id, { shapeshifter: { ancestry: currentAncestryKey(active), feature: 1 } })
    expect(hero()).toEqual(active)
    useStore.getState().updatePc(active.id, { notes: 'Nuova storia', community: 'Nomade' })
    expect(hero()).toMatchObject({ stressMax: 9, notes: 'Nuova storia', community: 'Nomade' })
  })

  it('una correzione delle riserve storiche non sceglie una Maschera né riconcilia i massimi', () => {
    const before = { ...hero(), hf: { transformation: 'shapeshifter' as const, wolfForm: true, focus: 1, favor: 8 } }
    useStore.setState({ pcs: [before] })
    useStore.getState().updatePcHf('p', { focus: 2 })
    expect(hero()).toMatchObject({ stressMax: 9, stressMarked: 9, hf: { wolfForm: true, focus: 2, favor: 8 } })
    expect(hero().hf?.shapeshifter).toBeUndefined()
    const first = configureShapeshifter(hero(), 1, 'legacy').pc!
    expect(first).toMatchObject({ stressMax: 8, stressMarked: 8, hf: { wolfForm: true, focus: 2, favor: 8 } })
  })

  it.each(['hp', 'stress'] as const)('un pagamento con scheda completa non consuma la base saturata di %s', (track) => {
    const starting = { ...hero(), ancestry: 'Elfo', hpMax: 12, stressMax: 12 }
    const initial = configureShapeshifter(starting, 1).pc!
    const ancestry = track === 'hp' ? 'Gigante' : 'Umano'
    const capped = changeShapeshifter(initial, { ancestry, feature: 0 }, []).pc!
    useStore.setState({ pcs: [capped] })
    useStore.getState().updatePc(capped.id, { ...capped, hope: capped.hope - 1 })
    expect(hero().hope).toBe(capped.hope - 1)
    expect(hero().hf?.coreTrackBase?.[track]).toBe(12)
    const lower = changeShapeshifter(hero(), { ancestry, feature: 1 }, []).pc!
    expect(lower[track === 'hp' ? 'hpMax' : 'stressMax']).toBe(12)
  })
})
