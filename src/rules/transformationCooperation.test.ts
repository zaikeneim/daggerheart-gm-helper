import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { cooperationBurdenIds, prepareCooperation, settleCooperation, type CooperationRequest, type CooperativeActor } from './cooperation.ts'
import { hfOf } from './hopeFear.ts'
import { transformationRoll } from './transformationRoll.ts'

/** Personaggi inventati con trasformazioni Hope & Fear; dadi al tavolo per risultati certi. */
const hero = (id: string, hf: Partial<ReturnType<typeof hfOf>> = {}): PC => {
  const base: PC = { ...newPc(), id, name: `Eroe ${id}`, classId: 'warrior', subclass: '', level: 5, coreRules: 'manual', hope: 5, stressMax: 6, stressMarked: 0, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, domainCards: [] }
  return { ...base, hf: { ...hfOf(base), ...hf } }
}
const vampire = (id: string, feedTokens: number) => hero(id, { transformation: 'vampire', feedTokens })
const demigod = (id: string) => hero(id, { transformation: 'demigod' })
const wolf = (id: string) => hero(id, { transformation: 'werewolf', wolfForm: true })
const actor = (id: string, patch: Partial<CooperativeActor> = {}): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 3 }, ...patch })
const request = (mode: CooperationRequest['mode'], actors: CooperativeActor[], difficulty = 10): CooperationRequest => ({ mode, confirmed: true, difficulty, actors })

describe('preparazione condivisa delle trasformazioni', () => {
  it('azione, reazione e Aiuto ricevono soltanto ciò che la regola prevede', () => {
    expect(transformationRoll(demigod('d'), 'action').modifier).toBe(1)
    expect(transformationRoll(demigod('d'), 'reaction').modifier).toBe(1)
    expect(transformationRoll(demigod('d'), 'help').modifier).toBe(0)
    expect(transformationRoll(vampire('v', 0), 'action').disadvantage).toBe(1)
    expect(transformationRoll(vampire('v', 0), 'reaction').disadvantage).toBe(1)
    expect(transformationRoll(vampire('v', 0), 'help').disadvantage).toBe(0)
    expect(transformationRoll(vampire('v', 2), 'action', { feed: true })).toMatchObject({ fearSides: 20, feed: true })
    expect(transformationRoll(vampire('v', 2), 'reaction', { feed: true }).problem).toContain('Nutrirsi')
    expect(transformationRoll(vampire('v', 0), 'action', { feed: true }).problem).toContain('gettone')
    expect(transformationRoll(wolf('w'), 'action', { attack: true })).toMatchObject({ rollDice: '1d10', damageExtras: ['1d10'] })
    expect(transformationRoll(wolf('w'), 'action').rollDice).toBe('')
    // l'ultimo Stress pagato prima del tiro chiude la forma: niente d10
    expect(transformationRoll({ ...wolf('w'), stressMarked: 5 }, 'action', { attack: true, stressBeforeRoll: 1 }).rollDice).toBe('')
  })
})

describe('trasformazioni nei tiri cooperativi', () => {
  it('Vampiro con due gettoni: Nutrirsi accetta la Paura d20 nel Combinato e consuma un gettone solo nella bozza', () => {
    const pcs = [vampire('a', 2), hero('b')], before = structuredClone(pcs)
    const withFeed = prepareCooperation(pcs, request('tag', [actor('a', { feed: true, table: { hope: 8, fear: 20 } }), actor('b')]), () => 0)
    expect(withFeed.problem).toBeUndefined()
    expect(withFeed.draft!.rolls[0]).toMatchObject({ fear: 20, fearSides: 20 })
    expect(hfOf(withFeed.draft!.pcs[0]).feedTokens).toBe(1)
    expect(withFeed.draft!.costs.join(' ')).toContain('Nutrirsi')
    expect(pcs).toEqual(before)
    expect(prepareCooperation(pcs, request('tag', [actor('a', { table: { hope: 8, fear: 20 } }), actor('b')]), () => 0).problem).toContain('d20')
  })

  it('Vampiro senza gettoni: svantaggio al tiro azione cooperativo, non al dado Aiuto', () => {
    const lead = prepareCooperation([vampire('a', 0), hero('b')], request('tag', [actor('a', { table: { hope: 8, fear: 3, advantageDie: 4 } }), actor('b')]), () => 0)
    expect(lead.problem).toBeUndefined()
    expect(lead.draft!.rolls[0]).toMatchObject({ advantageApplied: -4, total: 7 })
    expect(prepareCooperation([vampire('a', 0), hero('b')], request('tag', [actor('a'), actor('b')]), () => 0).problem).toContain('d6')
    const helper = prepareCooperation([hero('a'), vampire('b', 0)], request('help', [actor('a', { table: { hope: 8, fear: 3, advantageDie: 1 } }), actor('b', { helpValue: 5, table: undefined })]), () => 0)
    expect(helper.problem).toBeUndefined()
    expect(helper.draft!.rolls[0].advantageApplied).toBe(5)
    expect(prepareCooperation([hero('a'), vampire('b', 2)], request('help', [actor('a'), actor('b', { feed: true, table: undefined })]), () => 0).problem).toContain('Nutrirsi')
  })

  it('Semidio: +1 al tiro azione e alla reazione del Gruppo, nulla sul dado Aiuto', () => {
    const tag = prepareCooperation([demigod('a'), hero('b')], request('tag', [actor('a'), actor('b')]), () => 0)
    expect(tag.draft!.rolls.map((r) => r.total)).toEqual([12, 11])
    const group = prepareCooperation([hero('a'), demigod('b')], request('group', [actor('a'), actor('b')]), () => 0)
    expect(group.draft!.rolls[1].total).toBe(12)
    const help = prepareCooperation([hero('a'), demigod('b')], request('help', [actor('a', { table: { hope: 8, fear: 3, advantageDie: 1 } }), actor('b', { helpValue: 2, table: undefined })]), () => 0)
    expect(help.draft!.rolls[0].total).toBe(13)
  })

  it('Forma di Lupo: +1d10 al tiro d’attacco dichiarato e al danno, mai a un dado Aiuto', () => {
    const pcs = [wolf('a'), hero('b')]
    expect(prepareCooperation(pcs, request('tag', [actor('a', { attack: true }), actor('b')]), () => 0).problem).toContain('d10')
    const attack = prepareCooperation(pcs, request('tag', [actor('a', { attack: true, table: { hope: 8, fear: 3, extra: 7 } }), actor('b')]), () => 0)
    expect(attack.problem).toBeUndefined()
    expect(attack.draft!.rolls[0]).toMatchObject({ extra: 7, total: 18 })
    expect(attack.draft!.notes.join(' ')).toContain('Forma di Lupo')
    const plain = prepareCooperation(pcs, request('tag', [actor('a'), actor('b')]), () => 0)
    expect(plain.draft!.rolls[0]).toMatchObject({ extra: 0, total: 11 })
    expect(prepareCooperation([hero('a'), wolf('b')], request('help', [actor('a'), actor('b', { attack: true, table: undefined })]), () => 0).problem).toContain('attacco')
  })

  it('Fardello della Divinità: Stress o Paura del Semidio che ha fallito, scelta obbligatoria e unica', () => {
    const pcs = [demigod('a'), hero('b')]
    const failed = prepareCooperation(pcs, request('tag', [actor('a', { table: { hope: 2, fear: 5 } }), actor('b', { table: { hope: 3, fear: 4 } })], 20), () => 0).draft!
    expect(cooperationBurdenIds(failed, 0)).toEqual(['a'])
    expect(settleCooperation(failed, pcs, 0).problem).toContain('Fardello')
    const fear = settleCooperation(failed, pcs, 0, () => 0, { burdens: { a: 'fear' } })
    expect(fear.problem).toBeUndefined()
    expect(fear.fear).toBe(3)
    expect(fear.notes?.join(' ')).toContain('Fardello della Divinità, 1 Paura')
    const stress = settleCooperation(failed, pcs, 0, () => 0, { burdens: { a: 'stress' } })
    expect(stress.pcs?.find((p) => p.id === 'a')?.stressMarked).toBe(1)
    expect(stress.pcs?.find((p) => p.id === 'b')?.stressMarked).toBe(0)
    expect(stress.fear).toBe(2)
    // un successo non chiede nulla
    const won = prepareCooperation(pcs, request('tag', [actor('a'), actor('b')], 5), () => 0).draft!
    expect(cooperationBurdenIds(won, 0)).toEqual([])
  })

  it('nel Gruppo il Fardello riguarda la reazione fallita del Semidio, non il leader riuscito', () => {
    const group = [hero('a'), demigod('b')]
    const draft = prepareCooperation(group, request('group', [actor('a', { table: { hope: 9, fear: 3 } }), actor('b', { table: { hope: 1, fear: 2 } })], 11), () => 0).draft!
    expect(draft.rolls.map((r) => r.success)).toEqual([true, false])
    expect(cooperationBurdenIds(draft, 0)).toEqual(['b'])
    const settled = settleCooperation(draft, group, 0, () => 0, { burdens: { b: 'stress' } })
    expect(settled.pcs?.find((p) => p.id === 'b')?.stressMarked).toBe(1)
  })
})
