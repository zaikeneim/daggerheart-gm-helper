// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newPc } from '../../store/core.ts'
import { useStore } from '../../store/useStore.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import { classBackgroundQuestions } from '../../rules/background.ts'
import { BackgroundPanel } from './BackgroundPanel.tsx'
import { PcPrintSheet } from './PcPrintSheet.tsx'

vi.mock('../../storage/useBookIndex.ts', () => ({ useBookIndex: vi.fn() }))
const book = { lang: 'it' as const, title: 'Guida inventata', pages: [
  { page: 1, label: '1', section: 'Classi › Bardo', text: 'DOMANDE SUL BACKGROUND\n• Quale porto cerchi?\nLEGAMI\n• Quale promessa ci siamo fatti?' },
  { page: 2, label: '2', section: 'Classi › Druido', text: 'DOMANDE SUL BACKGROUND\n• Quale bosco proteggi?\nLEGAMI\n• Perché viaggiamo insieme?' },
] }
function Editor() {
  const pc = useStore((s) => s.pcs.find((p) => p.id === 'p')!)
  return <BackgroundPanel pc={pc} onChange={(patch) => useStore.setState((s) => ({ pcs: s.pcs.map((p) => p.id === 'p' ? { ...p, ...patch } : p) }))} />
}
beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Lume', classId: 'bard', hooks: 'Aggancio libero' }, { ...newPc(), id: 'q', name: 'Nube' }] })
  vi.mocked(useBookIndex).mockReturnValue(book)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('sceglie un altro PG, salva voce e risposte e mantiene il Legame dopo rinomina/eliminazione', async () => {
  const user = userEvent.setup(), view = render(<Editor />)
  const recipient = screen.getByRole('combobox', { name: 'Destinatario 1 · Legami · Bardo' })
  expect(within(recipient).queryByRole('option', { name: 'Lume' })).toBeNull()
  await user.selectOptions(recipient, 'q')
  await user.type(screen.getByRole('textbox', { name: 'Risposta 1 · Legami · Bardo' }), 'Ritrovare il faro insieme.')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Voce 1 · Legami · Bardo' }), 'character')
  expect(screen.getByText('Lume dice a Nube:', { exact: true })).toBeTruthy()
  await act(async () => useStore.setState((s) => ({ pcs: s.pcs.map((p) => p.id === 'q' ? { ...p, name: 'Nube rinominata' } : p) })))
  expect(screen.getByText('Lume dice a Nube rinominata:', { exact: true })).toBeTruthy()
  await act(async () => useStore.setState((s) => ({ pcs: s.pcs.filter((p) => p.id !== 'q') })))
  expect(screen.getByText('Lume dice a Nube (PG non più presente):', { exact: true })).toBeTruthy()
  vi.mocked(useBookIndex).mockReturnValue(null); view.rerender(<Editor />)
  expect(screen.getByRole('textbox', { name: 'Risposta 1 · Legami · Bardo' })).toHaveProperty('value', 'Ritrovare il faro insieme.')
  expect(useStore.getState().pcs[0].background?.[0]).toMatchObject({ kind: 'bond', targetId: 'q', targetName: 'Nube', voice: 'character' })
  expect(useStore.getState().pcs[0].hooks).toBe('Aggancio libero')
})

it('rimuove i Legami ufficiali senza ripristinarli alla ricarica o rimuovere le domande di background', async () => {
  const user = userEvent.setup(), view = render(<Editor />)
  await user.click(screen.getByRole('button', { name: 'Rimuovi domanda 1 · Legami · Bardo' }))
  expect(screen.queryByRole('textbox', { name: 'Domanda 1 · Legami · Bardo' })).toBeNull()
  expect(screen.getByRole('textbox', { name: 'Domanda 1 · Bardo' })).toBeTruthy()
  view.unmount(); render(<Editor />)
  expect(screen.queryByRole('textbox', { name: 'Domanda 1 · Legami · Bardo' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ripristina domande rimosse · Legami · Bardo' }))
  expect(screen.getByRole('textbox', { name: 'Domanda 1 · Legami · Bardo' })).toHaveProperty('value', 'Quale promessa ci siamo fatti?')
})

it('mantiene modificabili i Legami di una classe precedente e quelli della multiclasse', async () => {
  const first = { ...classBackgroundQuestions('bard', book, 'bond')[0], answer: 'Promessa conservata', targetId: 'q', targetName: 'Nube' }
  useStore.setState((s) => ({ pcs: s.pcs.map((p) => p.id === 'p' ? { ...p, background: [first], classId: 'druid' } : p) }))
  render(<Editor />)
  expect(screen.getByRole('textbox', { name: 'Risposta 1 · Legami · Bardo' })).toHaveProperty('value', 'Promessa conservata')
  expect(screen.getByRole('textbox', { name: 'Domanda 1 · Legami · Druido' })).toHaveProperty('value', 'Perché viaggiamo insieme?')
  await act(async () => useStore.setState((s) => ({ pcs: s.pcs.map((p) => p.id === 'p' ? { ...p, classId: 'bard', multiclass: { classId: 'druid', subclass: '', spellcastTrait: 'instinct' } } : p) })))
  expect(screen.getByText('Legami · Druido · multiclasse', { exact: true })).toBeTruthy()
})

it('PDF dedicato include Legami, voce, destinatario corrente e risposte, senza note del GM', () => {
  const pc = { ...useStore.getState().pcs[0], notes: 'NOTA_GM', background: [
    { ...classBackgroundQuestions('bard', book, 'bond')[0], answer: 'Risposta del Legame', targetId: 'q', targetName: 'Nube' },
    { id: 'manual-bond', classId: 'druid' as const, kind: 'bond' as const, question: 'Quale ponte ricordi?', answer: 'Il ponte di vetro', voice: 'character' as const, targetId: 'gone', targetName: 'Compagno lontano' },
  ] }
  render(<PcPrintSheet pcs={[pc]} options={{ blank: false, cardText: false, includeNotes: false, backgroundOnly: true }} extras={{ cards: [], portraits: {}, book: null, pcs: [{ id: 'q', name: 'Nube rinominata' }] }} />)
  const text = document.querySelector('.pc-print')!.textContent!
  expect(text).toContain('Legami · Bardo')
  expect(text).toContain('giocatore di Nube rinominata')
  expect(text).toContain('Risposta del Legame')
  expect(text).toContain('Lume dice a Compagno lontano (PG non più presente):')
  expect(text).toContain('Il ponte di vetro')
  expect(text).not.toContain('NOTA_GM')
})
