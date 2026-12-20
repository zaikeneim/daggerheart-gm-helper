/** Biblioteca audio: caricare file (restano in IndexedDB), ricaricarli, cancellarli, trovare quelli mancanti */
import { deleteBlob, listBlobKeys, putBlob } from '../storage/blobStore.ts'
import { requestPersistOnce } from '../storage/storageInfo.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { AudioTrack } from '../types.ts'
import { guessKind, guessTags, isAudioFile, trackName } from './atmosphere.ts'
import { stopAll, togglePreview, useAudio } from './engine.ts'
import { notify } from '../components/ui/dialogStore.ts'

/** Durata letta dai metadati del file; undefined se il browser non ci riesce in fretta */
export function readDuration(file: Blob, timeoutMs = 4000): Promise<number | undefined> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const el = document.createElement('audio')
    const url = URL.createObjectURL(file)
    const done = (value: number | undefined) => {
      clearTimeout(timer)
      el.removeAttribute('src')
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = setTimeout(() => done(undefined), timeoutMs)
    el.preload = 'metadata'
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? el.duration : undefined)
    el.onerror = () => done(undefined)
    el.src = url
  })
}

/** Lettura dei metadati, sostituibile nei test (happy-dom non decodifica l'audio) */
export const audioMeta = { readDuration }

/** Carica i file audio nella biblioteca; gli altri tornano tra gli scartati */
export async function importAudioFiles(files: File[]): Promise<{ added: AudioTrack[]; skipped: string[] }> {
  const added: AudioTrack[] = []
  const skipped: string[] = []
  for (const file of files) {
    if (!isAudioFile(file.name, file.type)) {
      skipped.push(file.name)
      continue
    }
    const id = uid('audio')
    const duration = await audioMeta.readDuration(file)
    const kind = guessKind(file.name, duration)
    try {
      await putBlob(`audio:${id}`, file)
    } catch {
      skipped.push(file.name)
      continue
    }
    added.push({
      id,
      name: trackName(file.name),
      kind,
      tags: guessTags(file.name),
      volume: 0.8,
      loop: kind === 'ambient',
      ...(duration ? { duration } : {}),
      size: file.size,
      mime: file.type || 'audio/*',
      blobKey: `audio:${id}`,
      ...(kind === 'effect' ? { pad: true } : {}),
      addedAt: Date.now(),
    })
  }
  if (added.length) {
    useStore.getState().addAudioTracks(added)
    void requestPersistOnce()
  }
  return { added, skipped }
}

/** Carica file audio con un messaggio sul risultato */
export async function addAudioFiles(files: File[]): Promise<AudioTrack[]> {
  if (!files.length) return []
  const { added, skipped } = await importAudioFiles(files)
  if (added.length) notify(added.length === 1 ? `«${added[0].name}» aggiunto alla biblioteca.` : `${added.length} tracce aggiunte alla biblioteca.`, { kind: 'success' })
  if (skipped.length) notify(`Non sono file audio leggibili: ${skipped.join(', ')}`, { kind: 'warning' })
  return added
}

/** Sostituisce il file di una traccia (dopo un ripristino su un altro browser, o una versione migliore) */
export async function replaceAudioFile(track: AudioTrack, file: File): Promise<boolean> {
  if (!isAudioFile(file.name, file.type)) return false
  await putBlob(track.blobKey, file)
  const duration = await audioMeta.readDuration(file)
  useStore.getState().updateAudioTrack(track.id, { size: file.size, mime: file.type || track.mime, ...(duration ? { duration } : {}) })
  return true
}

/** Toglie la traccia e il suo file; se sta suonando, si ferma */
export async function deleteAudioTrack(track: AudioTrack): Promise<void> {
  const s = useAudio.getState()
  if (s.previewId === track.id) await togglePreview(track.id)
  if (s.musicId === track.id || s.ambientIds.includes(track.id)) stopAll()
  useStore.getState().removeAudioTrack(track.id)
  await deleteBlob(track.blobKey).catch(() => undefined)
}

/** Chiavi delle tracce il cui file non c'è (backup ripristinato su un altro browser) */
export async function missingAudioKeys(tracks: AudioTrack[]): Promise<Set<string>> {
  if (!tracks.length) return new Set()
  const present = new Set(await listBlobKeys().catch(() => [] as string[]))
  return new Set(tracks.map((t) => t.blobKey).filter((k) => !present.has(k)))
}
