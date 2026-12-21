import type { Campaign } from '../types.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { rollDie, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export const REVELATION_COLUMNS = [t('Posizione del segreto'), t('Alleato potente'), t('Chiave per la vittoria 1'), t('Chiave per la vittoria 2'), t('Luogo dello scontro finale')] as const
export interface RevelationsState {
  version: 1
  revision: number
  dice: number[]
  /** Indici dei cinque dadi, non i loro valori: due 3 sono due dadi distinti. */
  assignments: number[] | null
  outcomes: string[]
  reason: string
}
export type RevelationsRequest =
  | { mode: 'roll'; confirmed: boolean; table?: number[]; reason?: string }
  | { mode: 'assign'; confirmed: boolean; assignments: number[]; outcomes: string[]; reason?: string }

export const revelationsAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['reign-of-the-weredragon']
const five = (value: unknown): value is number[] => Array.isArray(value) && value.length === 5
const permutation = (value: unknown): value is number[] => five(value) && value.every((n) => Number.isSafeInteger(n) && n >= 0 && n < 5) && new Set(value).size === 5

export function revelationsProblem(value: unknown): string | null {
  if (!value || typeof value !== 'object') return t('Lettura non valida: ripristina una copia valida.')
  const s = value as RevelationsState
  if (s.version !== 1 || !Number.isSafeInteger(s.revision) || s.revision < 1 || !five(s.dice) || !s.dice.every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 6)
    || !Array.isArray(s.outcomes) || s.outcomes.length !== 5 || s.outcomes.some((s) => typeof s !== 'string' || s.length > 1000)
    || typeof s.reason !== 'string' || s.reason.length > 500 || (s.assignments !== null && (!permutation(s.assignments) || s.outcomes.some((s) => !s.trim())))
    || (s.assignments === null && s.outcomes.some(Boolean))) return t('Lettura incoerente: ripristina una copia valida prima di modificarla.')
  return null
}

/** HF IT pp. 146–147: cinque d6 collettivi, un dado per colonna; contenuti scelti dal manuale locale o dal GM. */
export function resolveRevelations(campaign: Campaign, request: RevelationsRequest, rng: Rng = Math.random): { state?: RevelationsState; note?: string; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (!revelationsAvailable(campaign)) return fail(t('Le Rivelazioni richiedono il modello Il Regno del Drago Mannaro.'))
  const previous = campaign.revelations
  if (previous !== undefined) {
    const invalid = revelationsProblem(previous)
    if (invalid) return fail(invalid)
    if (!Number.isSafeInteger(previous.revision + 1)) return fail(t('Revisione della lettura non rappresentabile.'))
  }
  if (request.confirmed !== true) return fail(t('Conferma il momento della lettura e le scelte del tavolo.'))
  if (request.reason !== undefined && (typeof request.reason !== 'string' || request.reason.length > 500)) return fail(t('Motivazione GM non valida, massimo 500 caratteri.'))
  const reason = request.reason?.trim() ?? ''
  const revision = (previous?.revision ?? 0) + 1
  if (request.mode === 'roll') {
    if (previous && !reason) return fail(t('Una nuova lettura sostituisce quella conservata: indica la motivazione del GM.'))
    if (request.table !== undefined && (!five(request.table) || !request.table.every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 6))) return fail(t('Servono esattamente cinque d6 interi, da 1 a 6.'))
    const dice = request.table ? [...request.table] : Array.from({ length: 5 }, () => rollDie(6, rng))
    const state: RevelationsState = { version: 1, revision, dice, assignments: null, outcomes: ['', '', '', '', ''], reason }
    const invalid = revelationsProblem(state)
    return invalid ? fail(invalid) : { state, note: t('Rivelazioni dell’Astromante: cinque d6 conservati, in attesa di assegnazione.') }
  }
  if (request.mode !== 'assign' || !previous) return fail(t('Conserva prima i cinque d6 della lettura.'))
  if (!permutation(request.assignments)) return fail(t('Assegna ciascuno dei cinque dadi a una sola colonna, senza ripeterlo.'))
  if (!Array.isArray(request.outcomes) || request.outcomes.length !== 5 || request.outcomes.some((s) => typeof s !== 'string' || !s.trim() || s.length > 1000)) return fail(t('Indica un esito per ogni colonna, massimo 1000 caratteri ciascuno.'))
  if (previous.assignments && !reason) return fail(t('La lettura è già assegnata: una rettifica richiede la motivazione del GM.'))
  const outcomes = request.outcomes.map((s) => s.trim())
  if (JSON.stringify([previous.assignments, previous.outcomes]) === JSON.stringify([request.assignments, outcomes])) return fail(t('Queste assegnazioni ed esiti sono già conservati.'))
  return { state: { ...previous, revision, assignments: [...request.assignments], outcomes, reason }, note: previous.assignments ? t('Rivelazioni dell’Astromante: rettifica GM conservata, senza altri dadi.') : t('Rivelazioni dell’Astromante: cinque assegnazioni ed esiti conservati.') }
}
