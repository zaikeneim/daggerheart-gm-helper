// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore.ts'
import { conditionsOf, safeEffects } from '../rules/effects.ts'
import { pcStats, weaponAttack } from '../rules/equipment.ts'
import { buildSheetFile, cleanTableState, readSheetFile } from '../rules/pcSheet.ts'
import { markdownToBlocks } from '../import/adventure/markdown.ts'
import { structureAdventure } from '../import/adventure/structure.ts'
import { newCampaignAdventure, sceneList } from '../rules/adventure.ts'
import type { PcEffect } from '../types.ts'

const effect = (id: string, expires: PcEffect['expires'] = 'scene'): PcEffect => ({ id, name: id, source: 'Effetto inventato', expires, conditions: ['vulnerable'], modifiers: { attack: 2, damage: 4, evasion: 1 } })
const first = () => useStore.getState().pcs[0]
beforeEach(() => { useStore.getState().resetAll(); useStore.getState().addPc() })

describe('effetti e costi del tavolo', () => {
  it('liberare Stress non cancella una vulnerabilità da altra fonte o annotata dal GM', () => {
    const s = useStore.getState(), id = first().id
    s.updatePc(id, { effects: [effect('Nebbia inventata')], conditions: ['vulnerable'] })
    s.markPc(id, 'stress', first().stressMax)
    s.markPc(id, 'stress', -1)
    expect(conditionsOf(first())).toEqual(['vulnerable'])
    s.endScene()
    expect(first().effects).toEqual([])
    expect(conditionsOf(first())).toEqual(['vulnerable'])
    s.togglePcCondition(id, 'vulnerable')
    expect(conditionsOf(first())).toEqual([])
    s.markPc(id, 'stress', 1)
    expect(first().conditions).toEqual([])
    expect(conditionsOf(first())).toEqual(['vulnerable'])
    s.markPc(id, 'stress', -1)
    expect(conditionsOf(first())).toEqual([])
  })

  it('i costi composti sono atomici anche con un altro PG come bersaglio', () => {
    const s = useStore.getState(), owner = first().id, target = s.addPc()
    s.updatePc(owner, { hope: 2, resources: [{ id: 'carica', name: 'Carica', source: 'GM', current: 1, max: 1, refresh: 'session' }] })
    const before = structuredClone(useStore.getState().pcs)
    expect(s.usePcAbility(owner, { name: 'Impossibile', targetId: target, costs: { hope: 1, stress: 30, resources: { carica: 1 } }, effects: [effect('Velo')] })).toContain('Stress')
    expect(useStore.getState().pcs).toEqual(before)
    expect(s.usePcAbility(owner, { name: 'Velo', targetId: target, costs: { hope: 1, stress: 1, resources: { carica: 1 } }, effects: [effect('Velo')] })).toBeNull()
    expect(first()).toMatchObject({ hope: 1, stressMarked: 1, resources: [{ current: 0 }] })
    expect(useStore.getState().pcs[1].effects?.[0].name).toBe('Velo')
    const after = structuredClone(useStore.getState().pcs)
    expect(s.usePcAbility(owner, { name: 'Di nuovo', costs: { hope: 1, resources: { carica: 1 } } })).toContain('insufficiente')
    expect(useStore.getState().pcs).toEqual(after)
  })

  it('bonus numerici e fonti entrano nei calcoli e terminano insieme all’effetto', () => {
    const s = useStore.getState()
    s.updatePc(first().id, { primaryWeapon: { id: 'inventata', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '' } })
    const p = first(), base = pcStats(p)
    s.updatePc(p.id, { effects: [effect('Velo')] })
    expect(pcStats(first()).evasion).toBe(base.evasion + 1)
    expect(weaponAttack(first(), first().primaryWeapon!).modifier).toBe(weaponAttack(p, p.primaryWeapon!).modifier + 2)
    expect(pcStats(first()).damageBonus).toBe(4)
    expect(pcStats(first()).sources.some((x) => x.source === 'Velo (Effetto inventato)')).toBe(true)
    s.endScene()
    expect(pcStats(first())).toEqual(base)
  })

  it('pagare l’ultimo Stress conserva le conseguenze della Forma di Lupo', () => {
    const s = useStore.getState()
    s.updatePcHf(first().id, { transformation: 'werewolf', wolfForm: true })
    s.updatePc(first().id, { stressMarked: first().stressMax - 1 })
    expect(s.usePcAbility(first().id, { name: 'Costo inventato', costs: { stress: 1 } })).toBeNull()
    expect(first().hf?.wolfForm).toBe(false)
    expect(first().stressMarked).toBe(first().stressMax)
    expect(useStore.getState().log[0].text).toContain('Furia Ululante')
  })

  it('una nota/anteprima non cambia scena; il cambio effettivo termina gli effetti di scena', () => {
    const s = useStore.getState()
    const { adventure } = structureAdventure(markdownToBlocks('# Prova\n## Sessione 1\n### Scena 1. Ponte\nUn ponte.\n### Scena 2. Bosco\nUn bosco.'), { fileName: 'inventata.md', kind: 'markdown' })
    const scenes = sceneList(adventure)
    s.addCampaignAdventure({ link: newCampaignAdventure(adventure, { active: true, adversaryIds: [], environmentIds: [] }), adversaries: [], environments: [], trackers: [] })
    s.updatePc(first().id, { effects: [effect('Scena'), effect('Lungo', 'longRest')] })
    s.setAdventureSceneNote(adventure.id, scenes[1].scene.id, 'Anteprima')
    s.updateCampaignAdventure(adventure.id, { currentSceneId: scenes[0].scene.id })
    expect(first().effects).toHaveLength(2)
    s.updateCampaignAdventure(adventure.id, { currentSceneId: scenes[1].scene.id })
    expect(first().effects?.map((e) => e.id)).toEqual(['Lungo'])
  })

  it('fine scontro e nuova sessione distinguono le durate e la ricarica', () => {
    const s = useStore.getState()
    s.updatePc(first().id, { effects: [effect('Scena'), effect('Sessione', 'session')], resources: [{ id: 'x', name: 'X', source: 'GM', max: 2, current: 0, refresh: 'session' }] })
    s.startCombat('Inventato', [], null)
    s.endCombat()
    expect(first().effects?.map((e) => e.id)).toEqual(['Sessione'])
    expect(first().resources?.[0].current).toBe(0)
    s.newSession()
    expect(first().effects).toEqual([])
    expect(first().resources?.[0].current).toBe(2)
  })

  it('persiste effetti e risorse nelle schede complete; la copia pulita azzera solo il tavolo', () => {
    const s = useStore.getState()
    s.updatePc(first().id, { effects: [effect('Velo')], resources: [{ id: 'x', name: 'X', source: 'GM', max: 2, current: 0, refresh: 'rest' }] })
    const file = buildSheetFile([first()], { mode: 'complete', clean: false, includeNotes: true })
    const read = readSheetFile(JSON.parse(JSON.stringify(file)))
    expect(read.pcs[0].effects).toEqual(safeEffects(first().effects))
    expect(read.pcs[0].resources).toEqual(first().resources)
    expect(cleanTableState(first())).toMatchObject({ effects: [], resources: [{ current: 2 }] })
  })
})
