import type { LogEntry } from '../types.ts'
import { DYNAMIC_ADVANCE, type RollOutcome } from './constants.ts'
import { GUARANTEED_PROJECT_TICKS } from './variants.ts'

export type RestKind = 'short' | 'long' | 'extended'

export const MAX_SHORT_RESTS = 3

/** Inizi delle voci di diario scritte dal riposo: servono a contare i riposi brevi */
export const REST_LOG = {
  short: 'Riposo breve',
  long: 'Riposo lungo',
  extended: 'Interludio esteso',
  interrupted: 'Riposo breve interrotto',
} as const

/** Riposi brevi (con benefici) fatti dopo l'ultimo riposo lungo o interludio esteso */
export function shortRestsSinceLong(log: LogEntry[]): number {
  let n = 0
  // addLog inserisce in testa: il diario è dal più recente al più vecchio.
  for (let i = 0; i < log.length; i++) {
    const e = log[i]
    if (e.kind !== 'rest') continue
    if (e.text.startsWith(REST_LOG.long) || e.text.startsWith(REST_LOG.extended)) break
    if (e.text.startsWith(REST_LOG.interrupted)) continue
    if (e.text.startsWith(REST_LOG.short)) n++
  }
  return n
}

/** Interludio esteso: 1d6 Paura per ogni PG */
export function extendedFear(pcCount: number, rng: () => number = Math.random): { rolls: number[]; total: number } {
  const rolls = Array.from({ length: pcCount }, () => Math.floor(rng() * 6) + 1)
  return { rolls, total: rolls.reduce((a, b) => a + b, 0) }
}

/** Avanzamento di un progetto: "auto" = una tacca per ogni mossa, altrimenti secondo l'esito del tiro */
export function projectTicks(outcome: RollOutcome | 'auto', guaranteed: boolean): number {
  if (outcome === 'auto') return 1
  return guaranteed ? GUARANTEED_PROJECT_TICKS[outcome] : DYNAMIC_ADVANCE.progress[outcome]
}
