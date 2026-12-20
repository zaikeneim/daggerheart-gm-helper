import type { Campaign, CampaignTracker } from '../types.ts'
import { colossusTrackers, isSaturated, markHuntRest, resolveAccumulation } from './colossus.ts'
import type { Rng } from './dice.ts'

export interface HuntRestPlan {
  trackers: CampaignTracker[]
  dice: number
  table?: number[]
  notes: string[]
}

/** Nessun dado: controlla la caccia e gli eventuali risultati del tavolo prima delle mosse di riposo. */
export function prepareHuntRest(campaign: Campaign, kind: 'short' | 'long' | 'none', table?: number[]): { plan?: HuntRestPlan; problem?: string } {
  const idle = { trackers: campaign.trackers, dice: 0, notes: [] }
  if (campaign.colossus?.phase !== 'hunt' || kind === 'none') return { plan: idle }
  const { power, accumulation } = colossusTrackers(campaign.trackers)
  if (!power || !accumulation) return { problem: 'Caccia: servono i tracciati Potere di Kudamat e Indicatore di Accumulo.' }
  if (![power.value, accumulation.value].every(Number.isSafeInteger) || power.value < 0 || accumulation.value < 1 || (accumulation.max !== null && (!Number.isSafeInteger(accumulation.max) || accumulation.max < 1 || accumulation.max > 100))) return { problem: 'Correggi i valori dei tracciati di Kudamat prima del riposo.' }
  const marked = markHuntRest(accumulation, 'hunt', kind)
  if (!marked.tracker) return { problem: marked.problem }
  const dice = isSaturated(marked.tracker) ? marked.tracker.value : 0
  if (dice && table && (table.length !== dice || table.some((d) => !Number.isInteger(d) || d < 1 || d > 12))) return { problem: `Servono ${dice} risultati di d12, da 1 a 12, per Kudamat.` }
  return { plan: { trackers: campaign.trackers.map((t) => t.id === accumulation.id ? marked.tracker! : t), dice, table, notes: [`Caccia: riposo ${kind === 'short' ? 'breve (+1)' : 'lungo (+2)'}, Indicatore di Accumulo ${marked.tracker.value}${dice ? ' saturo' : ''}`] } }
}

/** Risolve soltanto il piano già convalidato; il chiamante conferma il riposo insieme alle conseguenze. */
export function settleHuntRest(plan: HuntRestPlan, rng: Rng = Math.random): { trackers: CampaignTracker[]; notes: string[] } {
  if (!plan.dice) return { trackers: plan.trackers, notes: plan.notes }
  const { power, accumulation } = colossusTrackers(plan.trackers)
  const resolved = resolveAccumulation(power!, accumulation!, plan.table, rng)
  return { trackers: plan.trackers.map((t) => t.id === power!.id ? resolved.power! : t.id === accumulation!.id ? resolved.accumulation! : t), notes: [...plan.notes, `Potere di Kudamat +${resolved.gained} (d12: ${resolved.dice!.join(', ')}) = ${resolved.power!.value}; Indicatore di Accumulo torna a 1`] }
}
