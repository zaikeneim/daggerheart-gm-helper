import type { AutosaveHandle } from './autosaveFile.ts'

/**
 * Riferimento al file del salvataggio automatico: IndexedDB conserva i FileSystemFileHandle.
 * Database a parte, così la pulizia dell'archivio dei file non lo vede.
 */
const DB = 'daggerheart-gm-helper-impostazioni'
const STORE = 'valori'
const KEY = 'autosave-file'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export async function loadAutosaveHandle(): Promise<AutosaveHandle | null> {
  return ((await run('readonly', (s) => s.get(KEY))) as AutosaveHandle | undefined) ?? null
}

export async function saveAutosaveHandle(handle: AutosaveHandle | null): Promise<void> {
  if (handle) await run('readwrite', (s) => s.put(handle, KEY))
  else await run('readwrite', (s) => s.delete(KEY))
}
