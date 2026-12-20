import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { chainedHpReduction, dreadChainsProblem, endDreadChains, resolveDreadChains, type DreadChainsRequest } from './dreadChains.ts'

const card = (id = 'chains'): PcDomainCard => ({ id, card: { id: 'invented-chains', name: 'Catene della Sofferenza', domain: 'Dread', level: 4, type: 'Spell', recallCost: 2, source: 'import', text: 'Descrizione inventata.' }, inLoadout: true, exhausted: false, tokens: 3, mechanic: 'dread-chains' })
const owner = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'owner', name: 'Possessore inventato', level: 4, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 0, domainCards: [card()], ...patch })
const enemy = (id = 'a', patch: Partial<AdversaryInstance> = {}): AdversaryInstance => ({ id, label: `Avversario inventato ${id}`, template: { ...blankAdversary(), hp: 6 }, hpMarked: 0, stressMarked: 0, conditions: [], acted: false, defeated: false, tokens: 0, notes: '', ...patch })
const fight = (adversaries = [enemy(), enemy('b')]): Combat => ({ id: 'combat', name: 'Scontro inventato', environment: null, startedAt: 0, adversaries })
const request: DreadChainsRequest = { ownerId: 'owner', cardId: 'chains', enemyId: 'a', closeConfirmed: true, eventId: 'cast-1' }
const run = (pcs = [owner()], combat = fight(), req = request, rng = vi.fn(() => 0.5)) => resolveDreadChains(pcs, combat, req, rng)

describe('Catene della Sofferenza: costo, fonte unica e ricast', () => {
  it.each(['petrified', 'weredrake'] as const)('blocca il possessore %s prima di costo e RNG, conservando le Catene precedenti', (curse) => {
    const p = owner({ level: 5, stressMarked: 4, hf: { curse, transformation: 'werewolf', wolfForm: true, favor: 3 }, resources: [{ id: 'other', name: 'Risorsa inventata', source: 'GM', current: 2, max: 2, refresh: 'manual' }] })
    const pcs = [p, owner({ id: 'other' })], combat = fight([enemy('a', { marks: [{ kind: 'chained', pcId: p.id, source: 'dread-chains' }, { kind: 'chained' }] }), enemy('b')]), before = structuredClone({ pcs, combat }), rng = vi.fn(() => 0.5), req = { ...request, enemyId: 'b' }
    expect(dreadChainsProblem(pcs, combat, req)).toMatch(/Pietrificato|Dracoide/)
    const result = run(pcs, combat, req, rng)
    expect(result.problem).toMatch(/Pietrificato|Dracoide/); expect(result.pcs).toBeUndefined(); expect(result.combat).toBeUndefined()
    expect({ pcs, combat }).toEqual(before); expect(rng).not.toHaveBeenCalled()
    expect(chainedHpReduction(combat.adversaries[0])).toBe(1)
    expect(endDreadChains(combat, p.id).adversaries[0].marks).toEqual([{ kind: 'chained' }])
  })

  it('un PG maledetto non blocca il possessore sano o il Dracoide GM bersaglio', () => {
    const p = owner(), cursed = owner({ id: 'cursed', hf: { curse: 'weredrake' } }), pcs = [p, cursed], combat = fight([enemy('a', { cursedPcId: cursed.id })]), before = structuredClone({ pcs, combat }), rng = vi.fn(() => 0.5)
    const result = run(pcs, combat, request, rng)
    expect(result.pcs?.[0].stressMarked).toBe(2); expect(result.pcs?.[1]).toBe(cursed)
    expect(result.combat?.adversaries[0]).toMatchObject({ cursedPcId: cursed.id, marks: [{ kind: 'chained', pcId: p.id, source: 'dread-chains' }] })
    expect({ pcs, combat }).toEqual(before); expect(rng).not.toHaveBeenCalled()
  })

  it('paga soltanto 2 Stress e applica la condizione senza tiro, risorse aggiunte o mutazioni degli ingressi', () => {
    const p = owner({ hope: 1, hf: { focus: 4, feedTokens: 3 }, resources: [{ id: 'other', name: 'Risorsa inventata', source: 'GM', max: 2, current: 1, refresh: 'manual' }] }), other = owner({ id: 'other' }), pcs = [p, other], combat = fight(), rng = vi.fn(() => 0.5), before = structuredClone({ pcs, combat })
    const out = run(pcs, combat, request, rng)
    expect(out.pcs?.[0]).toEqual({ ...p, stressMarked: 2 })
    expect(out.pcs?.[1]).toBe(other)
    expect(out.combat?.adversaries[0].marks).toEqual([{ kind: 'chained', pcId: p.id, source: 'dread-chains' }])
    expect(out.combat?.adversaries[0].conditions).toEqual([])
    expect(out.combat?.adversaries[1]).toBe(combat.adversaries[1])
    expect(out.combat?.resolvedEventIds).toHaveLength(1)
    expect(out.note).toContain('2 Stress')
    expect(rng).not.toHaveBeenCalled()
    expect({ pcs, combat }).toEqual(before)
  })

  it('verifica la copia esatta attiva senza prendere in prestito automatismi da un’altra copia', () => {
    const p = owner({ domainCards: [{ ...card(), mechanic: undefined }, card('other')] })
    expect(run([p]).problem).toMatch(/carta/i)
    expect(run([p], fight(), { ...request, cardId: 'other' }).pcs?.[0].stressMarked).toBe(2)
    for (const selected of [{ ...card(), inLoadout: false }, { ...card(), permanentVault: true }, { ...card(), usage: { max: 1, used: 0, refresh: 'rest', costs: {} } }, { ...card(), card: { ...card().card, name: 'Nome inventato' } }, { ...card(), card: { ...card().card, level: 3 } }, { ...card(), card: { ...card().card, domain: 'Bone' } }, { ...card(), card: { ...card().card, type: 'Ability' } }]) {
      expect(run([owner({ domainCards: [selected as PcDomainCard] })]).problem).toMatch(/carta/i)
    }
    expect(run([owner({ domainCards: [card(), card()] })]).problem).toMatch(/carta/i)
  })

  it('nuovi eventi consentono ricast pagati sullo stesso bersaglio mentre lo stesso invio non si ripete', () => {
    const first = run(), rng = vi.fn(() => 0.5)
    const replay = run(first.pcs!, first.combat!, request, rng)
    expect(replay.problem).toMatch(/già|risolt/i)
    expect(replay.combat).toBeUndefined()
    const recast = run(first.pcs!, first.combat!, { ...request, eventId: 'cast-2' }, rng)
    expect(recast.pcs?.[0].stressMarked).toBe(4)
    expect(recast.combat?.adversaries[0].marks).toHaveLength(1)
    expect(recast.combat?.resolvedEventIds).toHaveLength(2)
    expect(recast.pcs?.[0].domainCards).toEqual(first.pcs?.[0].domainCards)
    expect(rng).not.toHaveBeenCalled()
  })

  it('sostituisce solo la causa gestita del possessore, preservando correzioni manuali e altre fonti', () => {
    const manual = { kind: 'chained' as const, pcId: 'owner' }, other = { kind: 'chained' as const, pcId: 'other', source: 'dread-chains' as const }, unrelated = { kind: 'hexed' as const, pcId: 'owner', tier: 2 }
    const combat = fight([enemy('a', { marks: [{ kind: 'chained', pcId: 'owner', source: 'dread-chains' }, manual, other, unrelated] }), enemy('b', { marks: [{ kind: 'chained' }] })])
    const out = run([owner()], combat, { ...request, enemyId: 'b' })
    expect(out.combat?.adversaries[0].marks).toEqual([manual, other, unrelated])
    expect(out.combat?.adversaries[1].marks).toEqual([{ kind: 'chained' }, { kind: 'chained', pcId: 'owner', source: 'dread-chains' }])
    expect(combat.adversaries[0].marks).toHaveLength(4)
  })

  it('Incatenato riduce una sola volta anche con cause indipendenti, duplicate o manuali', () => {
    expect(chainedHpReduction(enemy())).toBe(0)
    expect(chainedHpReduction(enemy('a', { marks: [{ kind: 'hexed', pcId: 'owner' }] }))).toBe(0)
    expect(chainedHpReduction(enemy('a', { marks: [{ kind: 'chained' }, { kind: 'chained', pcId: 'owner', source: 'dread-chains' }, { kind: 'chained', pcId: 'other', source: 'dread-chains' }] }))).toBe(1)
  })

  it('termina gratuitamente solo le Catene gestite, anche senza un possessore vivo o disponibile', () => {
    const combat = fight([enemy('a', { marks: [{ kind: 'chained', pcId: 'owner', source: 'dread-chains' }, { kind: 'chained', pcId: 'owner' }, { kind: 'chained', pcId: 'other', source: 'dread-chains' }] }), enemy('b')]), before = structuredClone(combat)
    const ended = endDreadChains(combat, 'owner')
    expect(ended.adversaries[0].marks).toEqual([{ kind: 'chained', pcId: 'owner' }, { kind: 'chained', pcId: 'other', source: 'dread-chains' }])
    expect(ended.adversaries[1]).toBe(combat.adversaries[1])
    expect(ended.resolvedEventIds).toEqual(combat.resolvedEventIds)
    expect(endDreadChains(ended, 'missing')).toBe(ended)
    expect(combat).toEqual(before)
  })

  it('l’anteprima rimane pura anche quando il costo finale provocherà Furia Ululante', () => {
    const p = owner({ level: 5, stressMarked: 4, hf: { transformation: 'werewolf', wolfForm: true, focus: 4 } }), pcs = [p], combat = fight(), before = structuredClone({ pcs, combat })
    expect(dreadChainsProblem(pcs, combat, request)).toBeUndefined()
    expect({ pcs, combat }).toEqual(before)
    const rng = vi.fn(() => 0.5), out = run(pcs, combat, request, rng)
    expect(out.pcs?.[0]).toMatchObject({ stressMarked: 6, hpMarked: 1, hf: { transformation: 'werewolf', wolfForm: false, focus: 4 } })
    expect(out.note).toMatch(/Furia Ululante.*33/)
    expect(rng).toHaveBeenCalledTimes(3)
    expect(run(out.pcs!, out.combat!, request, rng).problem).toBeTruthy()
    expect(rng).toHaveBeenCalledTimes(3)
  })

  it('un vecchio flag Forma di Lupo con un’altra trasformazione non attiva Furia né normalizza altre riserve', () => {
    const p = owner({ level: 5, stressMarked: 4, hf: { transformation: 'ghost', wolfForm: true, focus: 4, feedTokens: 3, favor: 8 } }), rng = vi.fn(() => 0.5)
    const out = run([p], fight(), request, rng)
    expect(out.pcs?.[0]).toMatchObject({ stressMarked: 6, hpMarked: p.hpMarked })
    expect(out.pcs?.[0].hf).toEqual(p.hf)
    expect(out.note).not.toContain('Furia Ululante')
    expect(rng).not.toHaveBeenCalled()
    expect(p.stressMarked).toBe(4)
  })

  it('il costo volontario non trabocca in PF e non sostituisce nessuna Catena se manca Stress', () => {
    const pcs = [owner({ stressMarked: 5, hf: { wolfForm: true } })], combat = fight([enemy('a', { marks: [{ kind: 'chained', pcId: 'owner', source: 'dread-chains' }] }), enemy('b')]), rng = vi.fn(() => 0.5), before = structuredClone({ pcs, combat })
    const out = run(pcs, combat, { ...request, enemyId: 'b' }, rng)
    expect(out.pcs).toBeUndefined()
    expect(out.problem).toMatch(/Stress/)
    expect(rng).not.toHaveBeenCalled()
    expect({ pcs, combat }).toEqual(before)
  })

  it('conferme, identità, bersagli e ricevute non validi falliscono prima di costi e RNG', () => {
    const pcs = [owner()], combat = fight(), rng = vi.fn(() => 0.5), before = structuredClone({ pcs, combat })
    for (const patch of [{ closeConfirmed: false }, { closeConfirmed: 'yes' }, { ownerId: '' }, { ownerId: 'missing' }, { cardId: '' }, { enemyId: '' }, { enemyId: 'missing' }, { eventId: '' }, { eventId: 1 }]) {
      expect(run(pcs, combat, { ...request, ...patch } as DreadChainsRequest, rng).problem).toBeTruthy()
    }
    expect(run([...pcs, owner()], combat, request, rng).problem).toBeTruthy()
    expect(run(pcs, fight([enemy(), enemy()]), request, rng).problem).toBeTruthy()
    for (const target of [enemy('a', { defeated: true }), enemy('a', { hpMarked: 6 })]) expect(run(pcs, fight([target]), request, rng).problem).toBeTruthy()
    expect(rng).not.toHaveBeenCalled()
    expect({ pcs, combat }).toEqual(before)
  })

  it('il possessore deve essere capace e avere tracce valide; non inventa limitazioni di classe', () => {
    const rng = vi.fn(() => 0.5)
    for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { stressMarked: NaN }, { stressMarked: -1 }, { stressMax: NaN }]) expect(run([owner(patch)], fight(), request, rng).problem).toBeTruthy()
    expect(run([owner({ classId: 'warrior', subclass: 'Chiamata del Coraggio', coreRules: 'manual' })], fight(), request, rng).pcs?.[0].stressMarked).toBe(2)
    expect(rng).not.toHaveBeenCalled()
  })

  it('lettura e termine non si interrompono per elementi malformati, mentre il lancio li rifiuta senza costi', () => {
    const managed = { kind: 'chained' as const, pcId: 'owner', source: 'dread-chains' as const }, rng = vi.fn(() => 0.5)
    for (const invalid of [null, 1, 'chained', false, []]) {
      const a = enemy('a', { marks: [invalid, managed] as unknown as AdversaryInstance['marks'] }), combat = fight([a]), before = structuredClone(combat)
      expect(chainedHpReduction(a)).toBe(1)
      expect(endDreadChains(combat, 'owner').adversaries[0].marks).toEqual([invalid])
      expect(dreadChainsProblem([owner()], combat, request)).toMatch(/Condizioni/)
      expect(run([owner()], combat, request, rng).pcs).toBeUndefined()
      expect(combat).toEqual(before)
    }
    const nonArray = enemy('a', { marks: {} as AdversaryInstance['marks'] })
    expect(chainedHpReduction(nonArray)).toBe(0)
    expect(run([owner()], fight([nonArray]), request, rng).problem).toMatch(/Condizioni/)
    expect(rng).not.toHaveBeenCalled()
  })

  it('terminare la condizione non cancella la ricevuta e non permette di ripetere un vecchio invio', () => {
    const first = run(), ended = endDreadChains(first.combat!, 'owner'), rng = vi.fn(() => 0.5)
    expect(chainedHpReduction(ended.adversaries[0])).toBe(0)
    expect(run(first.pcs!, ended, request, rng).problem).toMatch(/già|risolt/i)
    expect(run(first.pcs!, ended, { ...request, eventId: 'cast-after-end' }, rng).pcs?.[0].stressMarked).toBe(4)
    expect(rng).not.toHaveBeenCalled()
  })
})
