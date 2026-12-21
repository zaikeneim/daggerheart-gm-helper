import type { Countdown, Faction } from '../types.ts'
import { tickCountdown } from './countdown.ts'
import { t } from '../i18n/i18n.ts'

/**
 * «Cinque Stendardi in Fiamme», conti alla rovescia degli obiettivi (Manuale Base, cap. 5, pp. 274–275 stampate): ogni
 * settimana in gioco il GM fa avanzare un conto per nazione; una nazione ha al massimo un obiettivo principale (10
 * passi) e due secondari (4–6 passi) alla volta. Il legame fra nazione e conto è il prefisso «Nazione: …» del nome,
 * lo stesso dei conti creati dal modello.
 */

export const MAIN_STEPS = 10
export const SECONDARY_STEPS = { min: 4, max: 6 }
export const MAX_SECONDARY = 2

export type ObjectiveKind = 'main' | 'secondary' | 'other'

const prefix = (nation: string) => `${nation.trim().toLowerCase()}:`

export const belongsTo = (cd: Countdown, nation: string): boolean => cd.name.trim().toLowerCase().startsWith(prefix(nation))

/** Principale da 10 passi, secondario da 4 a 6; gli altri conti della nazione restano del GM */
export function objectiveKind(cd: Countdown): ObjectiveKind {
  if (cd.start === MAIN_STEPS) return 'main'
  if (cd.start >= SECONDARY_STEPS.min && cd.start <= SECONDARY_STEPS.max) return 'secondary'
  return 'other'
}

/** Ancora in corso: non scattato e non in pausa */
export const isActive = (cd: Countdown): boolean => cd.current > 0 && !cd.paused

export function nationObjectives(nation: string, countdowns: Countdown[]): Countdown[] {
  return countdowns.filter((cd) => belongsTo(cd, nation))
}

/** Nazioni della campagna con almeno un obiettivo: le fazioni senza conti non entrano nella settimana */
export function nationsInPlay(factions: Faction[], countdowns: Countdown[]): Faction[] {
  return factions.filter((f) => f.name.trim() && countdowns.some((cd) => belongsTo(cd, f.name)))
}

export function objectiveProblem(nation: string, kind: 'main' | 'secondary', steps: number, text: string, countdowns: Countdown[]): string | null {
  if (!nation.trim()) return t('Scegli la nazione.')
  if (!text.trim()) return t('Descrivi l’obiettivo.')
  const active = nationObjectives(nation, countdowns).filter(isActive)
  if (kind === 'main') {
    if (steps !== MAIN_STEPS) return t('Un obiettivo principale ha {MAIN_STEPS} passi.', { MAIN_STEPS })
    if (active.some((cd) => objectiveKind(cd) === 'main')) return t('{nation} ha già un obiettivo principale in corso.', { nation })
  } else {
    if (!Number.isInteger(steps) || steps < SECONDARY_STEPS.min || steps > SECONDARY_STEPS.max) return t('Un obiettivo secondario ha da {min} a {max} passi.', { min: SECONDARY_STEPS.min, max: SECONDARY_STEPS.max })
    if (active.filter((cd) => objectiveKind(cd) === 'secondary').length >= MAX_SECONDARY) return t('{nation} ha già {MAX_SECONDARY} obiettivi secondari in corso.', { nation, MAX_SECONDARY })
  }
  return null
}

export function newObjective(nation: string, kind: 'main' | 'secondary', steps: number, text: string): Omit<Countdown, 'id' | 'triggeredTimes'> {
  const what = text.trim()
  return {
    name: t('{trim}: obiettivo {kind} — {what}', { trim: nation.trim(), kind: kind === 'main' ? t('principale') : t('secondario'), what }),
    start: steps,
    current: steps,
    mode: 'standard',
    kind: 'normal',
    longTerm: false,
    trigger: t('{trim} raggiunge: {what}', { trim: nation.trim(), what }),
    beats: {},
  }
}

export interface WeekResult {
  countdowns?: Countdown[]
  /** Righe del diario, una per conto avanzato */
  lines?: string[]
  completed?: Countdown[]
  problem?: string
}

/** Una settimana in gioco: al massimo un conto per nazione, solo conti della nazione ancora in corso */
export function advanceWeek(countdowns: Countdown[], choices: Record<string, string | null>): WeekResult {
  const picked = Object.entries(choices).filter((entry): entry is [string, string] => !!entry[1])
  if (!picked.length) return { problem: t('Scegli almeno un conto da far avanzare.') }
  const ids = new Set<string>()
  for (const [nation, id] of picked) {
    const cd = countdowns.find((c) => c.id === id)
    if (!cd || !belongsTo(cd, nation)) return { problem: t('Il conto scelto per {nation} non è un suo obiettivo.', { nation }) }
    if (!isActive(cd)) return { problem: t('{name}: già completato o in pausa.', { name: cd.name }) }
    if (ids.has(id)) return { problem: t('Lo stesso conto è stato scelto due volte.') }
    ids.add(id)
  }
  const lines: string[] = []
  const completed: Countdown[] = []
  const next = countdowns.map((cd) => {
    if (!ids.has(cd.id)) return cd
    const r = tickCountdown(cd, 1)
    lines.push(`${cd.name}: ${cd.current} → ${r.countdown.current}${r.triggered ? t(' — SCATTATO{trigger}', { trigger: cd.trigger ? `: ${cd.trigger}` : '' }) : ''}`)
    if (r.triggered) completed.push(r.countdown)
    return r.countdown
  })
  return { countdowns: next, lines, completed }
}

/** Il manuale consiglia di scaglionare: più di due obiettivi compiuti nella stessa settimana meritano una conferma */
export const completingThisWeek = (countdowns: Countdown[], choices: Record<string, string | null>): number =>
  Object.values(choices).filter((id) => {
    const cd = countdowns.find((c) => c.id === id)
    return !!cd && isActive(cd) && cd.current === 1
  }).length
