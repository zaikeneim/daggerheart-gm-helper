import { create } from 'zustand'

/**
 * Salvataggio automatico su file (File System Access API, Chrome ed Edge): il GM sceglie un file
 * una volta, l'app vi riscrive il backup completo a ogni «Nuova sessione» e a richiesta. Il
 * riferimento al file resta in IndexedDB; dopo un riavvio il browser chiede di nuovo il permesso.
 */

type Permission = 'granted' | 'denied' | 'prompt'

/** La parte del FileSystemFileHandle che serve qui (i permessi non sono ancora in lib.dom) */
export interface AutosaveHandle {
  name: string
  queryPermission?: (opts: { mode: 'readwrite' }) => Promise<Permission>
  requestPermission?: (opts: { mode: 'readwrite' }) => Promise<Permission>
  createWritable: () => Promise<{ write: (data: string | Blob) => Promise<void>; close: () => Promise<void> }>
}

export interface AutosaveDeps {
  loadHandle: () => Promise<AutosaveHandle | null>
  saveHandle: (handle: AutosaveHandle | null) => Promise<void>
  /** JSON del backup completo */
  backupJson: () => Promise<string>
  onSaved: () => void
  now: () => number
}

export type AutosaveResult = 'saved' | 'no-file' | 'needs-permission' | 'denied' | 'error'

export const useAutosave = create<{ fileName: string | null; lastSavedAt: number | null; needsPermission: boolean; lastError: string | null }>(() => ({
  fileName: null,
  lastSavedAt: null,
  needsPermission: false,
  lastError: null,
}))

export function autosaveSupported(): boolean {
  return typeof window !== 'undefined' && 'showSaveFilePicker' in window
}

/** Scrive il backup nel file scelto. Con interactive (un clic del GM) può chiedere il permesso */
export async function autosaveNow(deps: AutosaveDeps, interactive: boolean): Promise<AutosaveResult> {
  const handle = await deps.loadHandle()
  if (!handle) return 'no-file'
  useAutosave.setState({ fileName: handle.name })
  let permission: Permission = (await handle.queryPermission?.({ mode: 'readwrite' })) ?? 'granted'
  if (permission === 'prompt' && interactive) permission = (await handle.requestPermission?.({ mode: 'readwrite' })) ?? 'denied'
  if (permission !== 'granted') {
    useAutosave.setState({ needsPermission: true })
    return permission === 'prompt' ? 'needs-permission' : 'denied'
  }
  try {
    const json = await deps.backupJson()
    const writable = await handle.createWritable()
    await writable.write(json)
    await writable.close()
    useAutosave.setState({ lastSavedAt: deps.now(), needsPermission: false, lastError: null })
    deps.onSaved()
    return 'saved'
  } catch (e) {
    useAutosave.setState({ lastError: e instanceof Error ? e.message : String(e) })
    return 'error'
  }
}

/** Il GM sceglie (o cambia) il file; il primo salvataggio parte subito */
export async function chooseAutosaveFile(deps: AutosaveDeps, suggestedName: string): Promise<AutosaveResult> {
  const picker = (window as unknown as { showSaveFilePicker: (o: unknown) => Promise<AutosaveHandle> }).showSaveFilePicker
  let handle: AutosaveHandle
  try {
    handle = await picker({ suggestedName, types: [{ description: 'Backup di Cuore della Tavola', accept: { 'application/json': ['.json'] } }] })
  } catch {
    return 'no-file' // scelta annullata
  }
  await deps.saveHandle(handle)
  useAutosave.setState({ fileName: handle.name, needsPermission: false })
  return autosaveNow(deps, true)
}

export async function stopAutosave(deps: AutosaveDeps): Promise<void> {
  await deps.saveHandle(null)
  useAutosave.setState({ fileName: null, lastSavedAt: null, needsPermission: false, lastError: null })
}

/** Stato all'avvio: quale file, e se serve di nuovo il permesso */
export async function loadAutosaveStatus(deps: AutosaveDeps): Promise<void> {
  const handle = await deps.loadHandle().catch(() => null)
  if (!handle) return
  const permission = (await handle.queryPermission?.({ mode: 'readwrite' }).catch(() => 'prompt' as const)) ?? 'granted'
  useAutosave.setState({ fileName: handle.name, needsPermission: permission !== 'granted' })
}
