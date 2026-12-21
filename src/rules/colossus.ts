import type { CampaignTracker } from '../types.ts'
import { rollDie, type Rng } from './dice.ts'
import { sameText, t } from '../i18n/i18n.ts'

/**
 * «Il Colosso delle Terre Aride», il Risveglio di Kudamat (Manuale Base, cap. 5, p. 335 stampata): durante la caccia i
 * riposi segnano l'Indicatore di Accumulo; a ogni colosso sconfitto, o con l'indicatore saturo, tanti d12 quante sono
 * le caselle segnate e il più alto si aggiunge al Potere. I tracciati sono quelli creati dal modello di campagna.
 */

export const POWER_TRACKER = 'Potere di Kudamat'
export const ACCUMULATION_TRACKER = 'Indicatore di Accumulo'
export const COLOSSI = 9
export const POWER_LIMIT = 100

export type ColossusPhase = 'hunt' | 'interlude'

export interface ColossusState {
  phase: ColossusPhase
  /** Colossi sconfitti: dopo ognuno i PG salgono subito di livello */
  felled: number
}

export const emptyColossus = (): ColossusState => ({ phase: 'interlude', felled: 0 })

export function colossusTrackers(trackers: CampaignTracker[]): { power?: CampaignTracker; accumulation?: CampaignTracker } {
  return {
    power: trackers.find((t) => sameText(t.name, POWER_TRACKER) && !t.perPc),
    accumulation: trackers.find((t) => sameText(t.name, ACCUMULATION_TRACKER) && !t.perPc),
  }
}

/** Indicatore saturo: solo se il GM ha impostato il numero di caselle del manuale */
export const isSaturated = (accumulation: CampaignTracker): boolean => accumulation.max !== null && accumulation.value >= accumulation.max

/** Riposo durante la caccia: breve una casella, lungo due; nell'intermezzo l'indicatore non si muove */
export function markHuntRest(accumulation: CampaignTracker, phase: ColossusPhase, kind: 'short' | 'long'): { tracker?: CampaignTracker; problem?: string } {
  if (phase !== 'hunt') return { problem: t('L’Indicatore di Accumulo si segna solo con i riposi della fase di caccia.') }
  if (isSaturated(accumulation)) return { problem: t('L’indicatore è saturo: tira prima i d12 per il Potere di Kudamat.') }
  const raw = accumulation.value + (kind === 'short' ? 1 : 2)
  return { tracker: { ...accumulation, value: accumulation.max === null ? raw : Math.min(accumulation.max, raw) } }
}

/** Tanti d12 quante caselle segnate (dell'app o del tavolo), il più alto al Potere, poi l'indicatore torna a 1 */
export function resolveAccumulation(
  power: CampaignTracker,
  accumulation: CampaignTracker,
  table?: number[],
  rng: Rng = Math.random,
): { power?: CampaignTracker; accumulation?: CampaignTracker; dice?: number[]; gained?: number; problem?: string } {
  const count = accumulation.value
  if (!Number.isSafeInteger(count) || count < 1) return { problem: t('L’indicatore deve avere almeno una casella segnata.') }
  if (table && (table.length !== count || table.some((d) => !Number.isInteger(d) || d < 1 || d > 12))) return { problem: t('Servono {count} risultati di d12, da 1 a 12.', { count }) }
  const dice = table ?? Array.from({ length: count }, () => rollDie(12, rng))
  const gained = Math.max(...dice)
  const raw = power.value + gained
  return {
    power: { ...power, value: power.max === null ? raw : Math.min(power.max, raw) },
    accumulation: { ...accumulation, value: Math.max(accumulation.min, 1) },
    dice,
    gained,
  }
}

/** Kudamat emerge dal Monte Godfell con tutti e nove i colossi uccisi o con il Potere a 100 */
export const kudamatEmerges = (power: number, felled: number): boolean => felled >= COLOSSI || power >= POWER_LIMIT

/** Soglie di Kudamat come avversario Colosso: Grave pari al Potere, Maggiore la metà per eccesso */
export const kudamatThresholds = (power: number): { major: number; severe: number } => ({ major: Math.ceil(power / 2), severe: power })
