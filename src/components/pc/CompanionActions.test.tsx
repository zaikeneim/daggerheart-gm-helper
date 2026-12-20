// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newPc, useStore } from '../../store/useStore.ts'
import { newCompanion } from '../../rules/companion.ts'
import { ClassQuick } from './ClassQuick.tsx'
import type { PC } from '../../types.ts'

const current = () => useStore.getState().pcs[0]
function Live() { const pc = useStore((s) => s.pcs[0]); return <ClassQuick pc={pc} /> }
beforeEach(() => {
  useStore.getState().resetAll()
  const pc: PC = { ...newPc(), id: 'r', name: 'Ranger inventato', classId: 'ranger', subclass: 'Ferale', stressMarked: 2, companion: { ...newCompanion(), name: 'Piuma inventata', stressMarked: 1, upgrades: ['comfort', 'bonded'] } }
  useStore.setState({ pcs: [pc] })
})
afterEach(cleanup)

it('Conforto applica il beneficio scelto e disabilita entrambe le scelte', async () => {
  const user = userEvent.setup()
  render(<Live />)
  await user.click(screen.getByText('Conforto · disponibile'))
  await user.click(screen.getByRole('button', { name: 'Conforto: entrambi −1 Stress' }))
  expect(current()).toMatchObject({ stressMarked: 1, companion: { stressMarked: 0 } })
  expect((screen.getByRole('button', { name: 'Conforto: +1 Speranza' }) as HTMLButtonElement).disabled).toBe(true)
})

it('Legame si annulla senza consumo, valida i valori e recupera soltanto l’ultimo PF', async () => {
  const user = userEvent.setup()
  useStore.getState().markPc('r', 'hp', current().hpMax, 'colpo inventato')
  render(<Live />)
  await user.click(screen.getByRole('button', { name: 'Legame prima della mossa di morte…' }))
  await user.click(screen.getByRole('button', { name: 'Annulla' }))
  expect(current().companion?.stressMarked).toBe(1)
  await user.click(screen.getByRole('button', { name: 'Legame prima della mossa di morte…' }))
  await user.type(screen.getByLabelText('Valori di Legame al tavolo (vuoto = tira nell’app)'), '1, 6')
  await user.click(screen.getByRole('button', { name: 'Risolvi Legame' }))
  expect(current()).toMatchObject({ hpMarked: current().hpMax - 1, companion: { stressMarked: 3, away: true } })
  expect(screen.queryByRole('button', { name: 'Legame prima della mossa di morte…' })).toBeNull()
  expect(screen.getByText('Legame: 1 · 6 · ultimo PF recuperato')).toBeTruthy()
  act(() => useStore.getState().markPc('r', 'hp', 1, 'altra caduta'))
  expect(current().classState?.companionBond?.used).toBe(false)
  expect(screen.queryByRole('button', { name: 'Legame prima della mossa di morte…' })).toBeNull() // compagno ancora fuori scena
})
