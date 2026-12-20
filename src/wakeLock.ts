/**
 * Schermo sempre acceso (Screen Wake Lock): una preferenza di questo dispositivo, valida per la
 * finestra del GM e per quella dei giocatori. Il browser rilascia il blocco quando la scheda va in
 * secondo piano: lo si richiede di nuovo quando torna visibile.
 */
import { useEffect } from 'react'
import { create } from 'zustand'

export const WAKE_LOCK_KEY = 'cuore-della-tavola:schermo-acceso'

export const wakeLockSupported = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator

function readPref(): boolean {
  try {
    return localStorage.getItem(WAKE_LOCK_KEY) === '1'
  } catch {
    return false
  }
}

export const useWakeLockPref = create<{ enabled: boolean }>(() => ({ enabled: readPref() }))

export function setWakeLockPref(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(WAKE_LOCK_KEY, '1')
    else localStorage.removeItem(WAKE_LOCK_KEY)
  } catch {
    // senza localStorage vale solo per questa visita
  }
  useWakeLockPref.setState({ enabled })
}

/** Tiene lo schermo acceso finché la preferenza è attiva (la finestra dei giocatori la segue) */
export function useWakeLock(): void {
  const enabled = useWakeLockPref((s) => s.enabled)
  useEffect(() => {
    // un'altra finestra (GM o giocatori) ha cambiato la preferenza
    const onStorage = (e: StorageEvent) => e.key === WAKE_LOCK_KEY && useWakeLockPref.setState({ enabled: e.newValue === '1' })
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => {
    if (!enabled || !wakeLockSupported()) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (cancelled) void next.release()
        else sentinel = next
      } catch {
        // batteria scarica o permesso negato: lo schermo segue le impostazioni del sistema
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', acquire)
      void sentinel?.release().catch(() => undefined)
    }
  }, [enabled])
}
