import { describe, expect, it } from 'vitest'
import { ADVENTURE_TEMPLATE_MD } from '../data/adventureTemplate.ts'
import { markdownToBlocks } from '../import/adventure/markdown.ts'
import { structureAdventure } from '../import/adventure/structure.ts'
import { blankEnvironment } from '../store/factories.ts'
import { assignAdventureEnvironment } from './adventureEnvironments.ts'
const load = () => structureAdventure(markdownToBlocks(ADVENTURE_TEMPLATE_MD), { fileName: 'originale.md', kind: 'markdown' }).adventure
describe('ambiente sostituibile nella preparazione dell’avventura', () => {
  it('cambia scena e incontro insieme, senza perdere creature, conteggi o appunti', () => {
    const a = load(), scene = a.parts[0].scenes[0], env = { ...blankEnvironment(), id: 'nuovo', name: 'Giardino inventato' }
    const r = assignAdventureEnvironment(a, scene.id, env)
    const after = r.parts[0].scenes[0]
    expect(after).toEqual({ ...scene, environmentId: env.id, encounter: { ...scene.encounter!, environmentId: env.id } })
    expect(r.environmentIds).toContain(env.id); expect(r.bestiary?.environments).toContainEqual(env)
    expect(a.parts[0].scenes[0]).toBe(scene); expect(a.environmentIds).not.toContain(env.id)
  })
  it('la sostituzione complessiva tocca solo gli usi dello stesso ambiente', () => {
    const a = load(), scene = a.parts[0].scenes[0], env = { ...blankEnvironment(), id: 'e' }
    const old = { ...a, parts: a.parts.map((p) => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, environmentId: 'old', ...(s.encounter ? { encounter: { ...s.encounter, environmentId: 'old' } } : {}) })) })) }
    const one = assignAdventureEnvironment(old, scene.id, env)
    expect(one.parts.flatMap((p) => p.scenes).filter((s) => s.environmentId === env.id)).toHaveLength(1)
    const all = assignAdventureEnvironment(old, scene.id, env, true)
    expect(all.parts.flatMap((p) => p.scenes).every((s) => s.environmentId === env.id)).toBe(true)
    const removed = assignAdventureEnvironment(all, scene.id, null, true)
    expect(removed.parts.flatMap((p) => p.scenes).every((s) => s.environmentId === null && (!s.encounter || s.encounter.environmentId === null))).toBe(true)
  })
  it('la copia del manuale resta locale, i riferimenti originali restano disponibili', () => {
    const a = load(), env = { ...blankEnvironment(), id: 'imp-env-originale', source: 'import' as const }
    const r = assignAdventureEnvironment(a, a.parts[0].scenes[0].id, env)
    expect(r.shareable).toBe(false); expect(r.environmentIds).toEqual([...a.environmentIds, env.id])
    expect(assignAdventureEnvironment(a, 'inesistente', env)).toBe(a)
  })
  it('un incontro vuoto resta un incontro e non perde i propri dati', () => {
    const a = load(), scene = a.parts[0].scenes[0]
    scene.encounter = { entries: [], environmentId: 'old' }
    const after = assignAdventureEnvironment(a, scene.id, null).parts[0].scenes[0]
    expect(after.encounter).toEqual({ entries: [], environmentId: null })
  })
})
