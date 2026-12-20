// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { newPc, useStore } from '../../store/useStore.ts'
import { TalismanDialog } from './TalismanDialog.tsx'
afterEach(cleanup)
it('un cambiamento già salvato prima di aprire il talismano non viene sovrascritto dalla scheda in memoria', async () => {
  useStore.getState().resetAll()
  const pc = { ...newPc(), id: 'w', classId: 'witch' as const, subclass: 'Strega Liminale', name: 'Strega originale', hope: 3 }
  useStore.setState({ pcs: [pc] })
  localStorage.setItem('daggerheart-gm-helper:pcs', JSON.stringify([{ ...pc, hope: 1 }]))
  render(<TalismanDialog ownerId="w" onClose={() => undefined} />)
  await userEvent.click(screen.getByRole('checkbox', { name: 'Confermo l’oggetto e la sua consegna al portatore' }))
  await userEvent.click(screen.getByRole('button', { name: 'Crea e paga' }))
  expect(screen.getByRole('alert').textContent).toContain('modificate')
  expect(JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].hope).toBe(1)
  expect(useStore.getState().pcs[0].hope).toBe(3)
})
