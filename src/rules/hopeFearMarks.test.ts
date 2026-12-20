import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { applyHfMark, type HfMarkRequest } from './hopeFearMarks.ts'
import { hexPenalty } from './hopeFear.ts'
const enemy = (id = 'e'): AdversaryInstance => ({ id, label: 'Sentinella inventata', template: { ...blankAdversary(), hp: 5 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })
const fight = (adversaries = [enemy()]): Combat => ({ id: 'c', name: 'Prova originale', adversaries, environment: null, startedAt: 0 })
const assassin = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'assassin', ...patch })
const request = (patch: Partial<HfMarkRequest> = {}): HfMarkRequest => ({ enemyId: 'e', ownerId: 'p', kind: 'markedForDeath', mode: 'ability', confirmed: true, weaponHitConfirmed: true, ...patch })
describe('Marchiare a Morte e Maledizione: attivazione distinta dalla correzione GM', () => {
  it('rifiuta prima di ogni mutazione costi insufficienti, colpi non confermati e fonti errate', () => {
    const p = assassin({ stressMax: 3, stressMarked: 3 }), c = fight(), rng = vi.fn(() => 0)
    expect(applyHfMark([p], c, request(), rng).problem).toContain('Stress')
    expect(applyHfMark([assassin()], c, request({ weaponHitConfirmed: false }), rng).problem).toContain('arma')
    expect(applyHfMark([assassin({ classId: 'bard' })], c, request(), rng).problem).toContain('classe')
    expect(applyHfMark([assassin()], c, request({ kind: 'drained' }), rng).problem).toContain('manuale')
    expect(p.hpMarked).toBe(0); expect(c.adversaries[0].marks).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })
  it('paga un solo Stress, sposta solo il proprio Marchio e non ripaga un duplicato', () => {
    const p = assassin({ level: 5 }), other = assassin({ id: 'q' })
    const c = fight([{ ...enemy('old'), marks: [{ kind: 'markedForDeath', pcId: 'p', tier: 2 }, { kind: 'markedForDeath', pcId: 'q', tier: 1 }] }, enemy()])
    const r = applyHfMark([p, other], c, request())
    expect(r.pcs?.[0].stressMarked).toBe(1); expect(r.pcs?.[1]).toBe(other)
    expect(r.combat?.adversaries[0].marks).toEqual([{ kind: 'markedForDeath', pcId: 'q', tier: 1 }])
    expect(r.combat?.adversaries[1].marks).toEqual([{ kind: 'markedForDeath', pcId: 'p', tier: 3 }])
    expect(applyHfMark(r.pcs!, r.combat!, request()).pcs).toBeUndefined()
  })
  it('limite della Maledizione bloccante, indipendente per Strega; sconfitte non contate', () => {
    const p = assassin({ classId: 'witch', spellcastTrait: 'knowledge', traits: { ...newPc().traits, knowledge: 1 } })
    const c = fight([{ ...enemy('old'), marks: [{ kind: 'hexed', pcId: 'p', tier: 1 }] }, enemy()])
    expect(applyHfMark([p], c, request({ kind: 'hexed' })).problem).toContain('limite')
    c.adversaries[0].defeated = true
    const r = applyHfMark([p], c, request({ kind: 'hexed' }))
    expect(r.pcs?.[0].stressMarked).toBe(1)
    const next = { ...r.combat!.adversaries[1], marks: [...r.combat!.adversaries[1].marks!, { kind: 'hexed' as const, pcId: 'other', tier: 3 }] }
    expect(hexPenalty(next)).toBe(3)
  })
  it('multiclasse valida, ultimo Stress provoca Furia, personaggi incapaci bloccati', () => {
    const p = assassin({ classId: 'wizard', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: 'agility' }, stressMax: 3, stressMarked: 2, hf: { transformation: 'werewolf', wolfForm: true } })
    const r = applyHfMark([p], fight(), request(), () => 0)
    expect(r.pcs?.[0]).toMatchObject({ stressMarked: 3, hpMarked: 0, hf: { wolfForm: false } }); expect(r.note).toContain('Furia Ululante')
    for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: p.hpMax }]) expect(applyHfMark([{ ...p, ...patch }], fight(), request()).pcs).toBeUndefined()
  })
  it('correzione GM richiede motivazione e conferma, non paga né attiva Furia', () => {
    const p = assassin({ stressMax: 3, stressMarked: 3 }), c = fight(), rng = vi.fn(() => 0)
    expect(applyHfMark([p], c, request({ mode: 'manual' }), rng).pcs).toBeUndefined()
    const r = applyHfMark([p], c, request({ mode: 'manual', reason: 'Costo già registrato al tavolo' }), rng)
    expect(r.pcs?.[0]).toBe(p); expect(r.note).toContain('Correzione GM'); expect(r.note).toContain('Costo già registrato')
    expect(rng).not.toHaveBeenCalled()
    expect(applyHfMark([], c, request({ mode: 'manual', ownerId: undefined, kind: 'drained', reason: 'Già risolto', confirmed: true })).combat?.adversaries[0].marks).toEqual([{ kind: 'drained', pcId: undefined, tier: undefined }])
  })
  it('nessuna applicazione su bersagli mancanti, sconfitti o senza conferma', () => {
    const p = assassin(), c = fight()
    for (const patch of [{ enemyId: 'gone' }, { ownerId: 'gone' }, { confirmed: false }]) expect(applyHfMark([p], c, request(patch)).combat).toBeUndefined()
    c.adversaries[0].defeated = true
    expect(applyHfMark([p], c, request()).combat).toBeUndefined()
  })
})
