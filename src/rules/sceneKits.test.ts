import { describe, expect, it } from 'vitest'
import { changeSceneKits, kitPrintSections, kitProblem, kitReferenceKey, type SceneKit } from './sceneKits.ts'
import { newPc } from '../store/useStore.ts'
const kit = (): SceneKit => ({ id: 'k', name: 'Scena originale', resources: [{ kind: 'scene', adventureId: 'a', sceneId: 's' }, { kind: 'reminder', title: 'Indizio originale', text: 'Una chiave dipinta di verde.' }] })
describe('pacchetti riutilizzabili e stampa selettiva', () => {
  it('salva solo i riferimenti, rimuove proprietà estranee e non muta la fonte', () => {
    const draft = kit(), extra = { kind: 'environment' as const, environmentId: 'e', features: 'TESTO DA NON COPIARE' }
    draft.resources.push(extra)
    const result = changeSceneKits(undefined, { kind: 'save', kit: draft }).kits!
    expect(JSON.stringify(result)).not.toContain('TESTO DA NON COPIARE')
    expect(extra.features).toBe('TESTO DA NON COPIARE')
    draft.resources.pop(); expect(result[0].resources).toHaveLength(3)
  })
  it('modifica solo una versione attuale, annullare la bozza non cambia il salvato', () => {
    const original = kit(), updated = { ...original, name: 'Nuovo titolo' }
    const result = changeSceneKits([original], { kind: 'save', kit: updated, previous: original }).kits!
    expect(original.name).toBe('Scena originale'); expect(result[0].name).toBe('Nuovo titolo')
    expect(changeSceneKits(result, { kind: 'save', kit: original, previous: original }).problem).toContain('modificato')
    expect(changeSceneKits(result, { kind: 'delete', previous: original }).kits).toBeUndefined()
    expect(changeSceneKits(result, { kind: 'delete', previous: updated }).kits).toEqual([])
  })
  it('blocca vuoti, duplicati, riferimenti invalidi e configurazioni corrotte', () => {
    expect(kitProblem({ ...kit(), resources: [] })).toContain('sedici')
    expect(kitProblem({ ...kit(), resources: [kit().resources[0], kit().resources[0]] })).toContain('ripetuta')
    expect(kitProblem({ ...kit(), resources: [{ kind: 'portrait', entityType: 'pc', entityId: '' }] })).toContain('non è valido')
    expect(changeSceneKits([kit(), kit()], { kind: 'delete', previous: kit() }).kits).toBeUndefined()
  })
  it('una selezione vuota non stampa, e selezionare un promemoria non copia altri contenuti', () => {
    const k = kit(), pc = { ...newPc(), notes: 'SEGRETO scheda' }
    expect(kitPrintSections(k, [], [pc])).toEqual({ sections: [], problems: [] })
    const result = kitPrintSections(k, [kitReferenceKey(k.resources[1])], [pc])
    expect(result.sections).toEqual([{ key: kitReferenceKey(k.resources[1]), title: 'Indizio originale', text: 'Una chiave dipinta di verde.' }])
    expect(JSON.stringify(result)).not.toMatch(/SEGRETO|sceneId|adventureId/)
  })
  it('carte scomparse e selezioni di altre risorse impediscono una stampa silenziosamente incompleta', () => {
    const k: SceneKit = { ...kit(), resources: [...kit().resources, { kind: 'card', pcId: 'missing', cardId: 'c' }] }
    expect(kitPrintSections(k, [kitReferenceKey(k.resources[2])], []).problems).toHaveLength(1)
    expect(kitPrintSections(k, [kitReferenceKey(k.resources[0])], []).problems).toHaveLength(1)
  })
  it('ristampa solo il testo della carta corrente, senza note, effetti e contatori del PG', () => {
    const pc = newPc(); pc.id = 'p'; pc.notes = 'SEGRETO GM'
    pc.domainCards = [{ id: 'owned', card: { id: 'custom', name: 'Carta originale', source: 'custom', domain: 'Blade', level: 1, type: 'Ability', recallCost: 0, text: 'TESTO ORIGINALE CARTA' }, inLoadout: false, tokens: 3, exhausted: true }]
    const k: SceneKit = { id: 'k', name: 'Solo carta', resources: [{ kind: 'card', pcId: 'p', cardId: 'owned' }] }
    const result = kitPrintSections(k, k.resources.map(kitReferenceKey), [pc])
    expect(result.sections[0].text).toBe('TESTO ORIGINALE CARTA')
    expect(JSON.stringify(result)).not.toMatch(/SEGRETO|tokens|exhausted|notes/)
    expect(JSON.parse(JSON.stringify(k))).toEqual(k)
  })
})
