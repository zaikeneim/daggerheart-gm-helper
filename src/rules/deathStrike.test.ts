import { expect, it } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
import { rollDamage, rollDuality } from './dice.ts'

const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'specialization', hope: 3, stressMax: 6, stressMarked: 0, ...patch })
const ctx = (patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'hit', ownerId: 'p', combatId: 'c', roll: rollDuality({ modifier: 3, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 2 } }), damage: rollDamage('d6+30', false, () => 0)!, magic: true, weaponDice: 0, targetId: 'a', used: [], deathStrike: true, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Creatura ${id}`, template: { ...blankAdversary(), hp: 5, stress: 1 }, hpMarked: 3, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })) })
const request = (patch: Partial<AttackMomentRequest> = {}): AttackMomentRequest => ({ kind: 'assassin-death-strike', confirmed: true, hitConfirmed: true, severeConfirmed: true, ...patch })

it('offre Colpo Mortale solo con Specializzazione o Maestria già acquisite al tiro', () => {
  expect(availableAttackMoments(pc(), ctx()).map((c) => c.id)).toContain('assassin-death-strike')
  for (const owner of [pc({ subclassStage: 'foundation', level: 10 }), pc({ classId: 'wizard', subclass: 'Scuola della Conoscenza', subclassStage: 'mastery', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: '' } })]) {
    expect(resolveAttackMoment([owner], fight(), ctx(), request()).pcs).toBeUndefined()
  }
  expect(resolveAttackMoment([pc()], fight(), ctx({ deathStrike: false }), request()).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc({ subclassStage: 'mastery' })], fight(), ctx(), request()).pcs).toBeDefined()
})

it('paga uno Stress e aggiunge un solo PF senza ripetere danni, premi o modificare altri bersagli', () => {
  const owner = pc(), other = { ...newPc(), id: 'other' }, combat = fight(), context = ctx()
  const out = resolveAttackMoment([owner, other], combat, context, request())
  expect(out.pcs?.[0]).toMatchObject({ stressMarked: 1, hope: 3, hpMarked: owner.hpMarked })
  expect(out.pcs?.[1]).toBe(other); expect(out.combat?.adversaries[0].hpMarked).toBe(4)
  expect(out.combat?.adversaries[1]).toEqual(combat.adversaries[1]); expect(out.context?.damage).toEqual(context.damage)
  expect(out.context?.committed).toBe(true)
})

it('richiede consenso sulla gravità effettiva anche se il danno numerico è alto', () => {
  for (const patch of [{ severeConfirmed: false }, { confirmed: false }]) expect(resolveAttackMoment([pc()], fight(), ctx(), request(patch)).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], fight(), ctx({ roll: { ...ctx().roll, success: undefined, crit: false } }), request({ hitConfirmed: false })).pcs).toBeUndefined()
})

it('Stress pieno, frazionario o non numerico non causa traboccamento né PF sul bersaglio', () => {
  for (const stressMarked of [6, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const combat = fight(), out = resolveAttackMoment([pc({ stressMarked })], combat, ctx(), request())
    expect(out.pcs).toBeUndefined(); expect(out.combat).toBeUndefined(); expect(combat.adversaries[0].hpMarked).toBe(3)
  }
})

it('consente l’ultimo Stress disponibile e sconfigge il bersaglio senza superare il massimo PF', () => {
  const combat = fight(); combat.adversaries[0].hpMarked = 4
  const out = resolveAttackMoment([pc({ stressMarked: 5 })], combat, ctx(), request())
  expect(out.pcs?.[0]).toMatchObject({ stressMarked: 6, hpMarked: 0 })
  expect(out.combat?.adversaries[0]).toMatchObject({ hpMarked: 5, defeated: true })
})

it('la memoria dello scontro impedisce ripetizioni anche con il contesto originale', () => {
  const out = resolveAttackMoment([pc()], fight(), ctx(), request())
  expect(out.pcs).toBeDefined()
  expect(resolveAttackMoment(out.pcs!, out.combat!, ctx(), request()).pcs).toBeUndefined()
  expect(resolveAttackMoment(out.pcs!, out.combat!, ctx({ id: 'next' }), request()).pcs?.[0].stressMarked).toBe(2)
})

it('blocca bersaglio diverso, sconfitto o corrotto e cambio di scontro prima del pagamento', () => {
  expect(resolveAttackMoment([pc()], fight(), ctx(), request({ primaryId: 'b' })).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], { ...fight(), id: 'different' }, ctx(), request()).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], fight(), ctx({ combatId: undefined }), request()).pcs).toBeUndefined()
  for (const patch of [{ defeated: true }, { hpMarked: 5 }, { hpMarked: -1 }, { hpMarked: Number.NaN }, { hpMarked: 0.5 }]) {
    const combat = fight(); Object.assign(combat.adversaries[0], patch)
    expect(resolveAttackMoment([pc()], combat, ctx(), request()).pcs).toBeUndefined()
  }
})

it('rifiuta PG incapace, fallimento o danno non valido', () => {
  for (const owner of [pc({ dead: true }), pc({ unconscious: true }), pc({ hpMarked: 6, hpMax: 6 })]) expect(resolveAttackMoment([owner], fight(), ctx(), request()).pcs).toBeUndefined()
  expect(resolveAttackMoment([pc()], fight(), ctx({ roll: { ...ctx().roll, success: false } }), request()).pcs).toBeUndefined()
  for (const total of [0, -1, 0.5, Number.NaN]) expect(resolveAttackMoment([pc()], fight(), ctx({ damage: { ...ctx().damage, total } }), request()).pcs).toBeUndefined()
})
