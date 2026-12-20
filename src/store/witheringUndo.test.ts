import { afterEach, beforeEach, expect, it } from 'vitest'
import { startUndoRecorder, undoLast, useUndo, withTrackerUndo } from './undo.ts'
import { useStore } from './useStore.ts'
import { FRAME_PRESETS } from '../rules/campaign.ts'

let stop: () => void
let clock = 1000
beforeEach(() => {
  useStore.getState().resetAll()
  useStore.getState().addPc()
  useStore.getState().setCampaign({ trackers: [{ ...FRAME_PRESETS['the-witherwild'].trackers[0], id: 'w', pcValues: {} }] })
  useUndo.setState({ steps: [] })
  clock = 1000
  stop = startUndoRecorder(useStore, () => clock, () => true)
})
afterEach(() => stop())

it('una conferma esplicita da un campo ripristina insieme PG e tracciati preservando note successive', () => {
  const before = useStore.getState(), id = before.pcs[0].id
  withTrackerUndo(() => {
    useStore.setState({ pcs: [{ ...before.pcs[0], hpMarked: 3, scars: 1, hope: 2 }], campaign: { ...before.campaign, trackers: [{ ...before.campaign.trackers[0], pcValues: { [id]: 0 } }] } })
    useStore.getState().addLog('damage', 'Corruzione inventata')
  })
  useStore.getState().setCampaign({ notes: 'Nota successiva da conservare' })
  expect(undoLast()).toBe('Corruzione inventata')
  expect(useStore.getState().pcs).toEqual(before.pcs)
  expect(useStore.getState().campaign.trackers).toEqual(before.campaign.trackers)
  expect(useStore.getState().campaign.notes).toBe('Nota successiva da conservare')
})

it('due conferme nello stesso istante restano separate e si annullano in ordine', () => {
  const initial = useStore.getState()
  for (const n of [1, 2]) withTrackerUndo(() => {
    const s = useStore.getState()
    useStore.setState({ pcs: [{ ...s.pcs[0], hpMarked: n }], campaign: { ...s.campaign, trackers: [{ ...s.campaign.trackers[0], pcValues: { [s.pcs[0].id]: n } }] } })
  })
  expect(useUndo.getState().steps).toHaveLength(2)
  undoLast(); expect(useStore.getState().pcs[0].hpMarked).toBe(1)
  expect(Object.values(useStore.getState().campaign.trackers[0].pcValues)).toEqual([1])
  undoLast(); expect(useStore.getState().pcs).toEqual(initial.pcs)
  expect(useStore.getState().campaign.trackers).toEqual(initial.campaign.trackers)
})

it('una modifica successiva ai tracciati blocca tutto l’annullamento senza riportare indietro solo i PF', () => {
  withTrackerUndo(() => {
    const s = useStore.getState()
    useStore.setState({ pcs: [{ ...s.pcs[0], hpMarked: 3 }], campaign: { ...s.campaign, trackers: [{ ...s.campaign.trackers[0], pcValues: { [s.pcs[0].id]: 1 } }] } })
  })
  useStore.getState().setCampaign({ trackers: [] })
  const before = useStore.getState()
  expect(undoLast()).toBeNull(); expect(useStore.getState()).toBe(before)
})

it('la cattura esplicita termina anche dopo un errore e non registra la digitazione ordinaria', () => {
  expect(() => withTrackerUndo(() => { throw new Error('prova') })).toThrow('prova')
  clock += 5000
  useStore.getState().markPc(useStore.getState().pcs[0].id, 'hp', 1)
  expect(useUndo.getState().steps).toHaveLength(0)
})
