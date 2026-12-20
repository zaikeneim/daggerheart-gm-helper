import { describe, expect, it, vi } from 'vitest'
import type { DomainCard, PC, PendingDomainChoice } from '../types.ts'
import { newPc } from '../store/core.ts'
import { acquireLevelCards, fulfillDomainChoice, levelCardProblems } from './levelCards.ts'
import { applyLevelUp, levelUpProblems, type LevelUpChoices } from './leveling.ts'

const card = (id: string): DomainCard => ({ id, name: `Carta originale ${id}`, type: 'Spell', domain: 'Codex', level: 1, recallCost: 1, text: 'Testo originale.', source: 'custom' })
const slot = (id: string): PendingDomainChoice => ({ id, level: 3, maxLevel: 3, domains: [{ name: 'Codex', maxLevel: 3 }] })
const hero = (max: number | undefined = 1, active = 1): PC => ({ ...newPc(), id: 'pc', name: 'Mago originale', classId: 'wizard', subclass: '', level: 2,
  ...(max === undefined ? {} : { reanimatedLoadoutMax: max }),
  domainCards: Array.from({ length: active }, (_, i) => ({ id: `owned-${i}`, card: card(`held-${i}`), inLoadout: true, exhausted: true, tokens: 3, usage: { max: 2, used: 2, hopeCost: 1, stressCost: 0, armorCost: 0, refresh: 'rest' } })),
  pendingDomainChoices: [slot('old-pending')],
})
const earned = [card('earned-a'), card('earned-b'), card('earned-c')]
const slots = [slot('a'), slot('b'), slot('c')]

describe('acquisizione carte con dotazione ridotta del Rianimato', () => {
  it('con massimo uno acquisisce tutte le carte guadagnate in riserva senza cambiare usi o carte precedenti', () => {
    const pc = hero(), before = structuredClone(pc), makeId = vi.fn().mockReturnValueOnce('new-a').mockReturnValueOnce('new-b')
    expect(levelCardProblems(pc, slots.slice(0, 2), ['earned-a', 'earned-b'], false, earned)).toEqual([])
    const acquired = acquireLevelCards(pc, slots.slice(0, 2), ['earned-a', 'earned-b'], earned, makeId)
    expect(acquired.domainCards.map((entry) => entry.card.id)).toEqual(['held-0', 'earned-a', 'earned-b'])
    expect(acquired.domainCards.filter((entry) => entry.inLoadout)).toHaveLength(1)
    expect(acquired.domainCards.slice(1)).toEqual([
      { id: 'new-a', card: earned[0], inLoadout: false, exhausted: false, tokens: 0 },
      { id: 'new-b', card: earned[1], inLoadout: false, exhausted: false, tokens: 0 },
    ])
    expect(acquired.domainCards[0]).toBe(pc.domainCards[0])
    expect(acquired.pendingDomainChoices).toEqual(pc.pendingDomainChoices)
    expect(pc).toEqual(before)
  })

  it('con massimo recuperato a tre riempie soltanto due posti liberi e conserva la carta eccedente', () => {
    const pc = hero(3), ids = ['earned-a', 'earned-b', 'earned-c']
    let next = 0
    const acquired = acquireLevelCards(pc, slots, ids, earned, () => `new-${next++}`)
    expect(acquired.domainCards.map((entry) => entry.inLoadout)).toEqual([true, true, true, false])
    expect(acquired.domainCards.map((entry) => entry.card.id)).toEqual(['held-0', ...ids])
  })

  it('senza massimo registrato conserva la capacità normale di cinque', () => {
    const pc = hero(1, 4)
    Object.assign(pc, { reanimatedLoadoutMax: undefined })
    let next = 0
    const acquired = acquireLevelCards(pc, slots.slice(0, 2), ['earned-a', 'earned-b'], earned, () => `new-${next++}`)
    expect(acquired.domainCards.map((entry) => entry.inLoadout)).toEqual([true, true, true, true, true, false])
  })

  it.each([[1, 1, false], [3, 2, true], [3, 3, false]] as const)('la scelta pendente con massimo %s e %s carte conserva la capacità disponibile', (max, active, enters) => {
    const pc = hero(max, active), makeId = vi.fn(() => 'fulfilled')
    pc.pendingDomainChoices!.push(slot('other-pending'))
    const before = structuredClone(pc), result = fulfillDomainChoice(pc, 'old-pending', earned[0], makeId)
    expect(result.pc?.domainCards.at(-1)).toEqual({ id: 'fulfilled', card: earned[0], inLoadout: enters, exhausted: false, tokens: 0 })
    expect(result.pc?.pendingDomainChoices?.map((choice) => choice.id)).toEqual(['other-pending'])
    expect(result.pc?.domainCards.slice(0, active)).toEqual(before.domainCards)
    expect(makeId).toHaveBeenCalledTimes(1)
    expect(pc).toEqual(before)
    expect(fulfillDomainChoice(result.pc!, 'old-pending', earned[1], makeId).pc).toBeUndefined()
    expect(makeId).toHaveBeenCalledTimes(1)
  })

  it.each([0, 6, 2.5, NaN, null])('un massimo invalido (%s) blocca preflight e completamento prima di allocare identificativi', (max) => {
    const pc = hero(), makeId = vi.fn(() => 'unauthorized')
    Object.assign(pc, { reanimatedLoadoutMax: max })
    const before = structuredClone(pc)
    expect(levelCardProblems(pc, [slots[0]], ['earned-a'], false, earned)).toEqual([expect.stringContaining('Dotazione massima')])
    expect(levelCardProblems(pc, [slots[0]], [], true, earned)).toEqual([expect.stringContaining('Dotazione massima')])
    expect(fulfillDomainChoice(pc, 'old-pending', earned[0], makeId)).toEqual({ problem: expect.stringContaining('Dotazione massima') })
    expect(makeId).not.toHaveBeenCalled()
    expect(pc).toEqual(before)
  })

  it('il chiamante diretto conserva le carte guadagnate in riserva anche con massimo invalido', () => {
    const pc = hero()
    Object.assign(pc, { reanimatedLoadoutMax: null })
    let next = 0
    const acquired = acquireLevelCards(pc, slots, ['earned-a', '', 'earned-c'], earned, () => `new-${next++}`)
    expect(acquired.domainCards.map((entry) => entry.card.id)).toEqual(['held-0', 'earned-a', 'earned-c'])
    expect(acquired.domainCards.slice(1).every((entry) => !entry.inLoadout)).toBe(true)
    expect(acquired.pendingDomainChoices?.map((choice) => choice.id)).toEqual(['old-pending', 'b'])
    expect(pc.domainCards).toHaveLength(1)
  })

  it('l’avanzamento completo mette la carta guadagnata in riserva quando il massimo uno è pieno', () => {
    const pc = hero(), picks = [{ tier: 2, id: 'hp' }, { tier: 2, id: 'stress' }] as const
    const choices: LevelUpChoices = { newExperience: '', traits: [], experiences: [], cards: { ids: ['earned-a'], defer: false } }
    expect(levelUpProblems(pc, [...picks], choices, earned)).toEqual([])
    const result = applyLevelUp(pc, [...picks], choices, earned, () => 'level-earned')
    expect(result.patch.level).toBe(3)
    expect(result.patch.domainCards?.at(-1)).toMatchObject({ id: 'level-earned', inLoadout: false })
    expect(result.patch.domainCards?.filter((entry) => entry.inLoadout)).toHaveLength(1)
  })

  it('l’avanzamento completo rifiuta il massimo invalido senza allocare carte', () => {
    const pc = hero(), makeId = vi.fn(() => 'unauthorized')
    Object.assign(pc, { reanimatedLoadoutMax: null })
    const choices: LevelUpChoices = { newExperience: '', traits: [], experiences: [], cards: { ids: ['earned-a'], defer: false } }
    expect(() => applyLevelUp(pc, [{ tier: 2, id: 'hp' }, { tier: 2, id: 'stress' }], choices, earned, makeId)).toThrow('Dotazione massima')
    expect(makeId).not.toHaveBeenCalled()
  })
})
