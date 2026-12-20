// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DialogHost } from './DialogHost.tsx'
import { confirmDialog, notify, promptDialog, useDialogs } from './dialogStore.ts'

afterEach(() => {
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
  vi.useRealTimers()
})

describe('dialoghi dell’app', () => {
  it('la conferma risponde true con il pulsante di conferma', async () => {
    const user = userEvent.setup()
    render(<DialogHost />)
    let answer: Promise<boolean> = Promise.resolve(false)
    act(() => {
      answer = confirmDialog({ title: 'Cancellare tutto?', confirmLabel: 'Cancella', danger: true })
    })
    expect(screen.getByRole('alertdialog', { name: 'Cancellare tutto?' })).toBeTruthy()
    // azione distruttiva: il focus parte da «Annulla»
    expect(document.activeElement?.textContent).toBe('Annulla')
    await user.click(screen.getByRole('button', { name: 'Cancella' }))
    await expect(answer).resolves.toBe(true)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('Annulla ed Esc rispondono false', async () => {
    const user = userEvent.setup()
    render(<DialogHost />)
    let first: Promise<boolean> = Promise.resolve(true)
    act(() => {
      first = confirmDialog({ title: 'Primo?' })
    })
    await user.click(screen.getByRole('button', { name: 'Annulla' }))
    await expect(first).resolves.toBe(false)

    let second: Promise<boolean> = Promise.resolve(true)
    act(() => {
      second = confirmDialog({ title: 'Secondo?' })
    })
    await user.keyboard('{Escape}')
    await expect(second).resolves.toBe(false)
  })

  it('un nuovo dialogo annulla quello ancora aperto', async () => {
    render(<DialogHost />)
    let first: Promise<boolean> = Promise.resolve(true)
    act(() => {
      first = confirmDialog({ title: 'Primo?' })
      void confirmDialog({ title: 'Secondo?' })
    })
    await expect(first).resolves.toBe(false)
    expect(screen.getByRole('alertdialog', { name: 'Secondo?' })).toBeTruthy()
  })

  it('la richiesta di testo restituisce il valore scritto', async () => {
    const user = userEvent.setup()
    render(<DialogHost />)
    let answer: Promise<string | null> = Promise.resolve(null)
    act(() => {
      answer = promptDialog({ title: 'Duplica la campagna', label: 'Nome', defaultValue: 'Campagna (copia)' })
    })
    const input = screen.getByRole('textbox', { name: 'Nome' })
    await user.clear(input)
    await user.type(input, 'Seconda campagna{Enter}')
    await expect(answer).resolves.toBe('Seconda campagna')
  })

  it('le notifiche compaiono e spariscono da sole', () => {
    vi.useFakeTimers()
    render(<DialogHost />)
    act(() => {
      notify('Backup esportato', { kind: 'success', duration: 1000 })
    })
    expect(screen.getByRole('status').textContent).toContain('Backup esportato')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.queryByText('Backup esportato')).toBeNull()
  })

  it('gli errori usano role="alert" e l’azione chiude la notifica', async () => {
    const user = userEvent.setup()
    const run = vi.fn()
    render(<DialogHost />)
    act(() => {
      notify('Spazio esaurito', { kind: 'error', action: { label: 'Apri Dati', run }, duration: 0 })
    })
    expect(screen.getByRole('alert').textContent).toContain('Spazio esaurito')
    await user.click(screen.getByRole('button', { name: 'Apri Dati' }))
    expect(run).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
