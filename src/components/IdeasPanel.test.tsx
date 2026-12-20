// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { IdeasPanel } from './IdeasPanel.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

describe('scheda degli spunti pronti', () => {
  it('filtra per categoria e parola, pesca a caso e aggiunge alle note', async () => {
    const user = userEvent.setup()
    render(<IdeasPanel />)
    const list = screen.getByRole('list', { name: 'Elenco degli spunti' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(50)
    expect(screen.getByRole('button', { name: /Mostra altri/ })).toBeTruthy()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria degli spunti' }), 'voci')
    await user.type(screen.getByRole('searchbox', { name: 'Cerca negli spunti' }), 'pozzo')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0].textContent).toContain('vecchio pozzo in piazza')

    await user.click(within(items[0]).getByRole('button', { name: /^Aggiungi alle note/ }))
    expect(useStore.getState().notes).toContain('Spunto — Voci e dicerie')
    expect(useStore.getState().notes).toContain('vecchio pozzo in piazza')

    await user.click(screen.getByRole('button', { name: /Pesca a caso/ }))
    expect(document.querySelector('.idea-drawn')?.textContent).toContain('vecchio pozzo')
  })
})
