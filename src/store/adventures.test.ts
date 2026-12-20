import { beforeEach, describe, expect, it } from 'vitest'
import { markdownToBlocks } from '../import/adventure/markdown.ts'
import { structureAdventure } from '../import/adventure/structure.ts'
import { activeAdventure, neighbourScene, newCampaignAdventure, sceneList, toolFromRule } from '../rules/adventure.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import { useStore } from './useStore.ts'

// Avventura inventata per i test
const SOURCE = `# Il Pozzo
## Regole
### Il Richiamo — traccia 0–4
Ogni giocatore ha quattro segnalini.
## Sessione 1
### Scena 1. La piazza
Il Ratto Gigante esce dal pozzo.
### Scena 2. Il pozzo
Buio.
## Appendice
### Ratto Gigante — Tier 1 Minion
Difficulty 10 | Thresholds — | HP 1 | Stress 1. ATK +0 | Morso: Melee | 2 phy.
Minion (4), Passive: sconfitto da qualunque danno.
`

let n = 0
const draft = () => structureAdventure(markdownToBlocks(SOURCE), { fileName: 'pozzo.md', kind: 'markdown', makeId: (p) => `${p}-${++n}` })

beforeEach(() => {
  useStore.getState().resetAll()
})

describe('regole dell’avventura', () => {
  it('scene in ordine e navigazione', () => {
    const { adventure } = draft()
    const list = sceneList(adventure)
    expect(list.map((s) => s.scene.title)).toEqual(['Scena 1. La piazza', 'Scena 2. Il pozzo'])
    expect(neighbourScene(adventure, null, 1)?.id).toBe(list[0].scene.id)
    expect(neighbourScene(adventure, list[0].scene.id, 1)?.id).toBe(list[1].scene.id)
    expect(neighbourScene(adventure, list[1].scene.id, 1)).toBeNull()
    expect(neighbourScene(adventure, list[0].scene.id, -1)).toBeNull()
  })

  it('tracciato proposto dalla regola', () => {
    const { adventure } = draft()
    expect(toolFromRule(adventure.rules[0], adventure.title)?.tracker).toMatchObject({ name: 'Il Richiamo', perPc: true, min: 0, max: 4 })
  })

  it('campagne senza il campo adventures', () => {
    const { adventures: _omit, ...legacy } = emptyCampaign()
    expect(activeAdventure(legacy)).toBeNull()
  })
})

describe('azioni dello store', () => {
  it('collega l’avventura con avversari e tracciati', () => {
    const d = draft()
    const adversaries = d.adversaries.map((a) => a.template)
    const link = newCampaignAdventure(d.adventure, { active: true, adversaryIds: adversaries.map((a) => a.id), environmentIds: [] })
    const tracker = toolFromRule(d.adventure.rules[0], d.adventure.title)!.tracker!
    useStore.getState().addCampaignAdventure({ link, adversaries, environments: [], trackers: [tracker] })

    const s = useStore.getState()
    expect(s.campaign.adventures).toHaveLength(1)
    expect(s.campaign.adventures?.[0]).toMatchObject({ status: 'active', currentSceneId: sceneList(d.adventure)[0].scene.id, shareable: true })
    expect(s.adversaries.some((a) => a.name === 'Ratto Gigante' && a.source === 'custom')).toBe(true)
    expect(s.campaign.trackers.map((t) => t.name)).toContain('Il Richiamo')
  })

  it('una sola avventura attiva', () => {
    const a = draft()
    const b = draft()
    const store = useStore.getState()
    store.addCampaignAdventure({ link: newCampaignAdventure(a.adventure, { active: true, adversaryIds: [], environmentIds: [] }), adversaries: [], environments: [], trackers: [] })
    store.addCampaignAdventure({ link: newCampaignAdventure(b.adventure, { active: true, adversaryIds: [], environmentIds: [] }), adversaries: [], environments: [], trackers: [] })
    const statuses = () => useStore.getState().campaign.adventures!.map((x) => x.status)
    expect(statuses()).toEqual(['planned', 'active'])
    useStore.getState().updateCampaignAdventure(a.adventure.id, { status: 'active' })
    expect(statuses()).toEqual(['active', 'planned'])
  })

  it('scene giocate, note e diario', () => {
    const d = draft()
    const scene = sceneList(d.adventure)[0].scene
    const store = useStore.getState()
    store.addCampaignAdventure({ link: newCampaignAdventure(d.adventure, { active: true, adversaryIds: [], environmentIds: [] }), adversaries: [], environments: [], trackers: [] })
    store.toggleAdventureScenePlayed(d.adventure.id, scene.id, scene.title)
    store.setAdventureSceneNote(d.adventure.id, scene.id, 'Il ratto è fuggito')
    let link = useStore.getState().campaign.adventures![0]
    expect(link.playedSceneIds).toEqual([scene.id])
    expect(link.sceneNotes[scene.id]).toBe('Il ratto è fuggito')
    expect(useStore.getState().log[0].text).toBe('Scena giocata: Scena 1. La piazza')
    store.toggleAdventureScenePlayed(d.adventure.id, scene.id, scene.title)
    link = useStore.getState().campaign.adventures![0]
    expect(link.playedSceneIds).toEqual([])
  })

  it('rimozione, con o senza gli avversari', () => {
    const d = draft()
    const adversaries = d.adversaries.map((a) => a.template)
    const link = newCampaignAdventure(d.adventure, { active: false, adversaryIds: adversaries.map((a) => a.id), environmentIds: [] })
    const store = useStore.getState()
    store.addCampaignAdventure({ link, adversaries, environments: [], trackers: [] })
    store.removeCampaignAdventure(d.adventure.id, { removeTemplates: false })
    expect(useStore.getState().adversaries).toHaveLength(1)
    store.addCampaignAdventure({ link, adversaries, environments: [], trackers: [] })
    store.removeCampaignAdventure(d.adventure.id, { removeTemplates: true })
    expect(useStore.getState().adversaries).toHaveLength(0)
    expect(useStore.getState().campaign.adventures).toEqual([])
  })

  it('reimportare il manuale non cancella gli avversari dell’avventura', () => {
    const d = draft()
    const adversaries = d.adversaries.map((a) => a.template)
    useStore.getState().addCampaignAdventure({ link: newCampaignAdventure(d.adventure, { active: false, adversaryIds: adversaries.map((a) => a.id), environmentIds: [] }), adversaries, environments: [], trackers: [] })
    useStore.getState().replaceImported({ adversaries: [] })
    expect(useStore.getState().adversaries.map((a) => a.name)).toEqual(['Ratto Gigante'])
  })
})
