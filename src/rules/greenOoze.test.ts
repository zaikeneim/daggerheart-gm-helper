import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat } from '../types.ts'
import { rollDamage } from './dice.ts'
import { addOilDamage, applyOilCorrosion, oilCorroded, OIL_CORROSION_PREFIX } from './greenOoze.ts'

const adversary = (id: string): AdversaryInstance => ({ id, label: `Guardia ${id}`, template: { id: `template-${id}`, name: 'Guardia inventata', tier: 1, type: 'Standard', description: '', motives: '', difficulty: 12, major: 8, severe: 16, hp: 5, stress: 3, atk: 1, attackName: 'Arma inventata', range: 'Melee', damage: 'd6+1', damageType: 'phy', experiences: [], features: [], source: 'custom' }, hpMarked: 1, stressMarked: 0, conditions: ['hidden'], defeated: false, acted: false, tokens: 0, notes: '' })
const fight = (): Combat => ({ id: 'combat', name: 'Prova', startedAt: 0, environment: null, adversaries: [adversary('a'), adversary('b')] })

describe('Olio di Melma Verde: corrosione', () => {
  it('aggiunge una fonte distinta senza cambiare PF, soglie, modello o altri effetti', () => {
    const combat = fight(), target = combat.adversaries[0]
    target.effects = [{ id: 'other', name: 'Causa indipendente', source: 'GM', conditions: ['vulnerable'] }]
    const before = structuredClone(combat), result = applyOilCorrosion(combat, 'pc:1', 'weapon:1', 'a', 'attack:1')
    expect('combat' in result).toBe(true)
    if (!('combat' in result)) return
    const changed = result.combat.adversaries[0]
    expect(changed).toMatchObject({ hpMarked: 1, conditions: ['hidden'], effects: [target.effects[0], { id: `${OIL_CORROSION_PREFIX}pc%3A1:weapon%3A1`, name: 'Corroso', source: 'Olio di Melma Verde', conditions: [] }] })
    expect(changed.template).toBe(target.template)
    expect(result.combat.adversaries[1]).toBe(combat.adversaries[1])
    expect(result.combat.resolvedEventIds).toHaveLength(1)
    expect(oilCorroded(changed)).toBe(true)
    expect(combat).toEqual(before)
  })

  it('ripetere lo stesso evento è un no-op, anche dopo la sconfitta del bersaglio', () => {
    const first = applyOilCorrosion(fight(), 'pc', 'weapon', 'a', 'attack')
    if (!('combat' in first)) throw new Error(first.problem)
    first.combat.adversaries[0].defeated = true
    const repeated = applyOilCorrosion(first.combat, 'pc', 'weapon', 'a', 'attack')
    expect(repeated).toEqual({ combat: first.combat, note: '' })
    expect('combat' in repeated && repeated.combat).toBe(first.combat)
    expect(first.combat.resolvedEventIds).toHaveLength(1)
    expect(first.combat.adversaries[0].effects).toHaveLength(1)
  })

  it('lo stesso evento non può essere riassegnato a un altro bersaglio', () => {
    const first = applyOilCorrosion(fight(), 'pc', 'weapon', 'a', 'attack')
    if (!('combat' in first)) throw new Error(first.problem)
    const before = structuredClone(first.combat)
    expect(applyOilCorrosion(first.combat, 'pc', 'weapon', 'b', 'attack')).toHaveProperty('problem')
    expect(first.combat).toEqual(before)
  })

  it('Corroso non si riapplica da altre armi o PG e basta una rimozione del GM', () => {
    let combat = fight()
    combat.adversaries[0].effects = [{ id: 'other', name: 'Causa indipendente', source: 'GM', conditions: ['vulnerable'] }]
    let firstTarget: AdversaryInstance | undefined
    for (const [owner, weapon, event] of [['pc1', 'w1', 'one'], ['pc2', 'w1', 'two'], ['pc1', 'w2', 'three'], ['pc1', 'w1', 'four']]) {
      const result = applyOilCorrosion(combat, owner, weapon, 'a', event)
      if (!('combat' in result)) throw new Error(result.problem)
      combat = result.combat
      firstTarget ??= combat.adversaries[0]
      expect(combat.adversaries[0]).toBe(firstTarget)
    }
    expect(combat.adversaries[0].effects).toHaveLength(2)
    expect(combat.adversaries[0].effects?.filter((effect) => effect.name === 'Corroso')).toHaveLength(1)
    expect(oilCorroded(combat.adversaries[0])).toBe(true)
    expect(combat.adversaries[0].template).toMatchObject({ major: 8, severe: 16 })
    expect(combat.resolvedEventIds).toHaveLength(4)
    combat.adversaries[0] = { ...combat.adversaries[0], effects: combat.adversaries[0].effects?.filter((effect) => effect.name !== 'Corroso') }
    expect(oilCorroded(combat.adversaries[0])).toBe(false)
    expect(combat.adversaries[0]).toMatchObject({ conditions: ['hidden'], effects: [{ id: 'other', conditions: ['vulnerable'] }] })
    const fresh = applyOilCorrosion(combat, 'pc2', 'w2', 'a', 'five')
    if (!('combat' in fresh)) throw new Error(fresh.problem)
    expect(fresh.combat.adversaries[0].effects?.filter((effect) => effect.name === 'Corroso')).toHaveLength(1)
  })

  it('mantiene solo le ultime 200 ricevute senza cambiare lo stato precedente', () => {
    const combat = fight()
    combat.resolvedEventIds = Array.from({ length: 205 }, (_, index) => `other:${index}`)
    const before = structuredClone(combat), result = applyOilCorrosion(combat, 'pc', 'weapon', 'a', 'attack')
    if (!('combat' in result)) throw new Error(result.problem)
    expect(result.combat.resolvedEventIds).toHaveLength(200)
    expect(result.combat.resolvedEventIds?.slice(0, -1)).toEqual(combat.resolvedEventIds.slice(-199))
    expect(combat).toEqual(before)
    expect(applyOilCorrosion(result.combat, 'pc', 'weapon', 'a', 'attack')).toEqual({ combat: result.combat, note: '' })
  })

  it.each(['combat', 'owner', 'weapon', 'target', 'event'])('%s: rifiuta ID oltre 240 caratteri senza mutazioni', (field) => {
    const combat = fight(), long = 'x'.repeat(241)
    if (field === 'combat') combat.id = long
    const before = structuredClone(combat)
    const result = applyOilCorrosion(combat, field === 'owner' ? long : 'pc', field === 'weapon' ? long : 'weapon', field === 'target' ? long : 'a', field === 'event' ? long : 'attack')
    expect(result).toHaveProperty('problem', 'Identità dello scontro, dell’olio o del bersaglio non valida.')
    expect(combat).toEqual(before)
  })

  it('accetta ID di 240 caratteri anche dopo aver salvato la loro ricevuta composta', () => {
    const combat = fight(), id = 'x'.repeat(240)
    combat.adversaries[0].id = id
    const first = applyOilCorrosion(combat, id, id, id, id)
    if (!('combat' in first)) throw new Error(first.problem)
    const next = applyOilCorrosion(first.combat, id, id, id, 'next')
    if (!('combat' in next)) throw new Error(next.problem)
    expect(next.combat.resolvedEventIds).toHaveLength(2)
    expect(next.combat.adversaries[0]).toBe(first.combat.adversaries[0])
  })

  it.each(['missing', 'defeated', 'no-hp', 'duplicate-id', 'blank-owner', 'blank-weapon', 'blank-event', 'invalid-receipts', 'null-receipts', 'sparse-receipts', 'invalid-unicode'])('%s: rifiuta senza mutazioni', (scenario) => {
    const combat = fight()
    if (scenario === 'defeated') combat.adversaries[0].defeated = true
    if (scenario === 'no-hp') combat.adversaries[0].hpMarked = 5
    if (scenario === 'duplicate-id') combat.adversaries[1].id = 'a'
    if (scenario === 'invalid-receipts') combat.resolvedEventIds = ['']
    if (scenario === 'null-receipts') Reflect.set(combat, 'resolvedEventIds', null)
    if (scenario === 'sparse-receipts') combat.resolvedEventIds = new Array<string>(1)
    const before = structuredClone(combat)
    expect(applyOilCorrosion(combat, scenario === 'blank-owner' ? ' ' : 'pc', scenario === 'blank-weapon' ? '' : 'weapon', scenario === 'missing' ? 'missing' : 'a', scenario === 'blank-event' ? '' : scenario === 'invalid-unicode' ? '\uD800' : 'attack')).toHaveProperty('problem')
    expect(combat).toEqual(before)
  })

  it('riconosce solo gli effetti Corroso con il prefisso dell’olio', () => {
    const target = adversary('a')
    expect(oilCorroded(target)).toBe(false)
    target.effects = [{ id: 'other', name: 'Corroso', source: 'Altro', conditions: [] }, { id: `${OIL_CORROSION_PREFIX}pc:w`, name: 'Altro', source: 'Olio di Melma Verde', conditions: [] }]
    expect(oilCorroded(target)).toBe(false)
    target.effects.push({ id: `${OIL_CORROSION_PREFIX}pc:w2`, name: 'Corroso', source: 'Olio di Melma Verde', conditions: [] })
    expect(oilCorroded(target)).toBe(true)
  })
})

describe('Olio di Melma Verde: danno nello stesso attacco', () => {
  it('aggiunge un solo d8 senza ritirare o mutare il danno originale', () => {
    const base = rollDamage('2d6+3', false, () => 0)!, before = structuredClone(base), rng = vi.fn(() => 0.375)
    const result = addOilDamage(base, false, rng)
    expect(rng).toHaveBeenCalledTimes(1)
    expect(result.oil).toEqual({ expr: '1d8', rolls: [4], modifier: 0, bonusFromCrit: 0, total: 4 })
    expect(result.damage).toEqual({ expr: '2d6+3+1d8', rolls: [1, 1, 4], modifier: 3, bonusFromCrit: 0, total: 9 })
    expect(base).toEqual(before)
  })

  it('il critico aggiunge il massimo del d8 senza duplicare i modificatori', () => {
    const base = rollDamage('2d6+3', true, () => 0)!, rng = vi.fn(() => 0.375)
    const result = addOilDamage(base, true, rng)
    expect(rng).toHaveBeenCalledTimes(1)
    expect(result.oil).toMatchObject({ rolls: [4], bonusFromCrit: 8, total: 12 })
    expect(result.damage).toEqual({ expr: '2d6+3+1d8', rolls: [1, 1, 4], modifier: 3, bonusFromCrit: 20, total: 29 })
  })
})
