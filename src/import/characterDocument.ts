import { sceneCount } from '../rules/adventure.ts'
import { nameKey } from '../rules/compendiumMatch.ts'
import { newNpc } from '../rules/npcs.ts'
import type { CampaignNpc } from '../types.ts'
import type { DocBlock } from './adventure/docBlocks.ts'
import { markdownToBlocks } from './adventure/markdown.ts'
import { type AdventureDraft, structureAdventure } from './adventure/structure.ts'
import { blocksToMarkdown, type CampaignBundle } from './campaignBundle.ts'
import { slug } from './parseStatBlocks.ts'

const IDENTITY = /^(?:identità e personalità|identity and personality)$/i

/** Raccolte di figure senza scene: una scheda da combattimento non implica un'avventura. */
export function isCharacterDocument(blocks: DocBlock[], draft: AdventureDraft): boolean {
  return sceneCount(draft.adventure) === 0 && (draft.adversaries.length + draft.environments.length + draft.adventure.cast.length > 0
    || blocks.some((b) => b.kind === 'heading' && IDENTITY.test(b.text)))
}

/** Riusa i lettori delle avventure; la fonte integrale conserva le varianti e le parti non strutturabili. */
export function parseCharacterDocument(md: string, opts: { fileName: string; makeId: (prefix: string) => string }): CampaignBundle & { warnings: string[] } {
  const blocks = markdownToBlocks(md)
  const draft = structureAdventure(blocks, { ...opts, kind: 'markdown' })
  if (sceneCount(draft.adventure) > 0) throw new Error('Il documento contiene scene: importalo come avventura.')
  const npcs: CampaignNpc[] = []
  const add = (name: string, description: string) => {
    if (!name || npcs.some((n) => nameKey(n.name) === nameKey(name))) return
    npcs.push({ ...newNpc(opts.makeId('npc'), name), description, notes: `Dal documento «${opts.fileName}»` })
  }
  for (const entry of draft.adventure.cast) add(entry.name, [entry.tag, entry.text].filter(Boolean).join(' — '))
  const headings: Extract<DocBlock, { kind: 'heading' }>[] = []
  blocks.forEach((b, i) => {
    if (b.kind !== 'heading') return
    while (headings.length && headings.at(-1)!.level >= b.level) headings.pop()
    if (IDENTITY.test(b.text)) {
      const owner = headings.at(-1)
      const end = blocks.findIndex((next, j) => j > i && next.kind === 'heading' && next.level <= b.level)
      if (owner) add(owner.text, blocksToMarkdown(blocks.slice(i + 1, end < 0 ? undefined : end)).trim())
    }
    headings.push(b)
  })
  // Identità stabili fra letture dello stesso file; varianti omonime restano distinte.
  const occurrences = new Map<string, number>()
  const templateId = (kind: string, name: string) => {
    const base = `characters~${slug(opts.fileName)}~${kind}~${slug(name)}`
    const n = (occurrences.get(base) ?? 0) + 1
    occurrences.set(base, n)
    return n === 1 ? base : `${base}~${n}`
  }
  const adversaries = draft.adversaries.map(({ template }) => ({ ...template, id: templateId('adv', template.name) }))
  const environments = draft.environments.map(({ template }) => ({ ...template, id: templateId('env', template.name) }))
  if (npcs.length + adversaries.length + environments.length === 0) throw new Error('Nessun PNG o avversario riconosciuto: usa titoli «PNG» o schede con statistiche esplicite.')
  return {
    warnings: [...draft.adversaries, ...draft.environments].filter((x) => x.missing.length).map((x) => `${x.template.name}: da controllare ${x.missing.join(', ')}.`),
    name: draft.adventure.title,
    frame: null,
    notes: `Fonte: «${opts.fileName}»\n\n${md}`,
    npcs, adversaries, environments,
    locations: [], adventures: [], pcSheets: [], factions: [], cards: [], loot: [], weapons: [], armors: [], tables: [],
  }
}
