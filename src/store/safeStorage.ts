import { create } from 'zustand'
import type { StateStorage } from 'zustand/middleware'

/** Esito dell'ultimo salvataggio nel browser: se lo spazio finisce, l'app lo dice */
export const useSaveStatus = create<{ failed: boolean }>(() => ({ failed: false }))

export function isQuotaError(e: unknown): boolean {
  if (!(e instanceof DOMException)) return false
  // Chrome e Safari usano il nome standard, Firefox il suo; i codici coprono i browser più vecchi
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014
}

/** localStorage per `persist`: con lo spazio esaurito segnala l'errore invece di interrompere l'azione */
export function guardedStorage(storage: Storage): StateStorage {
  return {
    getItem: (name) => storage.getItem(name),
    setItem: (name, value) => {
      try {
        storage.setItem(name, value)
        if (useSaveStatus.getState().failed) useSaveStatus.setState({ failed: false })
      } catch (e) {
        if (!isQuotaError(e)) throw e
        useSaveStatus.setState({ failed: true })
      }
    },
    removeItem: (name) => storage.removeItem(name),
  }
}

/** Caratteri occupati da una chiave di localStorage (il limite tipico è di circa 5 milioni) */
export function storedLength(key: string): number {
  try {
    return localStorage.getItem(key)?.length ?? 0
  } catch {
    return 0
  }
}
