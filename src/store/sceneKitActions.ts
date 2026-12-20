import { changeSceneKits, type KitChange } from '../rules/sceneKits.ts'
import { savedProblem } from './gmDeskActions.ts'
import { useStore } from './useStore.ts'

export function actOnSceneKits(campaignId: string, change: KitChange): string | null {
  const s = useStore.getState()
  if (s.activeCampaignId !== campaignId) return 'Campagna cambiata: riapri i pacchetti prima di salvare.'
  const problem = savedProblem()
  if (problem) return problem
  const result = changeSceneKits(s.campaign.sceneKits, change)
  if (!result.kits) return result.problem ?? 'Pacchetto non disponibile.'
  useStore.setState({ campaign: { ...s.campaign, sceneKits: result.kits } })
  return null
}
