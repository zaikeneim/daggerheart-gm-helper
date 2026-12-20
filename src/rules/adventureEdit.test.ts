import { describe, expect, it } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../data/adventureTemplate.ts'
import { markdownToBlocks } from '../import/adventure/markdown.ts'
import { structureAdventure } from '../import/adventure/structure.ts'
import type { Adventure, CampaignAdventure } from '../types.ts'
import { deleteScene, gmParagraphs, gmToReadAloud, mergeWithNext, readAloudToGm, remapProgress, renameEntry, renameScene, setSceneLinks, splitScene } from './adventureEdit.ts'
import { applyAdventureUpdate, matchScenes, mergeBestiary, sceneKey } from './adventureUpdate.ts'

let n = 0
const load = (md = ADVENTURE_TEMPLATE_MD) => structureAdventure(markdownToBlocks(md), { fileName: 'faro.md', kind: 'markdown', now: 0, makeId: (p) => `${p}-${n++}` })
const scenesOf = (a: Adventure) => a.parts.flatMap((p) => p.scenes)

function link(a: Adventure, patch: Partial<CampaignAdventure> = {}): CampaignAdventure {
  return { adventureId: a.id, title: a.title, status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: a.adversaryIds, environmentIds: a.environmentIds, shareable: true, ...patch }
}

describe('correzioni a un’avventura', () => {
  it('sposta i paragrafi tra testo da leggere e note del GM', () => {
    const a = load().adventure
    const molo = scenesOf(a)[0]
    const moved = readAloudToGm(a, molo.id, 1)
    const after = scenesOf(moved)[0]
    expect(after.readAloud).toHaveLength(1)
    expect(gmParagraphs(after)[0]).toContain('sagoma nera')
    const back = scenesOf(gmToReadAloud(moved, molo.id, 0))[0]
    expect(back.readAloud).toEqual(molo.readAloud)
    expect(back.gmText).toBe(molo.gmText)
  })

  it('unisce una scena con la successiva mantenendo id e collegamenti', () => {
    const a = load().adventure
    const [molo, scogliera] = scenesOf(a)
    const result = mergeWithNext(a, molo.id)!
    expect(result.removedId).toBe(scogliera.id)
    const merged = scenesOf(result.adventure)
    expect(merged.map((s) => s.id)).not.toContain(scogliera.id)
    expect(merged[0].id).toBe(molo.id)
    expect(merged[0].gmText).toContain('La salita è ripida')
    expect(merged[0].environmentId).toBe(scogliera.environmentId)
    expect(merged[0].difficulties.map((d) => d.value)).toEqual([12, 13])
    // l'ultima scena della parte non ha una successiva con cui unirsi
    expect(mergeWithNext(result.adventure, molo.id)).toBeNull()
  })

  it('divide una scena a un paragrafo delle note', () => {
    const a = load().adventure
    const molo = scenesOf(a)[0]
    const split = splitScene(a, molo.id, 1, 'Sul bagnasciuga', 'scene-nuova')
    const [first, second] = scenesOf(split)
    expect(first.id).toBe(molo.id)
    expect(gmParagraphs(first)).toHaveLength(1)
    expect(second).toMatchObject({ id: 'scene-nuova', title: 'Sul bagnasciuga' })
    expect(second.gmText).toContain('Tre Granchi')
  })

  it('rinomina, elimina e ricollega', () => {
    const a = load().adventure
    const [molo, , lanterna] = scenesOf(a)
    expect(scenesOf(renameScene(a, molo.id, 'Il molo')).map((s) => s.title)[0]).toBe('Il molo')
    expect(scenesOf(deleteScene(a, molo.id))).toHaveLength(2)
    const unlinked = scenesOf(setSceneLinks(a, lanterna.id, { adversaryIds: [], environmentId: null }))[2]
    expect(unlinked.adversaryIds).toEqual([])
    expect(unlinked.encounter).toBeUndefined()
    const renamed = renameEntry(a, 'cast', a.cast[0].id, { name: 'Orso', tag: 'Guardiano' })
    expect(renamed.cast[0]).toMatchObject({ name: 'Orso', tag: 'Guardiano' })
  })

  it('riallinea avanzamento e appunti dopo un’unione o un’eliminazione', () => {
    const a = load().adventure
    const [molo, scogliera] = scenesOf(a)
    const l = link(a, { currentSceneId: scogliera.id, playedSceneIds: [scogliera.id], sceneNotes: { [molo.id]: 'Primo appunto', [scogliera.id]: 'Secondo appunto' } })
    expect(remapProgress(l, scogliera.id, molo.id)).toEqual({ currentSceneId: molo.id, playedSceneIds: [molo.id], sceneNotes: { [molo.id]: 'Primo appunto\n\nSecondo appunto' } })
    expect(remapProgress(l, scogliera.id, null)).toEqual({ currentSceneId: null, playedSceneIds: [], sceneNotes: { [molo.id]: 'Primo appunto' } })
  })
})

describe('aggiornare da una versione nuova del file', () => {
  const revised = ADVENTURE_TEMPLATE_MD.replace('### Scena 1: Il molo', '### Scena 1: Il vecchio molo')
    .replace('### Scena 2: La scogliera', '### Scena 2: La scogliera\n\nTesto nuovo della scogliera.\n\n### Scena 2B: Il sentiero\n\nUna scena aggiunta.')
    .replace(/### Scena 3: La lanterna[\s\S]*?(?=## PNG)/, '')
    .replace('PF: 6', 'PF: 7')

  it('abbina le scene per titolo e per posizione', () => {
    expect(sceneKey('Scena 2A: Il molo')).toBe('il molo')
    const [old, next] = [load().adventure, load(revised).adventure]
    const { matches, added, removed } = matchScenes(old, next)
    const [molo, scogliera, lanterna] = scenesOf(old)
    const [vecchioMolo, nuovaScogliera, sentiero] = scenesOf(next)
    expect(matches.get(vecchioMolo.id)).toBe(molo.id)
    expect(matches.get(nuovaScogliera.id)).toBe(scogliera.id)
    expect(added.map((s) => s.id)).toEqual([sentiero.id])
    expect(removed.map((s) => s.id)).toEqual([lanterna.id])
  })

  it('conserva avanzamento e appunti, recupera quelli delle scene sparite e aggiorna le schede per nome', () => {
    const oldDraft = load()
    const newDraft = load(revised)
    const old = oldDraft.adventure
    const [molo, scogliera, lanterna] = scenesOf(old)
    const l = link(old, { currentSceneId: scogliera.id, playedSceneIds: [molo.id, lanterna.id], sceneNotes: { [molo.id]: 'Ada ci aiuta', [lanterna.id]: 'Orso ha pianto' } })
    const merge = mergeBestiary(
      { adversaries: oldDraft.adversaries.map((x) => x.template), environments: oldDraft.environments.map((x) => x.template) },
      { adversaries: newDraft.adversaries.map((x) => x.template), environments: newDraft.environments.map((x) => x.template) },
    )
    expect(merge.added.adversaries).toEqual([])
    const orso = merge.updated.adversaries.find((x) => x.name === 'Orso Salmastro')!
    expect(orso.id).toBe(oldDraft.adversaries[1].template.id)
    expect(orso.hp).toBe(7)

    const update = applyAdventureUpdate(old, newDraft.adventure, l, merge.idMap)
    expect(update.adventure.id).toBe(old.id)
    expect(scenesOf(update.adventure).map((s) => s.id).slice(0, 2)).toEqual([molo.id, scogliera.id])
    expect(update.progress).toEqual({ currentSceneId: scogliera.id, playedSceneIds: [molo.id], sceneNotes: { [molo.id]: 'Ada ci aiuta' } })
    expect(update.orphanNotes).toEqual([{ title: 'Scena 3: La lanterna', note: 'Orso ha pianto' }])
    // le scene nuove puntano alle schede già nel bestiario
    const granchio = oldDraft.adversaries[0].template.id
    expect(scenesOf(update.adventure)[0].encounter?.entries[0].adversaryId).toBe(granchio)
  })
})
