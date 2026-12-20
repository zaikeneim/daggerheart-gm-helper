// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary.tsx'

afterEach(cleanup)

let broken = true
function Fragile() {
  if (broken) throw new Error('scheda rotta')
  return <p>Scheda funzionante</p>
}

describe('ErrorBoundary', () => {
  it('mostra un messaggio al posto della sezione rotta e il resto resta visibile', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const user = userEvent.setup()
    broken = true
    render(
      <>
        <nav>Menu</nav>
        <ErrorBoundary>
          <Fragile />
        </ErrorBoundary>
      </>,
    )
    expect(screen.getByRole('alert').textContent).toContain('Questa sezione si è interrotta per un errore')
    expect(screen.getByText('Menu')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Scarica un backup d’emergenza' })).toBeTruthy()

    broken = false
    await user.click(screen.getByRole('button', { name: 'Riprova' }))
    expect(screen.getByText('Scheda funzionante')).toBeTruthy()
    quiet.mockRestore()
  })
})
