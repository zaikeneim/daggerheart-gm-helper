// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TopbarMenu } from './TopbarMenu.tsx'

afterEach(cleanup)

describe('menu «⋯» della barra sul telefono', () => {
  it('si apre sulla prima voce, si percorre con le frecce, si chiude con Esc e dopo una scelta', async () => {
    const user = userEvent.setup()
    const rules = vi.fn()
    render(
      <TopbarMenu
        items={[
          { key: 'import', label: 'Importa…', onSelect: vi.fn() },
          { key: 'rules', label: 'Regole', onSelect: rules },
        ]}
      />,
    )
    const toggle = screen.getByRole('button', { name: 'Altri strumenti' })
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement?.textContent).toBe('Importa…')
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement?.textContent).toBe('Regole')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(toggle)

    await user.click(toggle)
    await user.click(screen.getByRole('menuitem', { name: 'Regole' }))
    expect(rules).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
