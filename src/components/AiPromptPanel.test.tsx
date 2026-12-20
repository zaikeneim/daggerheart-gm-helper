// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { AiPromptPanel } from './AiPromptPanel.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

describe('spunti con l’AI dal catalogo', () => {
  it('si cerca uno spunto, si sceglie, e il testo da copiare contiene richiesta, dettagli e vincoli', async () => {
    const user = userEvent.setup()
    render(<AiPromptPanel />)
    expect(screen.getByRole('button', { name: /Dal catalogo \(\d{4} spunti\)/ }).getAttribute('aria-pressed')).toBe('true')
    await user.type(screen.getByRole('searchbox', { name: 'Cerca nel catalogo' }), 'taverna inquietante')
    await user.click(screen.getByRole('option', { name: /taverna affollata inquietante/ }))
    await user.type(screen.getByRole('textbox', { name: 'Dettagli della richiesta' }), 'a Porto Salmastro')
    const prompt = (screen.getByRole('textbox', { name: 'Testo da incollare nel chatbot' }) as HTMLTextAreaElement).value
    expect(prompt).toContain('Descrivi una taverna affollata (inquietante')
    expect(prompt).toContain('Dettagli dal GM: a Porto Salmastro')
    expect(prompt).toContain('## Vincoli')
  })

  it('la richiesta su misura resta disponibile', async () => {
    const user = userEvent.setup()
    render(<AiPromptPanel />)
    await user.click(screen.getByRole('button', { name: 'Richiesta su misura' }))
    expect(screen.getByRole('button', { name: 'PNG improvvisato' })).toBeTruthy()
    expect(screen.queryByRole('searchbox', { name: 'Cerca nel catalogo' })).toBeNull()
  })
})
