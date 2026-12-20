import { describe, expect, it } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../data/adventureTemplate.ts'
import { markdownToBlocks } from '../import/adventure/markdown.ts'
import { structureAdventure } from '../import/adventure/structure.ts'
import { attachAdventure, bestiaryFor, type AttachOptions } from './adventure.ts'

let n = 0
const makeId = (p: string) => `${p}-${++n}`
const WITH_FACTIONS = `${ADVENTURE_TEMPLATE_MD}\n## Fazioni\n\n### Gilda dei pescatori — Porto\n\nDecide chi esce in mare.\n\n### Guardia costiera — Faro\n\nNon si fida degli stranieri.\n`

function load(md = WITH_FACTIONS) {
  const d = structureAdventure(markdownToBlocks(md), { fileName: 'faro.md', kind: 'markdown', now: 0, makeId })
  const adversaries = d.adversaries.map((a) => a.template)
  const environments = d.environments.map((e) => e.template)
  return { adventure: { ...d.adventure, adversaryIds: adversaries.map((a) => a.id), environmentIds: environments.map((e) => e.id) }, adversaries, environments }
}

const base: AttachOptions = { active: true, trackerRuleIds: [], prepareEncounters: true, createFactions: false, pcCount: 0, existingFactions: [], makeId }

describe('collegare un’avventura alla campagna', () => {
  it('prepara riferimento, schede, tracciati, scontri e fazioni come l’importazione', () => {
    const { adventure, adversaries, environments } = load()
    const marea = adventure.rules.find((r) => r.suggestion?.kind === 'tracker')!
    const plan = attachAdventure(adventure, { adversaries, environments }, { ...base, trackerRuleIds: [marea.id], createFactions: true, existingFactions: ['guardia costiera'] })

    expect(plan.link).toMatchObject({ adventureId: adventure.id, title: 'Il Faro Spento', status: 'active', playedSceneIds: [], shareable: adventure.shareable })
    expect(plan.link.currentSceneId).toBe(adventure.parts[0].scenes[0].id)
    expect(plan.link.adversaryIds).toEqual(adversaries.map((a) => a.id))
    expect(plan.adversaries.map((a) => a.name)).toEqual(['Granchio delle secche', 'Orso Salmastro'])
    expect(plan.environments.map((e) => e.name)).toEqual(['Scogliera battuta dal vento'])
    expect(plan.trackers.map((t) => t.name)).toEqual(['Tracciato della marea (0–6)'])
    // scene con creature contate nel testo: il molo (3 granchi) e la lanterna (1 orso)
    expect(plan.encounters).toHaveLength(2)
    expect(plan.encounters.every((e) => e.pcCount === 4)).toBe(true)
    expect(plan.link.encounterIds).toEqual(plan.encounters.map((e) => e.id))
    // la fazione già presente non si duplica
    expect(plan.factions.map((f) => f.name)).toEqual(['Gilda dei pescatori'])
  })

  it('senza scontri, tracciati né fazioni collega solo avventura e schede', () => {
    const { adventure, adversaries, environments } = load()
    const plan = attachAdventure(adventure, { adversaries, environments }, { ...base, active: false, prepareEncounters: false, pcCount: 3 })
    expect(plan.link.status).toBe('planned')
    expect(plan.link.currentSceneId).toBeNull()
    expect(plan.encounters).toEqual([])
    expect(plan.trackers).toEqual([])
    expect(plan.factions).toEqual([])
  })

  it('riaggiunta alla campagna: riusa gli scontri già preparati invece di duplicarli', () => {
    const { adventure, adversaries, environments } = load()
    const first = attachAdventure(adventure, { adversaries, environments }, base)
    const again = attachAdventure(adventure, { adversaries, environments }, { ...base, existingEncounters: first.encounters })
    expect(again.encounters).toEqual([])
    expect(again.link.encounterIds).toEqual(first.encounters.map((e) => e.id))
  })

  it('usa le schede del bestiario e, per quelle cancellate, la copia nel documento', () => {
    const { adventure, adversaries, environments } = load()
    const edited = { ...adversaries[0], hp: 9 }
    const doc = { ...adventure, bestiary: { adversaries, environments } }
    const found = bestiaryFor(doc, { adversaries: [edited], environments: [] })
    expect(found.adversaries.map((a) => a.hp)).toEqual([9, adversaries[1].hp])
    expect(found.environments).toEqual(environments)
    // documento importato prima della copia: restano solo le schede ancora nel bestiario
    expect(bestiaryFor(adventure, { adversaries: [edited], environments: [] }).adversaries).toEqual([edited])
  })

  it('porta PNG e luoghi dell’avventura nella campagna, senza doppioni', () => {
    const { adventure, adversaries, environments } = load()
    expect(attachAdventure(adventure, { adversaries, environments }, base).npcs).toEqual([])
    const plan = attachAdventure(adventure, { adversaries, environments }, { ...base, castAndPlaces: true, existingNpcs: ['ada velaria'], existingLocations: [] })
    expect(plan.npcs.map((n) => n.name)).toEqual(['Orso Salmastro'])
    expect(plan.npcs[0]).toMatchObject({ ally: false, shared: false, notes: 'Dall’avventura «Il Faro Spento»' })
    expect(plan.npcs[0].description).toContain('Guardiano del faro')
    expect(plan.locations.map((l) => l.name)).toEqual(['Punta Salmastra'])
    expect(plan.locations[0].markdown).toMatch(/^# Punta Salmastra/)
    expect(plan.locations[0].markdown).toContain('- Avventura: Il Faro Spento')
  })
})
