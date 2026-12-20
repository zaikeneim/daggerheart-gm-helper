import { afterEach, expect, it, vi } from 'vitest'
import { setAppLangForTests } from '../i18n/i18n.ts'
import { confirmFileLang } from './fileLanguage.ts'

const { confirmDialog } = vi.hoisted(() => ({ confirmDialog: vi.fn(async () => false) }))
vi.mock('./ui/dialogStore.ts', () => ({ confirmDialog }))
afterEach(() => { setAppLangForTests('it'); confirmDialog.mockClear() })

it('stessa lingua o lingua non riconosciuta: nessuna domanda', async () => {
  expect(await confirmFileLang('it', { keeps: 'x' })).toBe(true)
  expect(await confirmFileLang(null, { keeps: 'x' })).toBe(true)
  expect(await confirmFileLang(undefined, { pdf: true, keeps: 'x' })).toBe(true)
  expect(confirmDialog).not.toHaveBeenCalled()
})

it('lingua diversa: chiede nella lingua dell’app e rispetta la risposta', async () => {
  expect(await confirmFileLang('en', { pdf: true, keeps: 'i testi restano.' })).toBe(false)
  expect(confirmDialog).toHaveBeenCalledWith({ title: 'Il PDF è in inglese', message: 'L’app è in italiano: i testi restano. Proseguire con l’import?', confirmLabel: 'Prosegui' })
  setAppLangForTests('en')
  confirmDialog.mockResolvedValueOnce(true)
  expect(await confirmFileLang('it', { keeps: 'the text stays.' })).toBe(true)
  expect(confirmDialog).toHaveBeenLastCalledWith({ title: 'The file is in Italian', message: 'The app is in English: the text stays. Continue with the import?', confirmLabel: 'Continue' })
})
