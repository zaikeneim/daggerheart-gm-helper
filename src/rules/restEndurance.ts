import type { CampaignTracker, PC } from '../types.ts'
import { ENDURANCE_START } from './hopeFear.ts'

/** L’inizio interrompe i conti, la conclusione li rinnova. Nessun altro effetto o recupero. */
export function restEndurance(pcs: PC[], trackers: CampaignTracker[], restingIds: string[], completed: boolean): { pcs: PC[]; trackers: CampaignTracker[] } {
  const ids = new Set(pcs.filter((p) => !p.dead && restingIds.includes(p.id)).map((p) => p.id))
  return {
    pcs: pcs.map((p) => ids.has(p.id) && p.effects?.some((e) => e.id === 'journey-endurance') ? { ...p, effects: p.effects.filter((e) => e.id !== 'journey-endurance') } : p),
    trackers: trackers.map((t) => t.rule === 'endurance' ? { ...t, pcValues: { ...t.pcValues, ...Object.fromEntries([...ids].map((id) => [id, completed ? ENDURANCE_START : 0])) } } : t),
  }
}
