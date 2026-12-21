import { activateFeature, restoreNpc } from '../../rules/npcs.ts'
import { useStore } from '../../store/useStore.ts'
import type { CampaignNpc } from '../../types.ts'
import { t } from '../../i18n/i18n.ts'

function npcs(): CampaignNpc[] {
  return useStore.getState().campaign.npcs ?? []
}

export function saveNpcs(list: CampaignNpc[]): void {
  useStore.getState().setCampaign({ npcs: list })
}

export function patchNpc(id: string, patch: Partial<CampaignNpc>): void {
  saveNpcs(npcs().map((n) => (n.id === id ? { ...n, ...patch } : n)))
}

/** Attiva una caratteristica: tira il dado d'uso, lo fa calare e scrive nel diario */
export function triggerNpcFeature(npcId: string, featureId: string): string {
  const npc = npcs().find((n) => n.id === npcId)
  const feature = npc?.features.find((f) => f.id === featureId)
  if (!npc || !feature) return ''
  const act = activateFeature(feature)
  if (!act) return t('{name} è esaurita fino al riposo lungo di {name2}.', { name: feature.name, name2: npc.name })
  patchNpc(npcId, { features: npc.features.map((f) => (f.id === featureId ? act.feature : f)) })
  const text = `${npc.name} — ${feature.name}${act.roll !== null ? `: d${feature.die} = ${act.roll}` : ''}. ${feature.effect}`
  useStore.getState().addLog('combat', text)
  return text
}

export function restNpc(id: string): void {
  saveNpcs(npcs().map((n) => (n.id === id ? restoreNpc(n) : n)))
}
