import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { prepareCooperation, settleCooperation, type CooperationRequest, type CooperativeActor } from './cooperation.ts'

/** Esperienze e dadi A Raccolta inventati, dadi della Dualità al tavolo. */
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Eroe ${id}`, classId: 'warrior', subclass: '', level: 5, coreRules: 'manual', hope: 5, stressMax: 6, stressMarked: 0, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, experiences: [{ name: 'Mestiere inventato', bonus: 2 }, { name: 'Ricordo inventato', bonus: 3 }], domainCards: [], ...patch })
const actor = (id: string, patch: Partial<CooperativeActor> = {}): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 3 }, ...patch })
const request = (mode: CooperationRequest['mode'], actors: CooperativeActor[]): CooperationRequest => ({ mode, confirmed: true, difficulty: 10, actors })
const rally = (sides: 6 | 8 = 6) => ({ classState: { rallyDice: [{ id: 'rally-1', sides }] } }) as Partial<PC>

describe('Esperienze nei tiri cooperativi', () => {
  it('Combinato: ciascuno paga le proprie Esperienze e le somma solo al proprio tiro', () => {
    const pcs = [hero('a'), hero('b')], before = structuredClone(pcs)
    const draft = prepareCooperation(pcs, request('tag', [actor('a', { experiences: [0] }), actor('b', { experiences: [0, 1] })]), () => 0).draft!
    expect(draft.rolls.map((r) => r.total)).toEqual([13, 16])
    // a: 3 Speranze del Combinato + 1 Esperienza; b: 2 Esperienze, nulla trasferito all'iniziatore
    expect(draft.pcs.map((p) => p.hope)).toEqual([1, 3])
    expect(draft.costs.join(' ')).toContain('Eroe b: Esperienze Mestiere inventato, Ricordo inventato, 2 Speranza, +5')
    expect(pcs).toEqual(before)
    const settled = settleCooperation(draft, pcs, 1)
    expect(settled.pcs?.map((p) => p.hope)).toEqual([2, 4])
  })

  it('Gruppo: la reazione dell’alleato usa la sua Esperienza; l’Aiuto non può usarne', () => {
    const group = prepareCooperation([hero('a'), hero('b')], request('group', [actor('a'), actor('b', { experiences: [1] })]), () => 0).draft!
    expect(group.rolls[1].total).toBe(14)
    expect(group.pcs.map((p) => p.hope)).toEqual([5, 4])
    expect(prepareCooperation([hero('a'), hero('b')], request('help', [actor('a'), actor('b', { experiences: [0], table: undefined })]), () => 0).problem).toContain('dado Aiuto')
  })

  it('Esperienza inesistente o Speranza insufficiente: nessun tiro', () => {
    expect(prepareCooperation([hero('a'), hero('b')], request('tag', [actor('a', { experiences: [5] }), actor('b')]), () => 0).problem).toContain('Esperienze')
    expect(prepareCooperation([hero('a', { hope: 3 }), hero('b')], request('tag', [actor('a', { experiences: [0] }), actor('b')]), () => 0).problem).toContain('Speranza')
  })
})

describe('A Raccolta nei tiri cooperativi', () => {
  it('il dado del partecipante si aggiunge al suo tiro e si spende con la conferma', () => {
    const pcs = [hero('a'), hero('b', rally())]
    expect(prepareCooperation(pcs, request('tag', [actor('a'), actor('b', { rallyDieId: 'rally-1' })]), () => 0).problem).toContain('dadi extra')
    expect(prepareCooperation(pcs, request('tag', [actor('a'), actor('b', { rallyDieId: 'rally-1', table: { hope: 8, fear: 3, extra: 7 } })]), () => 0).problem).toContain('dadi extra')
    const draft = prepareCooperation(pcs, request('tag', [actor('a'), actor('b', { rallyDieId: 'rally-1', table: { hope: 8, fear: 3, extra: 4 } })]), () => 0).draft!
    expect(draft.rolls[1]).toMatchObject({ extra: 4, total: 15 })
    expect(draft.pcs[1].classState?.rallyDice).toEqual([])
    expect(pcs[1].classState?.rallyDice).toHaveLength(1)
    const app = prepareCooperation(pcs, request('tag', [actor('a'), actor('b', { rallyDieId: 'rally-1', table: undefined })]), () => 0.99).draft!
    expect(app.rolls[1].extra).toBe(6)
  })

  it('non va sul dado Aiuto e non esiste due volte', () => {
    const pcs = [hero('a'), hero('b', rally())]
    expect(prepareCooperation(pcs, request('help', [actor('a'), actor('b', { rallyDieId: 'rally-1', table: undefined })]), () => 0).problem).toContain('A Raccolta')
    expect(prepareCooperation(pcs, request('tag', [actor('a', { rallyDieId: 'rally-1' }), actor('b')]), () => 0).problem).toContain('A Raccolta')
  })
})
