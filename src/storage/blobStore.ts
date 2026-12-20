/**
 * Archivio locale per le immagini (mappe) in IndexedDB: localStorage è troppo
 * piccolo per le immagini, e i dati restano comunque solo su questo browser.
 */

const DB_NAME = 'daggerheart-gm-helper-files'
const STORE = 'blobs'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export function putBlob(key: string, blob: Blob): Promise<IDBValidKey> {
  return run('readwrite', (s) => s.put(blob, key))
}

export function getBlob(key: string): Promise<Blob | undefined> {
  return run('readonly', (s) => s.get(key) as IDBRequest<Blob | undefined>)
}

export function deleteBlob(key: string): Promise<undefined> {
  return run('readwrite', (s) => s.delete(key) as IDBRequest<undefined>)
}

/** Elenca le chiavi senza leggere i Blob (utile per backup e manutenzione). */
export function listBlobKeys(): Promise<string[]> {
  return run('readonly', (s) => s.getAllKeys() as IDBRequest<string[]>).then((keys) => keys.map(String))
}

export async function blobSize(key: string): Promise<number> {
  return (await getBlob(key))?.size ?? 0
}
