import type { Countdown } from '../types.ts'
import { DYNAMIC_ADVANCE, type RollOutcome } from './constants.ts'

export interface TickResult {
  countdown: Countdown
  triggered: boolean
  /** Countdown decrescente arrivato a valore iniziale 0: evento finale */
  finished: boolean
}

/**
 * Fa avanzare un countdown di `ticks` (valori negativi lo fanno risalire).
 * Loop/crescente/decrescente ripartono dopo lo scatto.
 */
export function tickCountdown(cd: Countdown, ticks: number): TickResult {
  if (ticks === 0 || cd.paused) return { countdown: cd, triggered: false, finished: false }
  let current = cd.current - ticks
  if (ticks < 0) {
    return { countdown: { ...cd, current: Math.min(current, Math.max(cd.start, cd.current)) }, triggered: false, finished: false }
  }
  if (current > 0) return { countdown: { ...cd, current }, triggered: false, finished: false }

  // scattato
  let start = cd.start
  let finished = false
  switch (cd.mode) {
    case 'standard':
      current = 0
      break
    case 'loop':
      current = start
      break
    case 'increasing':
      start = start + 1
      current = start
      break
    case 'decreasing':
      start = Math.max(0, start - 1)
      current = start
      finished = start === 0
      break
  }
  return {
    countdown: { ...cd, start, current, triggeredTimes: cd.triggeredTimes + 1 },
    triggered: true,
    finished,
  }
}

export function dynamicTicks(cd: Countdown, outcome: RollOutcome): number {
  if (cd.paused) return 0
  if (cd.kind === 'normal') return 1
  return DYNAMIC_ADVANCE[cd.kind][outcome]
}

export function resetCountdown(cd: Countdown): Countdown {
  return { ...cd, current: cd.start }
}
