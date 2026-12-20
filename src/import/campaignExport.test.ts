import { describe, expect, it } from 'vitest'
import { CAMPAIGN_TEMPLATE_MD } from '../data/campaignTemplate.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import type { Adventure, Campaign } from '../types.ts'
import { markdownToBlocks } from './adventure/markdown.ts'
import { structureAdventure } from './adventure/structure.ts'
import { parseCampaignBundle } from './campaignBundle.ts'
import { campaignToMarkdown } from './campaignExport.ts'
import { pcsFromBlocks } from './pcDocuments.ts'

let n = 0
const makeId = (p: string) => `${p}-${++n}`
const lib = { domainCards: [], weapons: [], armors: [] }

/** Lo stato che l'import di campagna costruirebbe dal documento */
function importState(md: string) {
  const b = parseCampaignBundle(md, { fileName: 'c.md', makeId, now: 0 })
  const campaign: Campaign = {
    ...emptyCampaign(),
    name: b.name,
    frame: b.frame,
    locations: b.locations,
    npcs: b.npcs,
    factions: b.factions,
    tables: b.tables,
    notes: b.notes,
  }
  const pcs = b.pcSheets.flatMap((s) => pcsFromBlocks(markdownToBlocks(s.replace(/^# .*$/m, '# Schede dei personaggi')), 'document', lib, 'c.md').map((x) => x.pc))
  const adventures = b.adventures.map((a) => {
    const d = structureAdventure(markdownToBlocks(a.markdown), { fileName: 'c.md', kind: 'markdown', makeId, now: 0 })
    const adversaries = d.adversaries.map((x) => x.template)
    const environments = d.environments.map((x) => x.template)
    const adventure: Adventure = { ...d.adventure, title: d.adventure.title || a.name, shareable: true }
    return { adventure, bestiary: { adversaries, environments } }
  })
  return { b, campaign, pcs, adventures }
}

describe('esportare la campagna nel formato dell’import', () => {
  it('andata e ritorno: il documento esportato si reimporta con gli stessi contenuti', () => {
    const first = importState(CAMPAIGN_TEMPLATE_MD)
    const md = campaignToMarkdown({
      campaign: first.campaign,
      pcs: first.pcs,
      adversaries: first.b.adversaries,
      environments: first.b.environments,
      domainCards: first.b.cards,
      loot: first.b.loot,
      weapons: first.b.weapons,
      armors: first.b.armors,
      adventures: first.adventures,
    })
    const again = importState(md)
    const pick = (x: typeof first) => ({
      name: x.campaign.name,
      tone: x.campaign.frame?.toneFeel,
      sections: Object.keys(x.campaign.frame?.sections ?? {}).sort(),
      questions: x.campaign.frame?.sessionZeroQuestions,
      locations: x.campaign.locations?.map((l) => l.name),
      adventures: x.adventures.map((a) => a.adventure.title),
      scenes: x.adventures.map((a) => a.adventure.parts.flatMap((p) => p.scenes.map((s) => s.title))),
      pcs: x.pcs.map((p) => [p.name, p.level, p.hpMax, p.stressMax, p.experiences.map((e) => e.name)]),
      npcs: x.campaign.npcs?.map((p) => [p.name, p.difficulty, p.motivation]),
      factions: x.campaign.factions.map((f) => f.name),
      tables: x.campaign.tables.map((t) => [t.name, t.die]),
      adversaries: x.b.adversaries.map((a) => [a.name, a.type, a.difficulty, a.hp, a.damage, a.features.map((f) => [f.name, f.kind, f.fearCost])]),
      environments: x.b.environments.map((e) => [e.name, e.type, e.difficulty, e.features.length]),
      cards: x.b.cards.map((c) => [c.name, c.domain, c.level, c.type, c.recallCost]),
      loot: x.b.loot.map((l) => [l.name, l.kind]),
      weapons: x.b.weapons.map((w) => [w.name, w.trait, w.range, w.damage, w.damageType, w.burden]),
      armors: x.b.armors.map((a) => [a.name, a.baseScore, a.baseMajor, a.baseSevere]),
    })
    expect(pick(again)).toEqual(pick(first))
  })

  it('il modello importato dal manuale non porta il suo testo', () => {
    const { campaign } = importState(CAMPAIGN_TEMPLATE_MD)
    const md = campaignToMarkdown({
      campaign: { ...campaign, frame: { ...campaign.frame!, source: 'import', sections: { overview: 'TESTO DEL MANUALE' } } },
      pcs: [],
      adversaries: [{ ...importState(CAMPAIGN_TEMPLATE_MD).b.adversaries[0], name: 'Bestia del manuale', source: 'import' }],
      environments: [],
      domainCards: [],
      loot: [],
      weapons: [],
      armors: [],
      adventures: [],
    })
    expect(md).not.toContain('TESTO DEL MANUALE')
    expect(md).not.toContain('Bestia del manuale')
    expect(md).toContain('dal manuale')
  })
})
