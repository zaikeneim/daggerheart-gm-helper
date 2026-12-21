// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { newPc, useStore } from '../../../store/useStore.ts'
import { beginTableAction, tableActionProblem, useTableUi } from './tableUi.ts'

beforeEach(() => {
  useTableUi.setState({ action: null, actor: null, suspended: false, layout: 'compact' })
  useStore.setState({ activeCampaignId: 'campaign', pcs: [{ ...newPc(), id: 'p' }], combat: null })
})

it('selezione indipendente, sospensione e ripresa senza sovrascrivere una bozza', () => {
  expect(beginTableAction({ kind: 'pc-roll', preset: { kind: 'attack', pcId: 'p', weaponSlot: 'primary' } })).toBe(true)
  const action = useTableUi.getState().action!
  useTableUi.setState({ actor: { kind: 'enemy', id: 'unrelated' }, suspended: true })
  expect(beginTableAction({ kind: 'free-roll' })).toBe(false)
  expect(useTableUi.getState().action).toBe(action)
  expect(useTableUi.getState().suspended).toBe(false)
  expect(tableActionProblem(action)).toBeNull()
})

it('cambio campagna, scontro o attore invalida l’azione senza cancellarla', () => {
  beginTableAction({ kind: 'pc-roll', preset: { kind: 'action', pcId: 'p' } })
  const action = useTableUi.getState().action!
  useStore.setState({ activeCampaignId: 'other' })
  expect(tableActionProblem(action)).toBeTruthy()
  expect(useTableUi.getState().action).toBe(action)
  useStore.setState({ activeCampaignId: 'campaign', pcs: [] })
  expect(tableActionProblem(action)).toBeTruthy()
})
