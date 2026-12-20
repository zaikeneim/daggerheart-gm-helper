// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import type { PcExpansion, TransformationId } from '../types.ts'
import { applyRollResources } from '../rules/rollResources.ts'
import { hfOf } from '../rules/hopeFear.ts'
import { currentAncestryKey } from '../rules/heritage.ts'
import { newPc, useStore } from './useStore.ts'

const hero = () => useStore.getState().pcs.find((p) => p.id === 'p')!
const oldExpansion: Partial<PcExpansion> = { transformation: 'werewolf', wolfForm: true, feedTokens: 4, focus: 3, favor: 7, curse: 'petrified', patron: 'Patrono inventato' }

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Eroe inventato', hf: { ...oldExpansion } }, { ...newPc(), id: 'other', hf: { transformation: 'werewolf', wolfForm: true } }] })
})

describe('cambio della trasformazione nello store', () => {
  it.each<TransformationId | null>(['ghost', 'vampire', 'reanimated', 'demigod', 'shapeshifter', null])('termina la Forma di Lupo passando a %s e conserva gli altri dati', (transformation) => {
    const before = hero(), other = useStore.getState().pcs[1]
    const selection = transformation === 'shapeshifter' ? { shapeshifter: { ancestry: currentAncestryKey(before), feature: 0 as const } } : {}
    useStore.getState().updatePcHf('p', { transformation, ...selection })
    const tracking = transformation === 'shapeshifter' ? { coreTrackBase: { hp: before.hpMax, stress: before.stressMax - 1 } } : {}
    expect(hero()).toEqual({ ...before, hf: { ...hfOf(before), transformation, wolfForm: false, ...selection, ...tracking } })
    expect(useStore.getState().pcs[1]).toBe(other)
  })

  it('dopo il cambio un tiro con Speranza non paga più lo Stress del Lupo', () => {
    useStore.getState().updatePcHf('p', { transformation: 'ghost' })
    const before = hero()
    applyRollResources(before, { withHope: true, crit: false }, false, useStore.getState())
    expect(hero().stressMarked).toBe(before.stressMarked)
    expect(hero().hope).toBe(before.hope + 1)
  })

  it('non lascia riattivare il Lupo nella stessa modifica che sceglie un’altra trasformazione', () => {
    useStore.getState().updatePcHf('p', { transformation: 'vampire', wolfForm: true, feedTokens: 2 })
    expect(hero().hf).toMatchObject({ transformation: 'vampire', wolfForm: false, feedTokens: 2, focus: 3, favor: 7 })
  })

  it('mantiene la Forma di Lupo quando la trasformazione non cambia', () => {
    useStore.getState().updatePcHf('p', { transformation: 'werewolf', favor: 8 })
    expect(hero().hf).toMatchObject({ transformation: 'werewolf', wolfForm: true, favor: 8 })
  })

  it('non normalizza uno stato storico quando si correggono dati non pertinenti', () => {
    useStore.getState().updatePc('p', { hf: { transformation: 'ghost', wolfForm: true, feedTokens: 2 } })
    useStore.getState().updatePcHf('p', { feedTokens: 3 })
    expect(hero().hf).toMatchObject({ transformation: 'ghost', wolfForm: true, feedTokens: 3 })
    useStore.getState().updatePcHf('p', { transformation: 'ghost', favor: 1 })
    expect(hero().hf).toMatchObject({ transformation: 'ghost', wolfForm: true, favor: 1 })
  })

  it('gestisce la Forma di Lupo storica senza trasformazione salvata solo quando viene scelta un’altra trasformazione', () => {
    useStore.getState().updatePc('p', { hf: { wolfForm: true, feedTokens: 2 } })
    useStore.getState().updatePcHf('p', { focus: 1 })
    expect(hero().hf?.wolfForm).toBe(true)
    useStore.getState().updatePcHf('p', { transformation: 'demigod' })
    expect(hero().hf).toMatchObject({ transformation: 'demigod', wolfForm: false, feedTokens: 2, focus: 1 })
  })
})
