import { describe, expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { resolveAttackMoment, type AttackMomentContext } from './attackMoments.ts'
import { prepareUmbraScarDamage } from './umbraScars.ts'

const campaign = () => ({ ...emptyCampaign(), frame: { id: 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' as const } })
const pc = (): PC => ({ ...newPc(), id: 'p', name: 'PG inventato', scars: 3, hope: 3, classId: 'sorcerer', subclass: 'Potere Primordiale', stressMarked: 0 })

describe('La Forza dell’Odio: danni dalle Cicatrici', () => {
  it('aggiunge il numero di Cicatrici come modificatore fisso, senza mutare scheda o campagna', () => {
    const p = pc(), c = campaign(), before = structuredClone([p, c]), result = prepareUmbraScarDamage(p, c, '2d8+2')
    expect(result).toEqual({ expression: '2d8+5', bonus: 3 }); expect([p, c]).toEqual(before)
    expect(rollDamage(result.expression!, false, () => 0)).toMatchObject({ total: 7, modifier: 5, bonusFromCrit: 0 })
  })
  it('il critico aggiunge solo il massimo dei dadi, senza raddoppiare le Cicatrici', () => {
    const result = prepareUmbraScarDamage(pc(), campaign(), '2d8+2')
    expect(rollDamage(result.expression!, true, () => 0)).toMatchObject({ total: 23, modifier: 5, bonusFromCrit: 16 })
  })
  it('funziona con danno fisso, espressioni miste e modificatori negativi', () => {
    for (const [expression, total] of [['4', 7], ['d8+d6-2', 3], ['d8-3', 1]] as const) {
      const result = prepareUmbraScarDamage(pc(), campaign(), expression)
      expect(rollDamage(result.expression!, false, () => 0)?.total).toBe(total)
    }
  })
  it('zero Cicatrici, altro modello e fonte diversa dal PG non alterano la base', () => {
    expect(prepareUmbraScarDamage({ ...pc(), scars: 0 }, campaign(), 'd8+2')).toEqual({ expression: 'd8+2', bonus: 0 })
    expect(prepareUmbraScarDamage(pc(), emptyCampaign(), 'd8+2')).toEqual({ expression: 'd8+2', bonus: 0 })
    expect(prepareUmbraScarDamage(null, campaign(), 'd8+2')).toEqual({ expression: 'd8+2', bonus: 0 })
  })
  it('dati non validi bloccano prima di produrre un’espressione applicabile', () => {
    for (const scars of [-1, 1.5, 7, NaN, Infinity]) expect(prepareUmbraScarDamage({ ...pc(), scars }, campaign(), 'd8').expression).toBeUndefined()
    expect(prepareUmbraScarDamage(pc(), campaign(), 'non dadi').expression).toBeUndefined()
  })
  it('il danno di un PG trasformato o di un ultimo colpo non perde le Cicatrici', () => {
    expect(prepareUmbraScarDamage({ ...pc(), dead: true, unconscious: true }, campaign(), 'd8').bonus).toBe(3)
  })
  it('Magia Volatile conserva il bonus fisso; Manipolare raddoppia soltanto il dado scelto', () => {
    const p = pc(), expression = prepareUmbraScarDamage(p, campaign(), 'd8').expression!
    const context: AttackMomentContext = { id: 'a', ownerId: p.id, roll: rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 6, fear: 6 } }), damage: rollDamage(expression, true, () => 0)!, magic: true, weaponDice: 0, used: [] }
    const reroll = resolveAttackMoment([p], null, context, { kind: 'volatile', confirmed: true, hitConfirmed: true, indices: [0], values: [2] })
    expect(reroll.context?.damage).toMatchObject({ total: 13, modifier: 3, bonusFromCrit: 8 })
    const doubled = resolveAttackMoment([p], null, context, { kind: 'primal-double', confirmed: true, hitConfirmed: true, indices: [0] })
    expect(doubled.context?.damage.total).toBe(13)
  })
})
