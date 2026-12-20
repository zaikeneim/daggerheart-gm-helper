import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { applyRollResources } from './rollResources.ts'

beforeEach(() => useStore.getState().resetAll())
describe('risorse legate al tiro', () => {
  it('Lupo: il tiro con Speranza costa Stress anche con Speranza già al massimo', () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePc(id, { hope: 6, hf: { wolfForm: true } })
    const pc = useStore.getState().pcs[0]
    applyRollResources(pc, { crit: false, withHope: true }, false, useStore.getState())
    expect(useStore.getState().pcs[0]).toMatchObject({ hope: 6, stressMarked: 1 })
  })
  it('il critico del Lupo compensa lo Stress senza un traboccamento artificiale', () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePc(id, { stressMarked: 7, hf: { wolfForm: true } })
    const pc = useStore.getState().pcs[0]
    applyRollResources(pc, { crit: true, withHope: true }, false, useStore.getState())
    expect(useStore.getState().pcs[0]).toMatchObject({ stressMarked: 7, hpMarked: 0 })
  })
  it('reazione ordinaria: niente Speranza, Paura o recupero Stress da critico', () => {
    const id = useStore.getState().addPc()
    useStore.getState().updatePc(id, { stressMarked: 2 })
    const pc = useStore.getState().pcs[0]
    applyRollResources(pc, { crit: true, withHope: true }, true, useStore.getState())
    expect(useStore.getState().pcs[0]).toMatchObject({ hope: pc.hope, stressMarked: 2 })
    expect(useStore.getState().fear).toBe(0)
  })
})
