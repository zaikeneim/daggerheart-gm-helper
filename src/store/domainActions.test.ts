// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { newPc, useStore } from './useStore.ts'
import { runDomainAction } from './domainActions.ts'
import { undoLast, useUndo } from './undo.ts'

beforeEach(() => { useStore.persist.clearStorage(); useStore.getState().resetAll(); useStore.setState({ pcs: [{ ...newPc(), id: 'p' }], lastRoll: null }); useUndo.setState({ steps: [] }) })

it('costi, esito e Paura sono atomici e annullabili insieme', () => {
  const before = useStore.getState()
  expect(runDomainAction((s) => ({ pcs: s.pcs.map((p) => ({ ...p, hope: 1 })), fearDelta: 2, lastRoll: { who: 'p', total: 10, hope: 8, fear: 2, kind: 'hope', reaction: false, label: 'Carta', ts: 100 }, note: 'Carta risolta' }))).toBeNull()
  expect(useStore.getState().fear).toBe(before.fear + 2)
  expect(undoLast()).toBe('Carta risolta')
  expect(useStore.getState().pcs).toEqual(before.pcs)
  expect(useStore.getState().lastRoll).toBeNull()
})

it('salvataggio concorrente rifiuta anche il callback che tirerebbe i dadi', () => {
  localStorage.setItem('daggerheart-gm-helper:fear', '9')
  const action = vi.fn(() => ({ fearDelta: 1 }))
  expect(runDomainAction(action)).toContain('Tavolo modificato')
  expect(action).not.toHaveBeenCalled()
})

it('un errore non pubblica effetti parziali e non crea un passo Undo', () => {
  const before = useStore.getState()
  expect(runDomainAction(() => ({ problem: 'Costo non pagabile' }))).toBe('Costo non pagabile')
  expect(useStore.getState().pcs).toBe(before.pcs)
  expect(useUndo.getState().steps).toHaveLength(0)
})

it('il Muro termina soltanto con PF persi e Undo ripristina insieme PF e stato precedente', () => {
  useStore.setState((s) => ({ pcs: s.pcs.map((p) => ({ ...p, hpMarked: 1, classState: { dreadSpells: { wall: { id: 'wall', cardId: 'card', combatId: 'combat' } } } })) }))
  const before = useStore.getState().pcs
  expect(runDomainAction((s) => ({ pcs: s.pcs.map((p) => ({ ...p, hpMarked: 2 })), note: 'Danno reale' }))).toBeNull()
  expect(useStore.getState().pcs[0].classState?.dreadSpells?.wall).toBeUndefined()
  expect(undoLast()).toBe('Danno reale'); expect(useStore.getState().pcs).toEqual(before)
  expect(runDomainAction((s) => ({ pcs: s.pcs.map((p) => ({ ...p, hpMarked: 0 })), note: 'Cura reale' }))).toBeNull()
  expect(useStore.getState().pcs[0].classState?.dreadSpells?.wall).toBeDefined()
  undoLast(); expect(useStore.getState().pcs).toEqual(before)
})
