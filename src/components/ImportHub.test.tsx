// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../data/adventureTemplate.ts'
import { buildSheetFile } from '../rules/pcSheet.ts'
import { newPc, useStore } from '../store/useStore.ts'
import { ImportButton, ImportHub } from './ImportHub.tsx'
import { requestImport } from './importRequest.ts'
import { DialogHost } from './ui/DialogHost.tsx'
import { useDialogs } from './ui/dialogStore.ts'

const { blobs, pdfSignature, importFromPdf, readPrintedCards } = vi.hoisted(() => ({
  blobs: new Map<string, Blob>(),
  pdfSignature: vi.fn(),
  // le letture dei PDF restano in corso: basta sapere che sono partite con il file giusto
  importFromPdf: vi.fn(() => new Promise(() => undefined)),
  readPrintedCards: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('../storage/blobStore.ts', () => ({
  putBlob: async (key: string, blob: Blob) => {
    blobs.set(key, blob)
    return key
  },
  getBlob: async (key: string) => blobs.get(key),
  deleteBlob: async (key: string) => {
    blobs.delete(key)
    return undefined
  },
  listBlobKeys: async () => [...blobs.keys()],
  blobSize: async (key: string) => blobs.get(key)?.size ?? 0,
}))
vi.mock('../import/adventure/pdf.ts', () => ({ pdfSignature }))
vi.mock('../import/pdfImport.ts', () => ({ importFromPdf }))
vi.mock('../import/printedCards.ts', async (original) => ({ ...(await original<typeof import('../import/printedCards.ts')>()), readPrintedCards }))

beforeEach(() => {
  blobs.clear()
  useStore.getState().resetAll()
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
})

const hub = () =>
  render(
    <>
      <ImportButton />
      <ImportHub />
      <DialogHost />
    </>,
  )
const json = (data: unknown, name: string) => new File([JSON.stringify(data)], name, { type: 'application/json' })

async function importFile(file: File) {
  const user = userEvent.setup()
  await user.upload(screen.getByLabelText('File da importare'), file)
  return user
}

describe('import unico', () => {
  it('un’avventura in Markdown apre l’import delle avventure con la bozza pronta', async () => {
    hub()
    await importFile(new File([ADVENTURE_TEMPLATE_MD], 'faro.md', { type: 'text/markdown' }))
    expect(await screen.findByDisplayValue('Il Faro Spento', {}, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Importa un’avventura' })).toBeTruthy()
  })

  it('una scheda apre l’import delle schede; poi si va ai Personaggi', async () => {
    hub()
    const sheet = buildSheetFile([{ ...newPc(), name: 'Aria Ventolesta' }], { mode: 'complete', clean: false, includeNotes: true })
    const user = await importFile(json(sheet, 'aria.dhpc.json'))
    const dialog = await screen.findByRole('dialog', { name: 'Importa schede' })
    await user.click(within(dialog).getByRole('button', { name: /^Importa/ }))
    await waitFor(() => expect(useStore.getState().pcs.map((p) => p.name)).toEqual(['Aria Ventolesta']))
    expect(window.location.hash).toBe(`#/pg/${useStore.getState().pcs[0].id}`)
  })

  it('da un backup chiede se ripristinarlo o prendere solo i personaggi', async () => {
    const { addPc, updatePc, exportBackup } = useStore.getState()
    updatePc(addPc(), { name: 'Bruno Pietrasecca' })
    const backup = exportBackup()
    useStore.getState().resetAll()
    hub()
    const user = await importFile(json(backup, 'daggerheart-gm.json'))
    expect(await screen.findByRole('dialog', { name: 'Cosa contiene il file?' })).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: 'Schede dei personaggi' }))
    await user.click(screen.getByRole('button', { name: 'Continua' }))
    expect(await screen.findByRole('dialog', { name: 'Importa schede' })).toBeTruthy()
    expect(screen.getByText(/Bruno Pietrasecca/)).toBeTruthy()
  })

  it('un diario delle sessioni apre il suo import già diviso in voci', async () => {
    hub()
    await importFile(new File(['## Sessione 3 — Sera al faro\nTesto inventato.\n\n## Sessione 4\nAltro testo inventato.'], 'diario.md', { type: 'text/markdown' }))
    expect(await screen.findByRole('dialog', { name: 'Importa il diario delle sessioni' })).toBeTruthy()
    expect(await screen.findByDisplayValue('Sera al faro')).toBeTruthy()
    expect(screen.getByDisplayValue('Sessione 4')).toBeTruthy()
  })

  it('i PDF del manuale e delle carte vanno ai loro import, con il file', async () => {
    hub()
    pdfSignature.mockResolvedValueOnce({ pages: 400, outline: ['Blocchi Statistiche degli Avversari'], sample: '' })
    const manual = new File(['%PDF'], 'manuale.pdf', { type: 'application/pdf' })
    await importFile(manual)
    expect(await screen.findByRole('dialog', { name: 'Importa il compendio dal manuale' })).toBeTruthy()
    await waitFor(() => expect(importFromPdf).toHaveBeenCalledWith(manual, expect.any(Function), true))
    cleanup()

    hub()
    pdfSignature.mockResolvedValueOnce({ pages: 30, outline: [], sample: 'Bardo DH MB 12/270' })
    const cards = new File(['%PDF'], 'carte.pdf', { type: 'application/pdf' })
    await importFile(cards)
    expect(await screen.findByRole('dialog', { name: 'Carte stampabili' })).toBeTruthy()
    await waitFor(() => expect(readPrintedCards).toHaveBeenCalledWith(cards, expect.any(Function), expect.any(Function)))
  })

  it('un’immagine: si sceglie se è la mappa o per i giocatori', async () => {
    hub()
    const user = await importFile(new File([new Uint8Array([137, 80, 78, 71])], 'porto.png', { type: 'image/png' }))
    await user.click(await screen.findByRole('radio', { name: 'Immagine per i giocatori' }))
    await user.click(screen.getByRole('button', { name: 'Continua' }))
    await waitFor(() => expect(useStore.getState().playerScreen.handoutKey).toMatch(/^handout:/))
    expect(blobs.has(useStore.getState().playerScreen.handoutKey!)).toBe(true)
  })

  it('trascinando un file compare il riquadro e al rilascio parte l’import', async () => {
    hub()
    const drag = (type: string, files: File[] = []) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files, dropEffect: 'none' } })
      act(() => {
        window.dispatchEvent(event)
      })
      return event
    }
    drag('dragenter')
    expect(document.querySelector('.drop-overlay')).toBeTruthy()
    const dropped = drag('drop', [new File([ADVENTURE_TEMPLATE_MD], 'faro.md')])
    expect(dropped.defaultPrevented).toBe(true)
    expect(document.querySelector('.drop-overlay')).toBeNull()
    expect(await screen.findByDisplayValue('Il Faro Spento', {}, { timeout: 5000 })).toBeTruthy()
  })

  it('un formato sconosciuto (per esempio trascinato) lo dice con una notifica', async () => {
    hub()
    act(() => requestImport(new File(['x'], 'archivio.zip', { type: '' })))
    await waitFor(() => expect(useDialogs.getState().notices.map((n) => n.text).join()).toContain('Formato non riconosciuto'))
  })
})
