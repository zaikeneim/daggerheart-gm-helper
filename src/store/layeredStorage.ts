import type { PersistStorage, StorageValue } from 'zustand/middleware'
import { isQuotaError, useSaveStatus } from './safeStorage.ts'

/**
 * Salvataggio a strati: ogni campo dello stato in una chiave propria (`<nome>:<campo>`), riscritta
 * solo quando il campo cambia (confronto per riferimento). Un clic sulla Paura non riserializza
 * più il compendio (oltre un milione di caratteri con manuale e supplementi). La forma dello
 * stato non cambia; la vecchia chiave unica si legge ancora e si toglie alla prima scrittura.
 */

type Meta = { version: number; fields: string[] }

export const metaKey = (name: string) => `${name}:versione`
export const fieldKey = (name: string, field: string) => `${name}:${field}`

function readMeta(storage: Storage, name: string): Meta | null {
  try {
    const meta = JSON.parse(storage.getItem(metaKey(name)) ?? 'null') as Meta | null
    return meta && Array.isArray(meta.fields) ? meta : null
  } catch {
    return null
  }
}

/** Stato salvato: dagli strati o, prima della prima scrittura, dalla vecchia chiave unica */
export function readLayered<S>(storage: Storage, name: string): StorageValue<S> | null {
  const meta = readMeta(storage, name)
  if (!meta) {
    const legacy = storage.getItem(name)
    return legacy ? (JSON.parse(legacy) as StorageValue<S>) : null
  }
  const state: Record<string, unknown> = {}
  for (const field of meta.fields) {
    const raw = storage.getItem(fieldKey(name, field))
    if (raw !== null) state[field] = JSON.parse(raw)
  }
  return { state: state as S, version: meta.version }
}

export function createLayeredStorage<S>(getStorage: () => Storage): PersistStorage<S> | undefined {
  let storage: Storage
  try {
    storage = getStorage()
  } catch {
    // senza localStorage (test in Node) persist resta spento, come con createJSONStorage
    return undefined
  }
  // ultimo valore scritto per campo: se il riferimento non cambia, la chiave resta com'è
  const written = new Map<string, unknown>()
  let writtenMeta = ''

  const put = (key: string, value: string): boolean => {
    try {
      storage.setItem(key, value)
      return true
    } catch (e) {
      if (!isQuotaError(e)) throw e
      useSaveStatus.setState({ failed: true })
      return false
    }
  }

  return {
    getItem: (name) => {
      const value = readLayered<S>(storage, name)
      written.clear()
      writtenMeta = ''
      return value
    },
    setItem: (name, value) => {
      const state = value.state as Record<string, unknown>
      const fields = Object.keys(state)
      let ok = true
      for (const field of fields) {
        if (written.has(field) && written.get(field) === state[field]) continue
        if (state[field] === undefined) continue
        if (put(fieldKey(name, field), JSON.stringify(state[field]))) written.set(field, state[field])
        else ok = false
      }
      const meta = JSON.stringify({ version: value.version ?? 0, fields: fields.filter((f) => state[f] !== undefined) })
      if (meta !== writtenMeta) {
        // campi spariti dallo stato: via le loro chiavi
        for (const old of readMeta(storage, name)?.fields ?? []) if (!(old in state)) storage.removeItem(fieldKey(name, old))
        if (put(metaKey(name), meta)) writtenMeta = meta
        else ok = false
      }
      if (ok) {
        storage.removeItem(name)
        if (useSaveStatus.getState().failed) useSaveStatus.setState({ failed: false })
      }
    },
    removeItem: (name) => {
      for (const field of readMeta(storage, name)?.fields ?? []) storage.removeItem(fieldKey(name, field))
      storage.removeItem(metaKey(name))
      storage.removeItem(name)
      written.clear()
      writtenMeta = ''
    },
  }
}

/** Tutto lo stato salvato come un solo JSON (backup d'emergenza) */
export function readPersistedRaw(name: string, storage: Storage = localStorage): string {
  try {
    const value = readLayered(storage, name)
    return value ? JSON.stringify(value) : '{}'
  } catch {
    return storage.getItem(name) ?? '{}'
  }
}

/**
 * Solo i campi richiesti dello stato salvato, senza leggere né riserializzare il resto (compendio,
 * biblioteca…). Per le guardie che confrontano pochi campi a ogni gesto. Prima della prima scrittura
 * a strati (vecchia chiave unica) ricade sulla lettura completa. `null` se non esiste alcuno stato
 * salvato; lancia se un campo richiesto è illeggibile.
 */
export function readPersistedFields(name: string, fields: readonly string[], storage: Storage = localStorage): Record<string, unknown> | null {
  const meta = readMeta(storage, name)
  if (!meta) return readLayered<Record<string, unknown>>(storage, name)?.state ?? null
  const state: Record<string, unknown> = {}
  for (const field of fields) {
    if (!meta.fields.includes(field)) continue
    const raw = storage.getItem(fieldKey(name, field))
    if (raw !== null) state[field] = JSON.parse(raw)
  }
  return state
}

/** Caratteri occupati dallo stato salvato, strati compresi (il limite tipico è di circa 5 milioni) */
export function persistedLength(name: string, storage: Storage = localStorage): number {
  try {
    const meta = readMeta(storage, name)
    const keys = [name, metaKey(name), ...(meta?.fields ?? []).map((f) => fieldKey(name, f))]
    return keys.reduce((n, key) => n + (storage.getItem(key)?.length ?? 0), 0)
  } catch {
    return 0
  }
}

/** Una modifica salvata dall'app in un'altra finestra (evento "storage") */
export function isPersistKey(key: string | null, name: string): boolean {
  return key === name || !!key?.startsWith(`${name}:`)
}
