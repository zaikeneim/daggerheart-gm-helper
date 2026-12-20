// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { startAtmosphereDirector } from '../audio/director.ts'
import { setAudioElementFactory, stopAll, useAudio } from '../audio/engine.ts'
import { audioMeta } from '../audio/library.ts'
import { DialogHost } from '../components/ui/DialogHost.tsx'
import { useDialogs } from '../components/ui/dialogStore.ts'
import { useStore } from '../store/useStore.ts'
import { AtmosphereView } from './AtmosphereView.tsx'

const { blobs, played } = vi.hoisted(() => ({ blobs: new Map<string, Blob>(), played: [] as string[] }))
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

/** Elemento audio finto: registra cosa parte, senza decodificare nulla */
function fakeAudio(): HTMLAudioElement {
  const el = {
    src: '',
    loop: false,
    preload: '',
    volume: 1,
    duration: Number.NaN,
    currentTime: 0,
    play: vi.fn(async () => {
      played.push(el.src)
    }),
    pause: vi.fn(),
    addEventListener: vi.fn(),
    removeAttribute: vi.fn(),
  }
  return el as unknown as HTMLAudioElement
}

beforeAll(() => {
  setAudioElementFactory(fakeAudio)
  audioMeta.readDuration = async () => 180
})
beforeEach(() => {
  blobs.clear()
  played.length = 0
  useStore.getState().resetAll()
  window.location.hash = '#/atmosfera/biblioteca'
})
afterEach(() => {
  act(() => stopAll(0))
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
})

const view = () =>
  render(
    <>
      <AtmosphereView />
      <DialogHost />
    </>,
  )

describe('Atmosfera', () => {
  it('carica i file, crea le atmosfere d’esempio, ne avvia una e la ferma', async () => {
    const user = userEvent.setup()
    view()
    await user.upload(await screen.findByLabelText('File audio da caricare'), [
      new File(['a'], 'Taverna_allegra.mp3', { type: 'audio/mpeg' }),
      new File(['b'], 'pioggia sul tetto.ogg', { type: 'audio/ogg' }),
    ])
    const list = await screen.findByRole('list', { name: 'Tracce' })
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2))
    const tracks = useStore.getState().audioTracks
    expect(tracks.map((t) => [t.name, t.kind, t.tags])).toEqual([
      ['Taverna allegra', 'music', ['taverna']],
      ['Pioggia sul tetto', 'ambient', []],
    ])
    expect(blobs.size).toBe(2)

    await user.click(screen.getByRole('button', { name: 'Atmosfere' }))
    await user.click(screen.getByRole('button', { name: /Aggiungi quelle d’esempio/ }))
    // le atmosfere senza brani con la loro etichetta non si possono avviare
    expect(screen.getByRole('button', { name: 'Avvia «Boss»' })).toHaveProperty('disabled', true)
    await user.click(screen.getByRole('button', { name: 'Avvia «Taverna di notte»' }))
    await waitFor(() => expect(useAudio.getState().musicId).toBe(tracks[0].id))
    expect(played).toHaveLength(1)
    expect(await screen.findByText('Brano: Taverna allegra')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Ferma «Taverna di notte»' }))
    expect(useAudio.getState()).toMatchObject({ moodId: null, musicId: null })
  })

  it('un’atmosfera con un ambiente e il volume generale', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/atmosfera'
    useStore.getState().addAudioTracks([
      { id: 'rain', name: 'Pioggia', kind: 'ambient', tags: [], volume: 1, loop: true, size: 1, mime: 'audio/ogg', blobKey: 'audio:rain', addedAt: 0 },
    ])
    blobs.set('audio:rain', new Blob(['x']))
    view()
    await user.click(screen.getByRole('button', { name: 'Nuova atmosfera' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Nome'), 'Notte di pioggia')
    await user.click(within(dialog).getByRole('button', { name: 'Aggiungi un ambiente' }))
    await user.click(within(dialog).getByRole('button', { name: 'Salva' }))
    await user.click(screen.getByRole('button', { name: 'Avvia «Notte di pioggia»' }))
    await waitFor(() => expect(useAudio.getState().ambientIds).toEqual(['rain']))
    await user.click(screen.getByRole('button', { name: 'Silenzio' }))
    expect(useAudio.getState().muted).toBe(true)
  })

  it('un file mancante (backup su un altro browser) viene segnalato', async () => {
    useStore.getState().addAudioTracks([
      { id: 'lost', name: 'Tema perduto', kind: 'music', tags: [], volume: 1, loop: false, size: 1, mime: 'audio/ogg', blobKey: 'audio:lost', addedAt: 0 },
    ])
    view()
    expect(await screen.findByText(/1 traccia non ha il file|Una traccia non ha il file/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ricarica il file' })).toBeTruthy()
  })

  it('un audio bloccato dal browser o un errore imprevisto si vedono anche nella biblioteca', async () => {
    const user = userEvent.setup()
    useStore.getState().addAudioTracks([
      { id: 'song', name: 'Canto', kind: 'music', tags: [], volume: 1, loop: false, size: 1, mime: 'audio/mpeg', blobKey: 'audio:song', addedAt: 0 },
    ])
    blobs.set('audio:song', new Blob(['x']))
    // il browser rifiuta play(): come un sito con l'audio bloccato
    setAudioElementFactory(() => {
      const el = fakeAudio()
      el.play = vi.fn(async () => {
        throw new DOMException('blocked', 'NotAllowedError')
      })
      return el
    })
    try {
      view()
      await user.click(await screen.findByRole('button', { name: 'Prova «Canto»' }))
      expect(await screen.findByText(/blocca l’audio di questo sito/)).toBeTruthy()

      // un errore qualunque non resta muto nella console
      setAudioElementFactory(() => {
        throw new Error('rotto')
      })
      await user.click(screen.getByRole('button', { name: 'Ferma la prova di «Canto»' }))
      await user.click(screen.getByRole('button', { name: 'Prova «Canto»' }))
      expect(await screen.findByText(/L’audio non è partito \(Error: rotto\)/)).toBeTruthy()
    } finally {
      setAudioElementFactory(fakeAudio)
    }
  })

  it('automatismi: lo scontro avvia la sua atmosfera e alla fine torna il silenzio', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/atmosfera/automatismi'
    const s = useStore.getState()
    s.addAudioTracks([{ id: 'drums', name: 'Tamburi', kind: 'music', tags: ['scontro'], volume: 1, loop: true, size: 1, mime: 'audio/ogg', blobKey: 'audio:drums', addedAt: 0 }])
    blobs.set('audio:drums', new Blob(['x']))
    s.saveMood({ id: 'fight', name: 'Battaglia', musicIds: [], musicTag: 'scontro', musicVolume: 1, ambients: [], links: [] })
    const stop = startAtmosphereDirector()
    try {
      view()
      await user.click(await screen.findByRole('checkbox', { name: 'Scontro' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Atmosfera degli scontri' }), 'fight')
      act(() => useStore.getState().startCombat('Imboscata', [], null))
      await waitFor(() => expect(useAudio.getState()).toMatchObject({ moodId: 'fight', musicId: 'drums' }))
      act(() => useStore.getState().endCombat())
      await waitFor(() => expect(useAudio.getState().moodId).toBeNull())
    } finally {
      stop()
    }
  })
})
