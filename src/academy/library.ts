import { changedUnits, flagOutdated, newAcademy } from './learning.ts'
import type { AcademyState, SourceVersion } from './model.ts'
import type { LocalDocument } from './sources.ts'

const DB = 'daggerheart-academy'
const STORE = 'records'
const STATE = 'academy'

async function transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, set: (value: T) => void, fail: (error: unknown) => void) => void): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      let value: T
      let problem: unknown
      const fail = (error: unknown) => {
        problem = error
        tx.abort()
      }
      tx.oncomplete = () => resolve(value)
      tx.onabort = () => reject(problem ?? tx.error ?? Error('Salvataggio Academy annullato.'))
      try { work(tx.objectStore(STORE), (result) => { value = result }, fail) }
      catch (error) { fail(error) }
    })
  } finally { db.close() }
}

function loaded(value: unknown): AcademyState {
  if (value === undefined) return newAcademy()
  if ((value as AcademyState)?.schema !== 1) throw Error('Versione dell’archivio Academy non supportata.')
  return value as AcademyState
}

export function readAcademy(): Promise<AcademyState> {
  return transaction('readonly', (store, set, fail) => {
    const req = store.get(STATE)
    req.onsuccess = () => {
      try { set(loaded(req.result)) } catch (error) { fail(error) }
    }
  })
}

export function writeAcademy(change: (state: AcademyState) => void): Promise<AcademyState> {
  return transaction('readwrite', (store, set, fail) => {
    const req = store.get(STATE)
    req.onsuccess = () => {
      try {
        const state = loaded(req.result)
        change(state)
        store.put(state, STATE)
        set(state)
      } catch (error) { fail(error) }
    }
  })
}

export function readDocument(hash: string): Promise<LocalDocument | undefined> {
  return transaction('readonly', (store, set) => {
    const req = store.get(`document:${hash}`)
    req.onsuccess = () => set(req.result as LocalDocument | undefined)
  })
}

export function saveDocument(source: SourceVersion, document: LocalDocument, previousHash?: string): Promise<AcademyState> {
  return transaction('readwrite', (store, set, fail) => {
    const req = store.get(STATE)
    req.onsuccess = () => {
      try {
        const state = loaded(req.result)
        if (state.sources.some((existing) => existing.hash === source.hash)) throw Error('Questi stessi byte sono già nella libreria.')
        const previous = state.sources.findLast((existing) => existing.id === source.id)
        if (previous?.hash !== previousHash) throw Error('La fonte è cambiata in un’altra finestra. Riapri la versione corrente.')
        if (previous && (previous.edition !== source.edition || previous.language !== source.language || previous.kind !== source.kind)) {
          throw Error('Edizione, lingua e tipo diversi richiedono una nuova fonte.')
        }
        const save = () => {
          state.sources.push(source)
          store.put(document, `document:${source.hash}`)
          store.put(state, STATE)
          set(state)
        }
        if (!previous) { save(); return }
        const request = store.get(`document:${previous.hash}`)
        request.onsuccess = () => {
          try {
            const prior = request.result as LocalDocument | undefined
            if (!prior) throw Error('Versione precedente assente. Importa il documento come nuova fonte.')
            flagOutdated(state.contents, source, changedUnits(prior.units, document.units))
            save()
          } catch (error) { fail(error) }
        }
      } catch (error) { fail(error) }
    }
  })
}

export function deleteSource(id: string): Promise<AcademyState> {
  return transaction('readwrite', (store, set, fail) => {
    const req = store.get(STATE)
    req.onsuccess = () => {
      try {
        const state = loaded(req.result)
        for (const source of state.sources.filter((version) => version.id === id)) store.delete(`document:${source.hash}`)
        state.sources = state.sources.filter((source) => source.id !== id)
        for (const revision of state.contents) {
          if (!revision.entry.refs.some((ref) => ref.source === id)) continue
          if (revision.status === 'pubblicato') revision.status = 'obsoleto'
          if (revision.status === 'validato') revision.status = 'in-revisione'
        }
        store.put(state, STATE)
        set(state)
      } catch (error) { fail(error) }
    }
  })
}
