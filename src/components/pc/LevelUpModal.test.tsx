// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../../store/useStore.ts'
import { LevelUpModal } from './LevelUpModal.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

function newPc() {
  const id = useStore.getState().addPc()
  return useStore.getState().pcs.find((p) => p.id === id)!
}

describe('Sali di livello', () => {
  it('il secondo tratto scelto per primo resta nel suo campo', async () => {
    const user = userEvent.setup()
    render(<LevelUpModal pc={newPc()} onClose={() => undefined} />)
    await user.click(screen.getByRole('checkbox', { name: /\+1 a due tratti/ }))
    const [first, second] = screen.getAllByRole('combobox', { name: /^Tratto/ }) as HTMLSelectElement[]
    await user.selectOptions(second, 'finesse')
    expect(first.value).toBe('')
    expect(second.value).toBe('finesse')
    await user.selectOptions(first, 'agility')
    expect(first.value).toBe('agility')
    expect(second.value).toBe('finesse')
  })

  it('conferma solo con due avanzamenti e aggiorna la scheda', async () => {
    const user = userEvent.setup()
    const pc = newPc()
    render(<LevelUpModal pc={pc} onClose={() => undefined} />)
    const confirm = screen.getByRole('button', { name: 'Sali al livello 2' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    await user.type(screen.getByRole('textbox', { name: 'Nuova Esperienza' }), 'Cartografa di rovine')
    await user.click(screen.getByRole('checkbox', { name: /casella Punti Ferita/ }))
    await user.click(screen.getByRole('checkbox', { name: /casella Stress/ }))
    expect(confirm.disabled).toBe(false)
    await user.click(confirm)
    const updated = useStore.getState().pcs.find((p) => p.id === pc.id)!
    expect(updated.level).toBe(2)
    expect(updated.hpMax).toBe(pc.hpMax + 1)
    expect(updated.stressMax).toBe(pc.stressMax + 1)
    expect(updated.experiences.some((e) => e.name === 'Cartografa di rovine')).toBe(true)
  })
})
