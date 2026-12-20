// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { classBackgroundQuestions } from '../../rules/background.ts'
import * as bookStorage from '../../storage/bookIndex.ts'
import { newPc, useStore } from '../../store/useStore.ts'
import { PartyView } from '../../views/PartyView.tsx'
import { PcExportModal } from './PcExportModal.tsx'
import { PcPrintSheet } from './PcPrintSheet.tsx'

const book = { lang: 'it' as const, title: 'Manuale di prova', pages: [
  { page: 1, label: '1', section: 'Classi › Bardo', text: 'DOMANDE SUL BACKGROUND\n• Quale porto ricordi?\n• Quale canto cerchi?\nLEGAMI' },
  { page: 2, label: '2', section: 'Classi › Druido', text: 'DOMANDE SUL BACKGROUND\n• Quale bosco custodisci?\nLEGAMI' },
] }

beforeEach(() => {
  useStore.getState().resetAll()
  vi.spyOn(bookStorage, 'loadBookIndex').mockResolvedValue(book)
  const question = classBackgroundQuestions('bard', book)[0]
  useStore.setState({ pcs: [{
    ...newPc(), id: 'pc-pdf', name: 'Lume', classId: 'bard', subclass: 'Trovatore', level: 5,
    multiclass: { classId: 'druid', subclass: 'Custode degli Elementi', spellcastTrait: 'instinct' },
    hooks: 'AGGANCIO_PRIVATO_DEL_GM', notes: 'NOTA_PRIVATA_DEL_GM',
    background: [
      { ...question, question: 'Quale porto vuoi ritrovare?', answer: 'Il porto di Vetro.', edited: true },
      { id: 'manual-personal', classId: 'bard', kind: 'background', question: 'Quale casa ricordi?', answer: 'La casa sulla collina.' },
    ],
  }] })
  window.location.hash = '#/pg/pc-pdf/storia'
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('include nel PDF dedicato le risposte oltre la duecentesima', () => {
  const pc = { ...useStore.getState().pcs[0], background: Array.from({ length: 201 }, (_,i) => ({ id: `manual-${i}`, classId: 'bard' as const, question: `Domanda inventata ${i + 1}`, answer: `Risposta completa ${i + 1}` })) }
  render(<PcPrintSheet pcs={[pc]} options={{ blank: false, cardText: false, includeNotes: false, backgroundOnly: true }} extras={{ cards: [], portraits: {}, book: null }} />)
  const printed = document.querySelector('.pc-print')?.textContent ?? ''
  expect(printed).toContain('Risposta completa 201')
  expect(printed).not.toContain('NOTA_PRIVATA_DEL_GM')
})

it('il comando PDF del background include domande, risposte, multiclasse e domande ancora vuote', async () => {
  const user = userEvent.setup()
  let printed = ''
  vi.stubGlobal('print', () => { printed = document.querySelector('.pc-print')?.textContent ?? '' })
  render(<PartyView />)
  await user.click(screen.getByRole('button', { name: 'Esporta background in PDF…' }))
  expect((screen.getByRole('radio', { name: 'Stampa o PDF' }) as HTMLInputElement).checked).toBe(true)
  expect((screen.getByRole('checkbox', { name: 'Solo domande e risposte di background' }) as HTMLInputElement).checked).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Stampa' }))
  await vi.waitFor(() => expect(printed).toContain('Il porto di Vetro.'))
  for (const value of ['Lume', 'Quale porto vuoi ritrovare?', 'Quale canto cerchi?', 'Quale bosco custodisci?', 'Quale casa ricordi?', 'La casa sulla collina.', 'Risposta:']) expect(printed).toContain(value)
  for (const value of ['AGGANCIO_PRIVATO_DEL_GM', 'NOTA_PRIVATA_DEL_GM', 'Evasione', 'Punti Ferita']) expect(printed).not.toContain(value)
})

it('la scheda PDF può includere il background escludendo le note del GM, oppure ometterlo separatamente', async () => {
  const user = userEvent.setup()
  let printed = ''
  vi.stubGlobal('print', () => { printed = document.querySelector('.pc-print')?.textContent ?? '' })
  render(<PcExportModal initial={['pc-pdf']} initialFormat="print" onClose={() => undefined} />)
  await user.click(screen.getByRole('checkbox', { name: 'Includi agganci e note' }))
  await user.click(screen.getByRole('button', { name: 'Stampa' }))
  await vi.waitFor(() => expect(printed).toContain('Il porto di Vetro.'))
  expect(printed).toContain('Evasione')
  expect(printed).not.toContain('NOTA_PRIVATA_DEL_GM')
  expect(printed).not.toContain('AGGANCIO_PRIVATO_DEL_GM')
  await user.click(screen.getByRole('checkbox', { name: 'Includi domande e risposte di background' }))
  await user.click(screen.getByRole('button', { name: 'Stampa' }))
  await vi.waitFor(() => expect(printed).not.toContain('Il porto di Vetro.'))
  expect(printed).toContain('Evasione')
})

it('il PDF rispetta le domande rimosse e mantiene i testi modificati', () => {
  const original = useStore.getState().pcs[0]
  const hidden = classBackgroundQuestions('bard', book)[1]
  const pc = { ...original, background: [...original.background!, { ...hidden, question: '', answer: '', omitted: true }] }
  render(<PcPrintSheet pcs={[pc]} options={{ blank: false, cardText: false, includeNotes: false, backgroundOnly: true }} extras={{ cards: [], portraits: {}, book }} />)
  const text = document.querySelector('.pc-print')?.textContent ?? ''
  expect(text).toContain('Quale porto vuoi ritrovare?')
  expect(text).not.toContain('Quale canto cerchi?')
  expect(text).toContain('Quale bosco custodisci?')
})
