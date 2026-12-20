// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PdfImport } from './PdfImport.tsx'
import { useStore } from '../store/useStore.ts'
import { blankAdversary } from '../store/factories.ts'
const { importFromPdf } = vi.hoisted(() => ({ importFromPdf: vi.fn() }))
vi.mock('../import/pdfImport.ts', () => ({ importFromPdf }))
// la finestra sulla lingua del file ha i suoi test: qui il GM prosegue
const { confirmFileLang } = vi.hoisted(() => ({ confirmFileLang: vi.fn(async () => true) }))
vi.mock('./fileLanguage.ts', () => ({ confirmFileLang }))
const incoming = () => ({ adversaries: [{ ...blankAdversary(), id: 'imp-adv-new', name: 'Avversario inventato EN', source: 'import' }], environments: [], weapons: [], armors: [], domainCards: [], loot: [], campaignFrames: [], beastforms: [], lang: 'en', srd: false, warnings: [], ranges: {}, maps: [], index: null })
beforeEach(() => { useStore.getState().resetAll(); importFromPdf.mockResolvedValue(incoming()) })
afterEach(cleanup)
it('richiede conferma esplicita del confronto IT/EN e conserva le altre fonti', async () => {
  const other = { ...blankAdversary(), id: 'imp~altro~adv', name: 'Altro libro', source: 'import' as const }, custom = { ...blankAdversary(), id: 'custom-x', name: 'Originale inventato' }
  useStore.setState({ adversaries: [{ ...blankAdversary(), id: 'imp-adv-old', name: 'Vecchio inventato IT', source: 'import' }, other, custom], sourceEditions: { core: { bookId: 'core', fileName: 'Vecchio.pdf', lang: 'it', edition: '1.2', publicationDate: '', importedAt: 1, kind: 'book' } } })
  const user = userEvent.setup()
  render(<PdfImport initialFile={new File(['inventato'], 'Manuale Base Inventato.pdf', { type: 'application/pdf' })} />)
  await screen.findByRole('table', { name: 'Confronto del compendio' })
  const apply = screen.getByRole('button', { name: 'Aggiungi al compendio' })
  expect((apply as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(/Presente: IT, edizione 1.2. In arrivo: EN/)).toBeTruthy()
  await user.type(screen.getByLabelText('Edizione/versione dichiarata (facoltativa)'), 'Versione di prova')
  await user.click(screen.getByLabelText('Ho verificato lingua, edizione e sostituzioni di questa fonte'))
  await user.click(apply)
  await waitFor(() => expect(useStore.getState().sourceEditions?.core.lang).toBe('en'))
  expect(confirmFileLang).toHaveBeenCalledWith('en', expect.objectContaining({ pdf: true }))
  expect(useStore.getState().sourceEditions?.core.edition).toBe('Versione di prova')
  expect(useStore.getState().adversaries.map((a) => a.id).sort()).toEqual(['custom-x', 'imp-adv-new', 'imp~altro~adv'].sort())
  expect(useStore.getState().exportBackup().sourceEditions?.core.lang).toBe('en')
})
it('cambiare il compendio invalida la conferma e non sovrascrive il nuovo stato', async () => {
  useStore.setState({ adversaries: [{ ...blankAdversary(), id: 'imp-adv-old', name: 'Inventato', source: 'import' }] })
  const user = userEvent.setup()
  render(<PdfImport initialFile={new File(['inventato'], 'Manuale Base Inventato.pdf', { type: 'application/pdf' })} />)
  const confirm = await screen.findByLabelText('Ho verificato lingua, edizione e sostituzioni di questa fonte')
  await user.click(confirm)
  act(() => useStore.getState().upsertAdversary({ ...blankAdversary(), id: 'custom-later', name: 'Nuovo inventato' }))
  expect((confirm as HTMLInputElement).checked).toBe(false)
  expect((screen.getByRole('button', { name: 'Aggiungi al compendio' }) as HTMLButtonElement).disabled).toBe(true)
  expect(useStore.getState().adversaries.some((a) => a.id === 'custom-later')).toBe(true)
})
