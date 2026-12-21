import type { NpcFeatureIdea } from '../data/npcs.ts'
import type { CampaignNpc, NpcFeature } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Lista vuota stabile: i selettori dello store devono restituire sempre lo stesso riferimento */
export const NO_NPCS: CampaignNpc[] = []

/** Dadi d'uso dal più grande al più piccolo: dopo il d4 la caratteristica è esaurita */
export const USAGE_DICE = [12, 10, 8, 6, 4] as const

export function stepDown(die: number): number {
  const i = USAGE_DICE.indexOf(die as (typeof USAGE_DICE)[number])
  return i < 0 || i === USAGE_DICE.length - 1 ? 0 : USAGE_DICE[i + 1]
}

export function newNpc(id: string, name = ''): CampaignNpc {
  return { id, name, description: '', motivation: '', difficulty: null, ally: false, shared: false, features: [], notes: '' }
}

export function newFeature(id: string, idea?: NpcFeatureIdea): NpcFeature {
  const base = idea ?? { name: '', choice: '', trigger: '', effect: '', dieMax: null }
  return { id, ...base, die: base.dieMax }
}

export interface Activation {
  /** Risultato del dado d'uso (null se la caratteristica non ha limiti) */
  roll: number | null
  feature: NpcFeature
}

/** Usa la caratteristica: tira il dado d'uso e lo fa calare; null se è esaurita */
export function activateFeature(f: NpcFeature, rng: () => number = Math.random): Activation | null {
  if (f.die === null) return { roll: null, feature: f }
  if (f.die <= 0) return null
  const roll = Math.floor(rng() * f.die) + 1
  return { roll, feature: { ...f, die: stepDown(f.die) } }
}

/** Riposo lungo del PNG: tutti i dadi d'uso tornano pieni */
export function restoreNpc(npc: CampaignNpc): CampaignNpc {
  return { ...npc, features: npc.features.map((f) => ({ ...f, die: f.dieMax })) }
}

export function dieLabel(f: NpcFeature): string {
  if (f.dieMax === null) return t('senza limite')
  return f.die && f.die > 0 ? `d${f.die}` : 'esaurita'
}
