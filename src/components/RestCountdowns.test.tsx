// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { newPc, useStore } from '../store/useStore.ts'
import { RestModal } from './RestModal.tsx'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Ada originale', hpMarked: 2, stressMarked: 2 }], countdowns: [{ id: 'clock', name: 'Progetto originale', start: 6, current: 6, kind: 'progress', mode: 'standard', longTerm: true, trigger: '', beats: {}, triggeredTimes: 0 }] })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
async function project() {
  const user = userEvent.setup()
  render(<RestModal onClose={() => undefined} />)
  await user.click(screen.getByRole('button', { name: /^Riposo lungo/ }))
  await user.selectOptions(screen.getByLabelText('Prima mossa di Ada originale'), 'project')
  await user.selectOptions(screen.getByLabelText('Conto alla rovescia del progetto di Ada originale'), 'clock')
  return user
}
it('avanzamento del progetto e tacca del lungo si sommano, senza sovrascriversi', async () => {
  const user = await project()
  await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
  expect(useStore.getState().countdowns[0].current).toBe(4)
})
it('un progetto messo in pausa prima della conferma blocca il riposo prima di risorse e dadi', async () => {
  const user = await project()
  act(() => useStore.getState().updateCountdown('clock', { paused: true }))
  const before = useStore.getState(), rng = vi.spyOn(Math, 'random')
  await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
  expect(screen.getByRole('alert').textContent).toContain('pausa')
  expect(useStore.getState().pcs).toBe(before.pcs); expect(useStore.getState().fear).toBe(before.fear)
  expect(rng).not.toHaveBeenCalled()
})
it('un conto lungo in pausa non avanza e il rapporto non dichiara una tacca inesistente', async () => {
  useStore.getState().updateCountdown('clock', { paused: true })
  const user = userEvent.setup()
  render(<RestModal onClose={() => undefined} />)
  await user.click(screen.getByRole('button', { name: /^Riposo lungo/ }))
  await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
  expect(useStore.getState().countdowns[0].current).toBe(6)
  expect(useStore.getState().log[0].text).not.toContain('Progetto originale: −1')
})
it('un progetto senza conto scelto non consuma il riposo né tira i dadi', async () => {
  const user = userEvent.setup()
  render(<RestModal onClose={() => undefined} />)
  await user.click(screen.getByRole('button', { name: /^Riposo lungo/ }))
  await user.selectOptions(screen.getByLabelText('Prima mossa di Ada originale'), 'project')
  const before = useStore.getState(), rng = vi.spyOn(Math, 'random')
  await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
  expect(screen.getByRole('alert').textContent).toContain('progetto')
  expect(useStore.getState().pcs).toBe(before.pcs); expect(rng).not.toHaveBeenCalled()
})
