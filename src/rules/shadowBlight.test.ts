import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { rollD20 } from './dice.ts'
const enemy = (): AdversaryInstance => ({ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), id: 't', hp: 6, stress: 4, atk: 0 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })
const fight = (a = enemy()): Combat => ({ id: 'c', name: 'Prova originale', startedAt: 0, gmActivations: 0, environment: null, adversaries: [a] })
const hero = (): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'wizard', subclass: 'Scuola della Guerra', evasionBonus: 30, hope: 3 })
const request = (rolls = [18], advantage: -1 | 0 | 1 = 0): AdversaryAttackRequest & { shadowBlight: boolean } => ({ mode: 'action', targets: ['p'], advantage, experienceIndex: -1, damage: 'd6', confirmedTargets: true, tableRolls: rolls, shadowBlight: true })
describe('Piagato dall’Ombra: intervallo del dado, non totale', () => {
  it.each([18, 19])('un %i naturale è critico nel contesto confermato, anche contro Evasione alta', (value) => {
    const r = prepareAdversaryAttack(fight(), [hero()], 4, 'a', request([value]))
    expect(r.roll?.crit).toBe(true); expect(r.targets?.[0].hit).toBe(true)
  })
  it('senza conferma la regola normale resta 20 e i modificatori non creano un critico', () => {
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', { ...request(), shadowBlight: false }).roll?.crit).toBe(false)
    const a = enemy(); a.template.atk = 20
    expect(prepareAdversaryAttack(fight(a), [hero()], 4, 'a', request([3])).roll?.crit).toBe(false)
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', { ...request([20]), shadowBlight: false }).targets?.[0].hit).toBe(true)
  })
  it('si considera il dado tenuto con vantaggio o svantaggio', () => {
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request([3, 18], 1)).roll?.crit).toBe(true)
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request([18, 3], -1)).roll?.crit).toBe(false)
  })
  it('il rilancio conserva il contesto dell’attacco, non il critico del tiro precedente', () => {
    const p = hero(), a = enemy()
    const context: AttackDefenseContext & { shadowBlight: boolean } = { id: 'hit', combatId: 'c', enemyId: 'a', roll: rollD20({ modifier: 0, advantage: 0 }, () => 0.99), targets: [{ id: 'p', name: p.name, evasion: 40, hit: true }], damageExpr: 'd6', damageInst: a, advantage: 0, attackSides: 20, meleeTargets: [], appliedIds: [], shadowBlight: true }
    const r = resolveAttackDefense([p], fight(a), context, { ownerId: 'p', kind: 'wizard-attack', confirmed: true, tableAttack: [18] })
    expect(r.context?.roll.crit).toBe(true); expect(r.context?.targets[0].hit).toBe(true)
    expect(r.pcs?.[0].hope).toBe(0)
    const miss = resolveAttackDefense([p], fight(a), context, { ownerId: 'p', kind: 'wizard-attack', confirmed: true, tableAttack: [2] })
    expect(miss.context?.roll.crit).toBe(false); expect(miss.context?.targets[0].hit).toBe(false)
  })
})
