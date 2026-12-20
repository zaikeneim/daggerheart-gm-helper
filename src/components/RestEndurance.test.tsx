// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { newPc, useStore } from '../store/useStore.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import { RestModal } from './RestModal.tsx'
beforeEach(() => {
  useStore.getState().resetAll()
  const a = { ...newPc(), id: 'a', name: 'Ada originale', hpMarked: 2, stressMarked: 3, hope: 2, effects: [{ id: 'journey-endurance', name: 'Viaggio esaurito', source: 'Resistenza in viaggio', expires: 'shortRest' as const, conditions: ['vulnerable' as const] }, { id: 'other', name: 'Fonte distinta', source: 'Prova originale', expires: 'manual' as const, conditions: ['vulnerable' as const] }] }
  useStore.setState({ pcs: [a, { ...newPc(), id: 'outside', name: 'Fuori gruppo' }], campaign: { ...emptyCampaign(), adventures: [{ adventureId: 'adv', title: 'Prova', status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false, pcIds: ['a'] }], trackers: [{ id: 'e', name: 'Viaggio', rule: 'endurance', perPc: true, value: 0, pcValues: { a: 0, outside: 4 }, min: 0, max: 6, note: '', sessionReset: 'none' }] } })
})
afterEach(cleanup)
it('l’inizio confermato di un riposo interrotto termina il conto, senza rinnovarlo o dare recuperi', async () => {
  const user = userEvent.setup(), before = useStore.getState()
  render(<RestModal onClose={() => undefined} />)
  await user.click(screen.getByRole('checkbox', { name: /^Interrotto/ }))
  await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
  const s = useStore.getState()
  expect(s.pcs[0].effects?.map((e) => e.id)).toEqual(['other'])
  expect(s.campaign.trackers[0].pcValues).toEqual({ a: 0, outside: 4 })
  expect(s.pcs[0]).toMatchObject({ hpMarked: 2, stressMarked: 3, hope: 2 })
  expect(s.fear).toBe(before.fear); expect(s.pcs[1]).toBe(before.pcs[1])
})
it('il riposo concluso riparte da sei solo per i partecipanti, senza cancellare i valori degli assenti', async () => {
  const user = userEvent.setup(), outside = useStore.getState().pcs[1]
  render(<RestModal onClose={() => undefined} />)
  await user.selectOptions(screen.getByLabelText('Prima mossa di Ada originale'), 'none')
  await user.selectOptions(screen.getByLabelText('Seconda mossa di Ada originale'), 'none')
  await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
  const s = useStore.getState()
  expect(s.campaign.trackers[0].pcValues).toEqual({ a: 6, outside: 4 })
  expect(s.pcs[0].effects?.map((e) => e.id)).toEqual(['other'])
  expect(s.pcs[1]).toBe(outside)
})
