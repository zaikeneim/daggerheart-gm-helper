import { campaignToMarkdown } from '../../import/campaignExport.ts'
import { bestiaryFor } from '../../rules/adventure.ts'
import { loadAdventure } from '../../storage/adventureStore.ts'
import { useStore } from '../../store/useStore.ts'
import type { Adventure } from '../../types.ts'
import { downloadText } from '../../utils.ts'

/** Scarica la campagna attiva come documento Markdown rileggibile da «Importa campagna» */
export async function downloadCampaignMarkdown(): Promise<{ adventures: number; skipped: number }> {
  const s = useStore.getState()
  const docs = await Promise.all((s.campaign.adventures ?? []).map((l) => loadAdventure(l.adventureId).catch(() => null)))
  const found = docs.filter((d): d is Adventure => !!d)
  const library = { adversaries: s.adversaries, environments: s.environments }
  const md = campaignToMarkdown({
    campaign: s.campaign,
    pcs: s.pcs,
    adversaries: s.adversaries,
    environments: s.environments,
    domainCards: s.domainCards,
    loot: s.loot,
    weapons: s.weapons,
    armors: s.armors,
    adventures: found.map((adventure) => ({ adventure, bestiary: bestiaryFor(adventure, library) })),
  })
  const file = `${(s.campaign.name || 'campagna').trim().replace(/[\\/:*?"<>|]+/g, '-')}.md`
  downloadText(file, md, 'text/markdown;charset=utf-8')
  const shared = found.filter((a) => a.shareable).length
  return { adventures: shared, skipped: found.length - shared }
}
