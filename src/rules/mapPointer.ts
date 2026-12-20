import type { MapPointer, PlayerScreenSettings } from '../types.ts'

export const MAP_POINTER_MS = 5_000
/** Nessuna immagine viene rivelata implicitamente; gli overlay nascondono la mappa. */
export function canPointAtMap(settings: PlayerScreenSettings, mapKey: string | null): boolean {
  return !!mapKey && settings.image === 'map' && !settings.blackout && !settings.rollRequest && !settings.deathMove
}
export function makeMapPointer(settings: PlayerScreenSettings, mapKey: string | null, x: number, y: number, id: string, now: number): MapPointer | null {
  if (!canPointAtMap(settings, mapKey) || !id || !Number.isFinite(now) || ![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) return null
  return { id, mapKey: mapKey!, x, y, expiresAt: now + MAP_POINTER_MS }
}
/** Verifica anche dati ripristinati o corrotti: niente indicatori permanenti o su altre mappe. */
export function visibleMapPointer(settings: PlayerScreenSettings, mapKey: string | null, now: number): MapPointer | null {
  const p = settings.mapPointer
  if (!canPointAtMap(settings, mapKey) || !p || typeof p.id !== 'string' || !p.id || p.mapKey !== mapKey || !Number.isFinite(now) || ![p.x, p.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 100) || !Number.isFinite(p.expiresAt) || p.expiresAt <= now || p.expiresAt > now + MAP_POINTER_MS) return null
  return p
}
