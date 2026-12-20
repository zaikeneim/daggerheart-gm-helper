// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Modal } from './common.tsx'
import { DialogHost } from './ui/DialogHost.tsx'
import { useDialogs } from './ui/dialogStore.ts'

afterEach(() => {
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
})

function Harness({ dirty, nested, autoFocus }: { dirty?: boolean; nested?: boolean; autoFocus?: boolean }) {
  const [open, setOpen] = useState(false)
  const [inner, setInner] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Apri</button>
      {open && (
        <Modal title="Prova" onClose={() => setOpen(false)} dirty={dirty}>
          <input aria-label="Campo" autoFocus={autoFocus} />
          {nested && <button onClick={() => setInner(true)}>Dettagli</button>}
          {inner && (
            <Modal title="Interna" onClose={() => setInner(false)}>
              <p>Contenuto</p>
            </Modal>
          )}
        </Modal>
      )}
      <DialogHost />
    </>
  )
}

describe('Modal', () => {
  it('è una finestra modale con titolo e porta il focus dentro di sé', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Apri' }))
    const dialog = screen.getByRole('dialog', { name: 'Prova' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(dialog)
  })

  it('Esc chiude e il focus torna al pulsante che l’aveva aperta', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Apri' })
    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('rispetta un campo con autoFocus e alla chiusura dalla conferma torna comunque a chi l’ha aperta', async () => {
    const user = userEvent.setup()
    render(<Harness dirty autoFocus />)
    const opener = screen.getByRole('button', { name: 'Apri' })
    await user.click(opener)
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Campo' }))
    await user.keyboard('{Escape}')
    await user.click(await screen.findByRole('button', { name: 'Chiudi senza salvare' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('il Tab resta dentro la finestra', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Apri' }))
    const dialog = screen.getByRole('dialog')
    for (let i = 0; i < 4; i++) {
      await user.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
  })

  it('senza modifiche il clic sullo sfondo chiude', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Apri' }))
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('con modifiche non salvate lo sfondo non chiude ed Esc chiede conferma', async () => {
    const user = userEvent.setup()
    render(<Harness dirty />)
    await user.click(screen.getByRole('button', { name: 'Apri' }))
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!)
    expect(screen.getByRole('dialog', { name: 'Prova' })).toBeTruthy()

    await user.keyboard('{Escape}')
    expect(screen.getByRole('alertdialog', { name: 'Chiudere senza salvare?' })).toBeTruthy()
    // Esc sulla conferma annulla solo la conferma
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Prova' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Chiudi' }))
    await user.click(await screen.findByRole('button', { name: 'Chiudi senza salvare' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('con due finestre aperte Esc chiude solo quella sopra', async () => {
    const user = userEvent.setup()
    render(<Harness nested />)
    await user.click(screen.getByRole('button', { name: 'Apri' }))
    await user.click(screen.getByRole('button', { name: 'Dettagli' }))
    expect(screen.getByRole('dialog', { name: 'Interna' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Interna' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Prova' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dettagli' }))
  })
})
