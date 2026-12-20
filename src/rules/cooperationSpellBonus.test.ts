import { describe, expect, it, vi } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { pcStats } from './equipment.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor, type CooperationRequest } from './cooperation.ts'

const hero = (id: string, bonus: number, patch: Partial<PC> = {}): PC => {
  const base = newPc()
  return { ...base, id, name: `Incantatore originale ${id}`, hope: 4, classId: 'warrior', subclass: '',
    traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 },
    armor: { ...base.armor!, feature: `${bonus >= 0 ? '+' : ''}${bonus} ai Tiri Incantesimo` }, ...patch }
}
const actor = (id: string, patch: Partial<CooperativeActor> = {}): CooperativeActor => ({ id, trait: 'knowledge', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 6, fear: 2 }, ...patch })
const request = (mode: CooperationRequest['mode'], actors: CooperativeActor[]): CooperationRequest => ({ mode, actors, confirmed: true, difficulty: 10 })
const malformedSpell = (id: string): PC => {
  const pc = hero(id, 0), huge = '9'.repeat(400)
  pc.armor = { ...pc.armor!, feature: `+${huge} ai Tiri Incantesimo; -${huge} ai Tiri Incantesimo; +1 to Evasion` }
  return pc
}

describe('bonus Incantesimo nel tiro cooperativo', () => {
  it.each([3, -2])('include il bonus %s del beneficiario, senza sommare il bonus del dado Aiuto', (bonus) => {
    const pcs = [hero('leader', bonus), hero('helper', 7)], rng = vi.fn(() => 0)
    const draft = prepareCooperation(pcs, request('help', [actor('leader', { spell: true }), actor('helper', { spell: true, helpValue: 4 })]), rng).draft!
    expect(draft.rolls).toHaveLength(1)
    expect(draft.rolls[0]).toMatchObject({ modifier: bonus, advantageApplied: 4, total: 12 + bonus })
    expect(draft.pcs.map((pc) => pc.hope)).toEqual([4, 3])
    expect(pcs.map((pc) => pc.hope)).toEqual([4, 4])
    expect(rng).not.toHaveBeenCalled()
  })

  it('conserva i bonus distinti dei due incantesimi combinati e applica l’esito una volta sola', () => {
    const pcs = [hero('a', 3), hero('b', -2)], rng = vi.fn(() => 0)
    const draft = prepareCooperation(pcs, request('tag', [actor('a', { spell: true }), actor('b', { spell: true })]), rng).draft!
    expect(draft.rolls.map((roll) => roll.modifier)).toEqual([3, -2])
    expect(draft.rolls.map((roll) => roll.total)).toEqual([11, 6])
    expect(draft.rolls.map((roll) => roll.success)).toEqual([true, false])
    const settled = settleCooperation(draft, pcs, 0, rng)
    expect(settled.roll).toMatchObject({ modifier: 3, total: 11 })
    expect(settled.pcs?.map((pc) => pc.hope)).toEqual([2, 5])
    expect(settleCooperation(draft, settled.pcs!, 0, rng).problem).toMatch(/cambiate/)
    expect(rng).not.toHaveBeenCalled()
  })

  it('applica il bonus al tiro di ciascun partecipante di Gruppo prima della reazione +1/−1', () => {
    const pcs = [hero('leader', 3), hero('positive', 4), hero('negative', -2)]
    const draft = prepareCooperation(pcs, request('group', pcs.map((pc) => actor(pc.id, { spell: true })))).draft!
    expect(draft.rolls.map((roll) => roll.modifier)).toEqual([3, 4, -2])
    expect(draft.rolls.map((roll) => roll.total)).toEqual([11, 12, 6])
    expect(draft.rolls.map((roll) => roll.success)).toEqual([true, true, false])
  })

  it('non applica il bonus degli incantesimi agli altri tiri, anche se l’equipaggiamento lo concede', () => {
    const pcs = [hero('a', 4), hero('b', -2)]
    const draft = prepareCooperation(pcs, request('tag', [actor('a'), actor('b', { spell: false })])).draft!
    expect(draft.rolls.map((roll) => roll.modifier)).toEqual([0, 0])
    expect(draft.rolls.map((roll) => roll.total)).toEqual([8, 8])
  })

  it('somma tratto effettivo, modificatore manuale e bonus Incantesimo una sola volta', () => {
    const pc = hero('a', 2)
    pc.traits.knowledge = 1
    pc.armor!.feature += '; +1 alla Conoscenza'
    expect(pcStats(pc)).toMatchObject({ traits: { knowledge: 2 }, spellcastBonus: 2 })
    const draft = prepareCooperation([pc, hero('b', 0)], request('tag', [actor('a', { spell: true, modifier: 3 }), actor('b')])).draft!
    expect(draft.rolls[0]).toMatchObject({ modifier: 7, total: 15 })
  })

  it.each(['tag', 'group'] as const)('rifiuta un bonus Incantesimo NaN nel secondo tiro %s prima del primo dado', (mode) => {
    const pcs = [hero('a', 0), malformedSpell('b')], rng = vi.fn(() => 0), before = structuredClone(pcs)
    expect(pcStats(pcs[1]).spellcastBonus).toBeNaN()
    const result = prepareCooperation(pcs, request(mode, [actor('a', { table: undefined }), actor('b', { spell: true, table: undefined })]), rng)
    expect(result.problem).toMatch(/modificator|bonus/i)
    expect(result.draft).toBeUndefined()
    expect(pcs).toEqual(before)
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([NaN, Infinity, 0.5])('rifiuta il tratto effettivo non intero %s prima del primo dado', (knowledge) => {
    const pc = hero('b', 2); pc.traits.knowledge = knowledge
    const rng = vi.fn(() => 0), pcs = [hero('a', 0), pc]
    expect(prepareCooperation(pcs, request('tag', [actor('a', { table: undefined }), actor('b', { spell: true, table: undefined })]), rng).problem).toMatch(/modificator|bonus/i)
    expect(rng).not.toHaveBeenCalled()
  })

  it('ignora il bonus Incantesimo non pertinente dell’aiutante, che non tira Dualità', () => {
    const pcs = [hero('a', 0), malformedSpell('b')]
    const draft = prepareCooperation(pcs, request('help', [actor('a'), actor('b', { spell: true, helpValue: 3 })])).draft!
    expect(draft.rolls[0]).toMatchObject({ modifier: 0, total: 11 })
  })
})
