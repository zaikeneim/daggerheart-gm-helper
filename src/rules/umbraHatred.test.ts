import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { emptyCampaign } from './campaign.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { rollD20, rollDamage } from './dice.ts'
import { applyUmbraHatred, umbraHatredAvailable } from './umbraHatred.ts'

const enemy = (): AdversaryInstance => ({ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 6, stress: 4, atk: 0 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })
const fight = (a = enemy()): Combat => ({ id: 'c', name: 'Scena inventata', startedAt: 0, gmActivations: 0, environment: null, adversaries: [a] })
const hero = (): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'wizard', subclass: 'Scuola della Guerra', evasionBonus: 30, hope: 6 })
const request = (patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: 'd6', confirmedTargets: true, tableRolls: [19], umbraTouched: true, ...patch })
const context = (a = enemy()): AttackDefenseContext => ({ id: 'hit', combatId: 'c', enemyId: 'a', roll: applyUmbraHatred(rollD20({ modifier: 0, advantage: 0 }, () => 0.925), true), targets: [{ id: 'p', name: 'Eroe inventato', evasion: 40, hit: true }], damageExpr: 'd6', damageInst: a, advantage: 0, attackSides: 20, meleeTargets: [], appliedIds: [], umbraTouched: true })

describe('La Forza dell’Odio: attaccante Toccato dall’Umbra', () => {
  it.each([[18, false], [19, true], [20, true]] as const)('dado %i: critico %s con conferma, anche contro Evasione superiore', (value, crit) => {
    const result = prepareAdversaryAttack(fight(), [hero()], 4, 'a', request({ tableRolls: [value] }))
    expect(result.roll?.crit).toBe(crit); expect(result.targets?.[0].hit).toBe(crit)
  })
  it('senza conferma conserva il normale critico sul 20', () => {
    for (const umbraTouched of [false, undefined]) {
      expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request({ umbraTouched })).roll?.crit).toBe(false)
      expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request({ umbraTouched, tableRolls: [20] })).roll?.crit).toBe(true)
    }
  })
  it('usa il dado tenuto con vantaggio o svantaggio', () => {
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request({ advantage: 1, tableRolls: [2, 19] })).roll?.crit).toBe(true)
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request({ advantage: -1, tableRolls: [19, 2] })).roll?.crit).toBe(false)
  })
  it('ATT e dadi extra non estendono l’intervallo; il d12 di Prosciugato non può ottenere 19', () => {
    const a = enemy(); a.template.atk = 9; a.template.atkDice = '2d4'
    expect(prepareAdversaryAttack(fight(a), [hero()], 4, 'a', request({ tableRolls: [2] }), () => 0.99).roll).toMatchObject({ total: 19, crit: false })
    a.marks = [{ kind: 'drained' }]
    expect(prepareAdversaryAttack(fight(a), [hero()], 4, 'a', request({ tableRolls: [12] })).roll?.crit).toBe(false)
  })
  it('conferma malformata o dado fuori facce bloccano prima di costi e RNG', () => {
    const c = fight(), rng = vi.fn()
    for (const patch of [{ umbraTouched: 'yes' as unknown as boolean }, { tableRolls: [21] }]) expect(prepareAdversaryAttack(c, [hero()], 4, 'a', request({ ...patch, fear: 2 }), rng).combat).toBeUndefined()
    expect(c.gmActivations).toBe(0); expect(rng).not.toHaveBeenCalled()
  })
  it('il critico condiviso colpisce tutti i bersagli e paga soltanto i costi ordinari', () => {
    const p = hero(), result = prepareAdversaryAttack(fight(), [p, { ...p, id: 'q' }], 4, 'a', request({ targets: ['p', 'q'], fear: 1, stress: 1 }))
    expect(result.targets?.every((t) => t.hit)).toBe(true); expect(result.fear).toBe(3)
    expect(result.combat?.adversaries[0]).toMatchObject({ activations: 1, stressMarked: 1 })
  })
  it('Piagato dall’Ombra mantiene il proprio 18–20 quando sono confermati entrambi i contesti', () => {
    expect(prepareAdversaryAttack(fight(), [hero()], 4, 'a', request({ tableRolls: [18], shadowBlight: true })).roll?.crit).toBe(true)
  })
  it.each([[18, false], [19, true]] as const)('il rilancio %i ricalcola il critico conservando il contesto, senza nuove attivazioni', (die, crit) => {
    const p = hero(), c = fight(), result = resolveAttackDefense([p], c, context(), { ownerId: p.id, kind: 'wizard-attack', confirmed: true, tableAttack: [die] })
    expect(result.context?.roll.crit).toBe(crit); expect(result.context?.targets[0].hit).toBe(crit)
    expect(result.context?.umbraTouched).toBe(true); expect(result.pcs?.[0].hope).toBe(3); expect(result.combat?.gmActivations).toBe(0)
  })
  it('rilancia i danni col massimo critico dopo un 19 confermato', () => {
    const ctx = context(); ctx.damage = rollDamage('d6', true, () => 0.4)!
    const result = resolveAttackDefense([hero()], fight(), ctx, { ownerId: 'p', kind: 'wizard-damage', confirmed: true }, () => 0)
    expect(result.context?.damage?.total).toBe(7); expect(result.pcs?.[0].hope).toBe(3)
  })
  it('il pannello riconosce il modello canonico e gli alias importati, non altri modelli', () => {
    const c = emptyCampaign(), frame = { id: '', name: 'Inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' as const }
    for (const id of ['the-age-of-umbra', 'imp-frame-l-era-di-umbra', 'imp~core~frame-the-age-of-umbra']) expect(umbraHatredAvailable({ ...c, frame: { ...frame, id } })).toBe(true)
    expect(umbraHatredAvailable(c)).toBe(false); expect(umbraHatredAvailable({ ...c, frame })).toBe(false)
  })
})
