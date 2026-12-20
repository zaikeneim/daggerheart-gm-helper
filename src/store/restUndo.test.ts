import { afterEach, beforeEach, expect, it } from 'vitest'
import { startUndoRecorder, undoLast, useUndo, withRestUndo } from './undo.ts'
import { useStore } from './useStore.ts'
import { emptyMotherboard, emptyMotherboardPc } from '../rules/motherboard.ts'

let stop: () => void
beforeEach(() => {
  useStore.getState().resetAll(); useStore.getState().addPc()
  useStore.getState().setCampaign({ motherboard: { ...emptyMotherboard(), enabled: true, pcs: { p: { ...emptyMotherboardPc(), scrap: { coil: 4 } } } } })
  useUndo.setState({ steps: [] }); stop = startUndoRecorder(useStore, () => Date.now(), () => true)
})
afterEach(() => stop())

it('un riposo raggruppa PG, Paura, materiali, tracciati e diario in un passo', () => {
  const before = useStore.getState()
  withRestUndo(() => {
    useStore.setState({ pcs: before.pcs.map((p) => ({ ...p, hpMarked: 2 })), campaign: { ...before.campaign, motherboard: { ...before.campaign.motherboard!, pcs: { p: { ...emptyMotherboardPc(), scrap: { coil: 2 } } } }, trackers: [] } })
    useStore.getState().changeFear(3)
    useStore.getState().addLog('rest', 'Riposo inventato')
  })
  expect(useUndo.getState().steps).toHaveLength(1)
  useStore.getState().setCampaign({ notes: 'Nota successiva' })
  expect(undoLast()).toBe('Riposo inventato'); const after = useStore.getState()
  expect(after.pcs).toEqual(before.pcs); expect(after.fear).toBe(before.fear); expect(after.campaign.motherboard).toEqual(before.campaign.motherboard); expect(after.campaign.trackers).toEqual(before.campaign.trackers); expect(after.campaign.notes).toBe('Nota successiva')
})

it('una modifica successiva ai materiali blocca l’intero annullamento', () => {
  const before = useStore.getState()
  withRestUndo(() => useStore.setState({ pcs: before.pcs.map((p) => ({ ...p, hpMarked: 2 })), campaign: { ...before.campaign, motherboard: { ...emptyMotherboard(), enabled: true } } }))
  useStore.getState().setCampaign({ motherboard: { ...emptyMotherboard(), enabled: false } })
  const state = useStore.getState(); expect(undoLast()).toBeNull(); expect(useStore.getState()).toBe(state)
})

it('due riposi consecutivi restano due passi distinti', () => {
  const before = useStore.getState()
  for (const hpMarked of [1, 2]) withRestUndo(() => {
    const s = useStore.getState(); useStore.setState({ pcs: s.pcs.map((p) => ({ ...p, hpMarked })) })
  })
  expect(useUndo.getState().steps).toHaveLength(2); undoLast(); expect(useStore.getState().pcs[0].hpMarked).toBe(1); undoLast(); expect(useStore.getState().pcs).toEqual(before.pcs)
})

it('preparazione e annullamento senza modifiche non creano un passo e liberano la cattura', () => {
  withRestUndo(() => {}); expect(useUndo.getState().steps).toHaveLength(0)
  expect(() => withRestUndo(() => { throw new Error('prova') })).toThrow('prova')
  useStore.getState().markPc(useStore.getState().pcs[0].id, 'hp', 1)
  expect(useUndo.getState().steps).toHaveLength(0)
})
