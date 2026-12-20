// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useStore } from '../../store/useStore.ts'
import { putBlob } from '../../storage/blobStore.ts'
import { DiaryImport } from './DiaryImport.tsx'

vi.mock('../../storage/blobStore.ts', () => ({ putBlob: vi.fn(async () => undefined), deleteBlob: vi.fn(async () => undefined), getBlob: vi.fn(async () => null) }))

/** Diario inventato in Markdown. */
const DIARY = '## Sessione 2 — Il faro\nTesto inventato della seconda sessione.\n\n## Sessione 3\nTesto inventato della terza.'
beforeEach(() => { useStore.getState().resetAll(); vi.mocked(putBlob).mockClear() })
afterEach(() => cleanup())

it('crea una voce per sessione, nelle note private, con il file originale allegato alla prima', async () => {
  const user = userEvent.setup(), onImported = vi.fn()
  render(<DiaryImport onClose={() => {}} onImported={onImported} initialFile={new File([DIARY], 'diario.md')} />)
  expect(await screen.findByDisplayValue('Il faro')).toBeTruthy()
  await user.clear(screen.getByRole('textbox', { name: 'Titolo della voce 2' }))
  await user.type(screen.getByRole('textbox', { name: 'Titolo della voce 2' }), 'Ritorno a casa')
  await user.click(screen.getByRole('button', { name: 'Importa 2 voci' }))
  await waitFor(() => expect(onImported).toHaveBeenCalled())
  const history = [...useStore.getState().campaign.history].sort((a, b) => a.session - b.session)
  expect(history.map((h) => [h.session, h.title, h.gmNotes, h.playerRecap])).toEqual([
    [2, 'Il faro', 'Testo inventato della seconda sessione.', ''],
    [3, 'Ritorno a casa', 'Testo inventato della terza.', ''],
  ])
  expect(history[0].attachments?.[0]).toMatchObject({ name: 'diario.md' }); expect(history[1].attachments ?? []).toEqual([])
  expect(putBlob).toHaveBeenCalledTimes(1)
})

it('aggiunge il testo al recap di una voce esistente, senza allegato se non richiesto', async () => {
  const user = userEvent.setup()
  const id = useStore.getState().addCampaignHistoryEntry({ session: 1, title: 'Prima sessione inventata', playerRecap: 'Recap esistente.', gmNotes: '' })
  render(<DiaryImport onClose={() => {}} initialFile={new File(['Solo testo inventato.'], 'appunti.txt')} />)
  expect(await screen.findByDisplayValue('Solo testo inventato.')).toBeTruthy()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Dove va il testo' }), 'playerRecap')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Destinazione del diario' }), 'existing')
  await user.click(screen.getByRole('checkbox', { name: 'Conserva il file originale come allegato privato' }))
  await user.click(screen.getByRole('button', { name: 'Aggiungi alla voce' }))
  await waitFor(() => expect(useStore.getState().campaign.history.find((h) => h.id === id)?.playerRecap).toBe('Recap esistente.\n\nSolo testo inventato.'))
  expect(useStore.getState().campaign.history).toHaveLength(1)
  expect(putBlob).not.toHaveBeenCalled()
})

it('un documento non leggibile mostra il motivo e non crea voci', async () => {
  render(<DiaryImport onClose={() => {}} initialFile={new File(['x'], 'vecchio.doc')} />)
  expect((await screen.findByRole('alert')).textContent).toContain('.docx')
  expect(useStore.getState().campaign.history).toEqual([])
})
