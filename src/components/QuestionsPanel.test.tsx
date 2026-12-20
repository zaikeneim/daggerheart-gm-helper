// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { QuestionContext } from '../rules/questions.ts'
import { useStore } from '../store/useStore.ts'
import { copyText } from '../utils.ts'
import { QuestionsPanel } from './QuestionsPanel.tsx'
import { useQuestionContext } from './questionContext.ts'

vi.mock('./questionContext.ts', () => ({ useQuestionContext: vi.fn() }))
vi.mock('../utils.ts', async (importOriginal) => ({ ...await importOriginal<typeof import('../utils.ts')>(), copyText: vi.fn() }))

const context: QuestionContext = {
  pcs: ['Aria', 'Bram'].map((name, i) => ({ id: String(i), name, classId: 'bard', className: 'Bardo', ancestry: 'Elfo', community: 'Erudita', hooks: [], experiences: [] })),
  places: [], cast: [], factions: [], adversaries: [],
}

beforeEach(() => {
  useStore.getState().resetAll()
  vi.mocked(useQuestionContext).mockReturnValue(context)
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks() })

it('sceglie tra domande ai giocatori e battute del PG, conservando gli interlocutori in copia e diario', async () => {
  const user = userEvent.setup()
  render(<QuestionsPanel defaultMoment="legami" />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Chi pone la domanda sui legami' }), '0')
  await user.click(screen.getByRole('button', { name: 'Domande' }))
  expect((screen.getByRole('combobox', { name: 'Voce delle domande sui legami' }) as HTMLSelectElement).value).toBe('players')
  expect(screen.getAllByText('Giocatore di Aria al giocatore di Bram:')).toHaveLength(6)
  await user.click(screen.getByRole('button', { name: 'Copia tutte' }))
  expect(vi.mocked(copyText).mock.lastCall?.[0]).toContain('Giocatore di Aria al giocatore di Bram: Quale promessa ha fatto il tuo personaggio al mio')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Voce delle domande sui legami' }), 'character')
  expect(screen.getAllByText('Aria a Bram:')).toHaveLength(6)
  await user.click(screen.getAllByRole('button', { name: 'Segna nel diario' })[0])
  expect(useStore.getState().log.at(-1)?.text).toContain('Aria a Bram: Quale promessa mi hai fatto')
})

it('non propone interlocutori inventati quando manca un secondo PG', () => {
  vi.mocked(useQuestionContext).mockReturnValue({ ...context, pcs: [context.pcs[0]] })
  render(<QuestionsPanel defaultMoment="legami" compact />)
  expect((screen.getByRole('button', { name: 'Domande' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText('Aggiungi almeno due PG per generare domande sui legami.')).toBeDefined()
})

it('mostra la scelta della voce soltanto nei Legami', async () => {
  const user = userEvent.setup()
  render(<QuestionsPanel />)
  expect(screen.queryByRole('combobox', { name: 'Voce delle domande sui legami' })).toBeNull()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Momento della partita' }), 'legami')
  expect(screen.getByRole('combobox', { name: 'Voce delle domande sui legami' })).toBeDefined()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Momento della partita' }), 'passato')
  expect(screen.queryByRole('combobox', { name: 'Voce delle domande sui legami' })).toBeNull()
})
