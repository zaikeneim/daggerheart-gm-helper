// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { classBackgroundQuestions } from '../../rules/background.ts'
import { newCustomClass, setCustomClasses } from '../../rules/classes.ts'
import { useBookIndex } from '../../storage/useBookIndex.ts'
import { newPc, useStore } from '../../store/useStore.ts'
import { PartyView } from '../../views/PartyView.tsx'
import { PcPrintSheet } from './PcPrintSheet.tsx'
import { CustomClassLibrary } from '../CustomClassEditor.tsx'

vi.mock('../../storage/useBookIndex.ts', () => ({ useBookIndex: vi.fn() }))
const book = { lang: 'it' as const, title: 'Prova', pages: [{ page: 1, label: '1', section: 'Classi › Bardo', text: 'DOMANDE SUL BACKGROUND\n• Quale isola hai visitato?\nLEGAMI' }] }

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'pc-background', name: 'Lume', classId: 'bard', hooks: 'Aggancio esistente', notes: 'Nota esistente' }] })
  window.location.hash = '#/pg/pc-background/storia'
  vi.mocked(useBookIndex).mockReturnValue(book)
})
afterEach(() => { cleanup(); setCustomClasses([]); vi.restoreAllMocks() })

it('conserva la risposta 201 quando si modifica una domanda e si riapre la scheda', async () => {
  vi.mocked(useBookIndex).mockReturnValue(null)
  const pc = useStore.getState().pcs[0]
  useStore.setState({ pcs: [{ ...pc, background: Array.from({ length: 201 }, (_,i) => ({ id: `manual-${i}`, classId: 'bard', question: `Domanda ${i + 1}`, answer: `Risposta ${i + 1}` })) }] })
  const user = userEvent.setup()
  const view = render(<PartyView />)
  expect((screen.getByLabelText('Risposta 201 · Bardo') as HTMLTextAreaElement).value).toBe('Risposta 201')
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), ' aggiornata')
  expect(useStore.getState().pcs[0].background).toHaveLength(201)
  expect(useStore.getState().pcs[0].background?.at(-1)?.answer).toBe('Risposta 201')
  view.unmount()
  render(<PartyView />)
  expect((screen.getByLabelText('Risposta 201 · Bardo') as HTMLTextAreaElement).value).toBe('Risposta 201')
})

it('compila la domanda della classe senza modificare agganci e note, anche dopo un cambio classe', async () => {
  const user = userEvent.setup()
  render(<PartyView />)
  expect(screen.getByText(/Quale isola hai visitato/)).toBeTruthy()
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), 'L’isola di Vetro.')
  expect(useStore.getState().pcs[0]).toMatchObject({ hooks: 'Aggancio esistente', notes: 'Nota esistente', background: [{ answer: 'L’isola di Vetro.' }] })
  act(() => { useStore.getState().updatePc('pc-background', { classId: 'druid' }) })
  expect(screen.queryByLabelText('Risposta 1 · Bardo')).toBeNull()
  act(() => { useStore.getState().updatePc('pc-background', { classId: 'bard' }) })
  expect((screen.getByLabelText('Risposta 1 · Bardo') as HTMLTextAreaElement).value).toBe('L’isola di Vetro.')
})

it('senza manuale aggiunge domande libere e mantiene ordine e risposte durante la modifica', async () => {
  vi.mocked(useBookIndex).mockReturnValue(null)
  const user = userEvent.setup()
  render(<PartyView />)
  const add = screen.getByRole('button', { name: 'Aggiungi una domanda · Bardo' })
  await user.click(add)
  await user.type(screen.getByLabelText('Domanda 1 · Bardo'), 'Quale promessa custodisci?')
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), 'Proteggere il faro.')
  await user.click(add)
  await user.type(screen.getByLabelText('Domanda 2 · Bardo'), 'Dove sei nato?')
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), ' Sempre.')
  expect(useStore.getState().pcs[0].background?.map((entry) => entry.question)).toEqual(['Quale promessa custodisci?', 'Dove sei nato?'])
  await user.click(screen.getByRole('button', { name: 'Rimuovi domanda 2 · Bardo' }))
  expect(useStore.getState().pcs[0].background).toHaveLength(1)
})

it('la multiclasse propone domande della casa e conserva le risposte se il manuale viene rimosso', async () => {
  const custom = { ...newCustomClass(), name: 'Custode inventato', backgroundQuestions: ['Quale stella segui?'] }
  useStore.getState().upsertClass(custom)
  useStore.getState().updatePc('pc-background', { multiclass: { classId: custom.id, subclass: '', spellcastTrait: '' } })
  const user = userEvent.setup()
  const view = render(<PartyView />)
  expect(screen.getByText('Quale stella segui?', { exact: false })).toBeTruthy()
  await user.type(screen.getByLabelText('Risposta 1 · Custode inventato'), 'La stella di Nube.')
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), 'Isola inventata.')
  vi.mocked(useBookIndex).mockReturnValue(null)
  view.rerender(<PartyView />)
  expect(screen.getByText(/Quale isola hai visitato/)).toBeTruthy()
  expect(useStore.getState().pcs[0].background?.map((entry) => entry.answer)).toEqual(['La stella di Nube.', 'Isola inventata.'])
})

it('la stampa include il background soltanto quando sono incluse le note', () => {
  const pc = { ...useStore.getState().pcs[0], background: [{ ...classBackgroundQuestions('bard', book)[0], answer: 'Risposta da stampare.' }] }
  const options = { blank: false, cardText: false, includeNotes: true }
  const view = render(<PcPrintSheet pcs={[pc]} options={options} />)
  expect(within(document.querySelector('.pc-print') as HTMLElement).getByText('Risposta da stampare.')).toBeTruthy()
  view.rerender(<PcPrintSheet pcs={[pc]} options={{ ...options, includeNotes: false }} />)
  expect(screen.queryByText('Risposta da stampare.')).toBeNull()
})

it('l’editor della classe salva domande separate che compaiono nella storia del PG', async () => {
  const user = userEvent.setup()
  const view = render(<CustomClassLibrary />)
  await user.click(screen.getByRole('button', { name: '+ Nuova classe' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('Nome', { exact: true }), 'Custode di prova')
  await user.type(dialog.getByLabelText('Domande di background (una per riga)'), 'Quale stella segui?\nQuale faro cerchi?')
  await user.click(dialog.getByRole('button', { name: 'Salva' }))
  const custom = useStore.getState().customClasses[0]
  expect(custom.backgroundQuestions).toEqual(['Quale stella segui?', 'Quale faro cerchi?'])
  act(() => { useStore.getState().updatePc('pc-background', { classId: custom.id }) })
  view.unmount()
  render(<PartyView />)
  expect(screen.getByText(/Quale stella segui/)).toBeTruthy()
  expect(screen.getByText(/Quale faro cerchi/)).toBeTruthy()
})

it('modifica e rimuove domande del manuale senza farle ricomparire al caricamento successivo', async () => {
  const user = userEvent.setup()
  const view = render(<PartyView />)
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), 'Risposta da conservare.')
  await user.clear(screen.getByLabelText('Domanda 1 · Bardo'))
  await user.type(screen.getByLabelText('Domanda 1 · Bardo'), 'Quale approdo cerchi?')
  expect((screen.getByLabelText('Domanda 1 · Bardo') as HTMLTextAreaElement).value).toBe('Quale approdo cerchi?')
  expect(useStore.getState().pcs[0].background?.[0]).toMatchObject({ source: 'import', edited: true, answer: 'Risposta da conservare.' })
  await user.click(screen.getByRole('button', { name: 'Rimuovi domanda 1 · Bardo' }))
  view.unmount()
  render(<PartyView />)
  expect(screen.queryByLabelText('Domanda 1 · Bardo')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ripristina domande rimosse · Bardo' }))
  expect((screen.getByLabelText('Domanda 1 · Bardo') as HTMLTextAreaElement).value).toBe('Quale isola hai visitato?')
})

it('mostra proposte prima di salvarle e mantiene le risposte durante una nuova generazione', async () => {
  vi.mocked(useBookIndex).mockReturnValue(null)
  const user = userEvent.setup()
  render(<PartyView />)
  await user.click(screen.getByRole('button', { name: 'Genera domande · Bardo' }))
  expect(useStore.getState().pcs[0].background).toBeUndefined()
  await user.click(screen.getByRole('button', { name: 'Aggiungi proposta 1 · Bardo' }))
  await user.type(screen.getByLabelText('Risposta 1 · Bardo'), 'La mia risposta.')
  await user.click(screen.getByRole('button', { name: 'Genera domande · Bardo' }))
  expect((screen.getByLabelText('Risposta 1 · Bardo') as HTMLTextAreaElement).value).toBe('La mia risposta.')
  expect(useStore.getState().pcs[0].background).toHaveLength(1)
})

it('aggiunge, cambia e rimuove domande personali anche dopo un cambio di classe', async () => {
  const user = userEvent.setup()
  render(<PartyView />)
  await user.click(screen.getByRole('button', { name: 'Aggiungi una domanda · Background' }))
  await user.type(screen.getByLabelText('Domanda 1 · Background'), 'Dove torneresti?')
  await user.type(screen.getByLabelText('Risposta 1 · Background'), 'Al faro.')
  await user.click(screen.getByRole('button', { name: 'Genera domande · Background' }))
  expect(useStore.getState().pcs[0].background).toHaveLength(1)
  act(() => { useStore.getState().updatePc('pc-background', { classId: 'druid' }) })
  expect((screen.getByLabelText('Risposta 1 · Background') as HTMLTextAreaElement).value).toBe('Al faro.')
  await user.clear(screen.getByLabelText('Domanda 1 · Background'))
  await user.type(screen.getByLabelText('Domanda 1 · Background'), 'Quale faro cerchi?')
  await user.click(screen.getByRole('button', { name: 'Rimuovi domanda 1 · Background' }))
  expect(useStore.getState().pcs[0].background).toEqual([])
})
