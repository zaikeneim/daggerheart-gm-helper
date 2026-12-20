import type { Countdown, PC } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Licantropia (Hope & Fear, Dark Heart of Andaluria): dopo il morso di un lupo mannaro, e solo se il
 * giocatore è d'accordo, un conto alla rovescia da 6 scende a ogni riposo in cui il PG non usa una
 * mossa di interludio per contrastarla. A zero il PG prende la trasformazione Licantropo.
 */

export const LYCANTHROPY_START = 6

export function lycanthropyName(pc: Pick<PC, 'name'>): string {
  return t('Licantropia di {part}', { part: pc.name.trim() || t('PG senza nome') })
}

/** I conti senza collegamento al PG vengono dai salvataggi in italiano: valgono il nome nella lingua attiva e quello italiano */
const isLycanthropyNameOf = (pc: Pick<PC, 'name'>, name: string): boolean =>
  name === lycanthropyName(pc) || name === `Licantropia di ${pc.name.trim() || 'PG senza nome'}`

export function lycanthropyCountdown(pc: Pick<PC, 'name'> & Partial<Pick<PC, 'id'>>): Omit<Countdown, 'id' | 'triggeredTimes'> {
  return {
    name: lycanthropyName(pc),
    start: LYCANTHROPY_START,
    current: LYCANTHROPY_START,
    mode: 'standard',
    kind: 'normal',
    longTerm: true,
    ...(pc.id ? { lycanthropyOwnerId: pc.id } : {}),
    trigger: t('{part} diventa Licantropo, con il consenso del giocatore.', { part: pc.name.trim() || 'Il PG' }),
    beats: {},
  }
}

/** Il conto della licantropia del PG, se è stato avviato */
export function lycanthropyOf(pc: Pick<PC, 'name'> & Partial<Pick<PC, 'id'>>, countdowns: Countdown[]): Countdown | undefined {
  const matches = countdowns.filter((c) => pc.id && c.lycanthropyOwnerId !== undefined ? c.lycanthropyOwnerId === pc.id : isLycanthropyNameOf(pc, c.name))
  return matches.length === 1 ? matches[0] : undefined
}

export interface LycanthropyRestResult {
  countdowns?: Countdown[]
  transformedIds?: string[]
  notes: string[]
  problem?: string
}

/** Dopo il preflight delle mosse: vale per ogni riposo concluso, senza usare la pausa persistente. */
export function resolveLycanthropyRest(
  pcs: Pick<PC, 'id' | 'name' | 'dead'>[],
  countdowns: Countdown[],
  restingIds: string[],
  moves: Record<string, readonly { key: string }[]>,
): LycanthropyRestResult {
  const fail = (problem: string): LycanthropyRestResult => ({ notes: [], problem })
  if (!Array.isArray(pcs) || !Array.isArray(countdowns) || !Array.isArray(restingIds) || !moves || typeof moves !== 'object' || Array.isArray(moves)) return fail(t('Dati del riposo non validi: verifica PG, conti e mosse di licantropia.'))
  if (pcs.some((p) => !p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || typeof p.dead !== 'boolean') || new Set(pcs.map((p) => p.id)).size !== pcs.length || new Set(restingIds).size !== restingIds.length || restingIds.some((id) => typeof id !== 'string' || !pcs.some((p) => p.id === id))) return fail(t('Partecipanti del riposo non validi per la licantropia.'))
  const owners = new Map<string, Countdown>()
  for (const cd of countdowns) {
    if (!cd || typeof cd !== 'object' || typeof cd.name !== 'string') return fail(t('Conto alla rovescia non valido: verifica la licantropia prima del riposo.'))
    const bound = cd.lycanthropyOwnerId !== undefined
    if (!bound && !cd.name.startsWith('Licantropia di ')) continue
    if (bound && (typeof cd.lycanthropyOwnerId !== 'string' || !cd.lycanthropyOwnerId)) return fail(t('La licantropia richiede un collegamento valido al PG.'))
    const candidates = pcs.filter((p) => bound ? p.id === cd.lycanthropyOwnerId : isLycanthropyNameOf(p, cd.name))
    if (candidates.length !== 1) return fail(t('«{name}»: collega il conto a un solo PG prima del riposo.', { name: cd.name }))
    const owner = candidates[0]
    if (owners.has(owner.id) || typeof cd.id !== 'string' || !cd.id || countdowns.filter((c) => c?.id === cd.id).length !== 1) return fail(t('{name}: serve un solo conto di licantropia distinto.', { name: owner.name }))
    if (cd.start !== LYCANTHROPY_START || !Number.isSafeInteger(cd.current) || cd.current < 0 || cd.current > cd.start || !Number.isSafeInteger(cd.triggeredTimes) || cd.triggeredTimes < 0 || cd.triggeredTimes >= Number.MAX_SAFE_INTEGER || (cd.paused !== undefined && typeof cd.paused !== 'boolean')) return fail(t('{name}: valori del conto di licantropia non validi.', { name: owner.name }))
    owners.set(owner.id, cd)
  }
  const resting = new Set(restingIds), next = new Map<string, Countdown>(), transformedIds: string[] = [], notes: string[] = []
  for (const id of resting) {
    const pc = pcs.find((p) => p.id === id)!, selected = moves[id] === undefined ? [] : moves[id]
    if (!Array.isArray(selected) || selected.some((m) => !m || typeof m.key !== 'string')) return fail(t('{name}: mosse di interludio non valide.', { name: pc.name }))
    const counter = selected.filter((m) => m.key === 'lycanthropy').length, cd = owners.get(id)
    if (counter && (counter !== 1 || !cd || cd.current === 0 || pc.dead)) return fail(t('{name}: contrastare la licantropia richiede una sola mossa e un conto ancora attivo.', { name: pc.name }))
    if (!cd || pc.dead) continue
    const current = counter ? cd.current : Math.max(0, cd.current - 1), triggered = cd.current > 0 && current === 0
    next.set(cd.id, { ...cd, lycanthropyOwnerId: id, current, paused: false, triggeredTimes: cd.triggeredTimes + Number(triggered) })
    if (current === 0) transformedIds.push(id)
    notes.push(t('{name}, licantropia: {counter} → {current}{current2}', { name: pc.name, counter: counter ? t('contrasta con una mossa di interludio') : t('−1 a questo riposo'), current, current2: current === 0 ? t(' — diventa Licantropo') : '' }))
  }
  return { countdowns: countdowns.map((cd) => next.get(cd.id) ?? cd), transformedIds, notes }
}
