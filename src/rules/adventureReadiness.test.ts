import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Adventure, AdventureScene } from '../types.ts'
import { newCampaignAdventure } from './adventure.ts'
import { adventureReadiness } from './adventureReadiness.ts'
import { sceneResources } from './sceneResources.ts'
import { atmosphereOf, newMood, sceneLinkKey } from '../audio/atmosphere.ts'
import { blankAdversary, blankEnvironment } from '../store/factories.ts'
import { newPc, useStore } from '../store/useStore.ts'

function fixture() {
  const scene: AdventureScene = { id: 's', title: 'Scena inventata', readAloud: [], gmText: '', adversaryIds: [], environmentId: null, difficulties: [], countdowns: [] }
  const adventure: Adventure = { id: 'a', schemaVersion: 1, title: 'Originale', subtitle: '', lang: 'it', origin: { kind: 'manual', fileName: '', importedAt: 0 }, shareable: true, meta: { partySize: '', level: '', tier: null, sessions: null, tone: '' }, premise: '', gmTruth: '', safety: { contentNotes: '', questions: [] }, rules: [], parts: [{ id: 'p', title: 'Parte inventata', summary: '', scenes: [scene] }], cast: [], locations: [], epilogues: [], rewards: [], appendix: [], adversaryIds: [], environmentIds: [] }
  const link = newCampaignAdventure(adventure, { active: true, adversaryIds: [], environmentIds: [] })
  return { adventure, scene, link, context: useStore.getState() }
}
beforeEach(() => useStore.getState().resetAll())
afterEach(() => vi.restoreAllMocks())
describe('prontezza: riferimenti espliciti, file locali e nessuna mutazione', () => {
  it('non obbliga a inventare combattimenti, audio, immagini o testo da leggere', () => {
    const { adventure, link, context } = fixture(), before = JSON.stringify(context)
    expect(adventureReadiness(adventure, link, context, new Set())).toEqual([])
    expect(JSON.stringify(context)).toBe(before)
  })
  it('trova schede e ambiente mancanti, quantità errate, duplicati e limite tecnico del browser', () => {
    const { adventure, scene, link, context } = fixture()
    scene.environmentId = 'lost-env'; scene.encounter = { environmentId: 'lost-env', entries: [{ adversaryId: 'lost', count: 0 }] }
    const report = adventureReadiness(adventure, link, context, new Set())
    expect(report.find((r) => r.level === 'error')?.message).toMatch(/lost.*lost-env.*interi positivi/)
    const enemy = blankAdversary(), env = blankEnvironment(), library = { adversaries: [enemy], environments: [env] }
    const valid = { ...scene, environmentId: env.id, encounter: { environmentId: env.id, entries: [{ adversaryId: enemy.id, count: 2 }] } }
    expect(sceneResources(valid, { adversaries: [], environments: [] }, library).problem).toBeNull()
    expect(sceneResources({ ...valid, encounter: { ...valid.encounter, entries: [valid.encounter.entries[0], valid.encounter.entries[0]] } }, library).problem).toContain('ripetute')
    expect(sceneResources({ ...valid, encounter: { ...valid.encounter, entries: [{ adversaryId: enemy.id, count: 201 }] } }, library).problem).toContain('200')
    expect(sceneResources(valid, { adversaries: [{ ...enemy, name: 'Correzione GM' }], environments: [env] }, library).adversaries[0].name).toBe('Correzione GM')
  })
  it('valuta solo i luoghi dichiarati esplicitamente, con ricerca senza accenti', () => {
    const { adventure, scene, link, context } = fixture()
    scene.gmText = 'Nel racconto esiste una città che il GM può improvvisare.\n\n**Luogo:** Città della Bruma.'
    expect(adventureReadiness(adventure, link, context, new Set()).filter((r) => r.area === 'place')).toHaveLength(1)
    const campaign = { ...context.campaign, pins: [{ id: 'pin', label: 'Citta della Bruma', note: 'Segreto non proiettato', x: 10, y: 20, revealed: false }] }
    expect(adventureReadiness(adventure, link, { ...context, campaign }, new Set()).filter((r) => r.area === 'place')).toEqual([])
  })
  it('riferimenti interni errati e URL non supportati sono avvisi, mai richieste di rete', () => {
    const fetcher = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network'))
    const { adventure, scene, link, context } = fixture()
    scene.gmText = '[Esistente](#s) [Rotto](#assente) [Remoto](https://example.invalid/inventato) [Non supportato](javascript:prova)'
    const links = adventureReadiness(adventure, link, context, new Set()).filter((r) => r.area === 'link')
    expect(links).toHaveLength(2); expect(fetcher).not.toHaveBeenCalled()
  })
  it('distingue file mancanti, controllo non eseguito e media facoltativi non collegati', () => {
    const { adventure, scene, link, context } = fixture()
    const mood = { ...newMood('m', 'Atmosfera inventata'), musicIds: ['audio-id'] }
    const campaign = { ...context.campaign, mapKey: 'map:missing', atmosphere: { ...atmosphereOf(context.campaign), moods: [mood], links: { [sceneLinkKey(adventure.id, scene.id)]: mood.id } } }
    const next = { ...context, campaign, pcs: [{ ...newPc(), name: 'Originale', portraitKey: 'portrait:missing' }], audioTracks: [{ id: 'audio-id', name: 'Audio originale', kind: 'music' as const, tags: [], volume: 1, loop: false, size: 1, mime: 'audio/ogg', blobKey: 'audio:missing', addedAt: 0 }] }
    expect(adventureReadiness(adventure, link, next, null).filter((r) => r.area === 'media')).toEqual([])
    const missing = adventureReadiness(adventure, link, next, new Set()).filter((r) => r.area === 'media')
    expect(missing).toHaveLength(3)
    expect(missing.find((r) => r.message.includes('mappa'))?.action).toBe('map')
    expect(missing.find((r) => r.message.includes('ritratto'))?.action).toBeUndefined()
    expect(missing.find((r) => r.message.includes('audio'))?.action).toBe('atmosphere')
    expect(adventureReadiness(adventure, link, next, new Set(['map:missing', 'portrait:missing', 'audio:missing'])).filter((r) => r.area === 'media')).toEqual([])
    campaign.atmosphere.links = {}
    expect(adventureReadiness(adventure, link, { ...next, campaign, pcs: [], audioTracks: [] }, new Set(['map:missing']))).toEqual([])
  })
  it('segnala avanzamenti e piani orfani senza cancellare appunti o imporre una nuova scena', () => {
    const { adventure, link, context } = fixture()
    link.currentSceneId = 'old'; link.sceneNotes = { old: 'Appunto privato da conservare' }; link.encounterIds = ['gone']
    const before = JSON.stringify(link), report = adventureReadiness(adventure, link, context, new Set())
    expect(report.some((r) => r.message.includes('scena corrente'))).toBe(true)
    expect(report.some((r) => r.message.includes('gone'))).toBe(true)
    expect(JSON.stringify(report)).not.toContain('Appunto privato da conservare')
    expect(JSON.stringify(link)).toBe(before)
  })
  it('controlla anche collegamenti nelle regole e PG assegnati non più presenti', () => {
    const { adventure, link, context } = fixture()
    adventure.rules = [{ id: 'r', title: 'Regola originale', text: '[Voce da correggere](#regola-assente)', suggestion: null }]
    link.pcIds = ['missing-pc']
    const report = adventureReadiness(adventure, link, context, new Set())
    expect(report.some((r) => r.area === 'link' && r.message.includes('regola-assente'))).toBe(true)
    expect(report.some((r) => r.message.includes('missing-pc'))).toBe(true)
  })
})
