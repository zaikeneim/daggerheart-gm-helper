import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC } from '../types.ts'
import { coreCardEvent, sanitizeCoreCardState } from './coreCardActions.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { resolveSummonDamage, summonAttackTargets } from './summonTargets.ts'
import { pcStats } from './equipment.ts'
import { availableAttackDefenses, resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'

const hero = (): PC => ({ ...newPc(), id: 'p', name: 'Maga di prova', classId: 'wizard', hope: 6, coreCards: { ongoing: [], resolvedEvents: [], summons: (['construct', 'naturalFamiliar', 'midnightSpirit'] as const).map((kind) => ({ id: kind, ownerId: 'p', cardId: kind, kind, flying: false })) } })
const fight = (): Combat => ({ id: 'c', name: 'Prova', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario di prova', template: { ...blankAdversary(), hp: 5, stress: 3, atk: 0 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }] })
const attack = (targets: string[], patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets, advantage: 0, experienceIndex: -1, damage: '1d6', confirmedTargets: true, tableRolls: [19], ...patch })
const summons = (pcs: PC[]) => sanitizeCoreCardState(pcs[0].coreCards, 'p').summons.map((s) => s.kind)

it('Costrutto eredita Evasione attuale, Famiglio non ha Evasione, Spirito resta narrativo', () => {
  const pc = hero(), rows = summonAttackTargets([pc])
  expect(rows).toHaveLength(2)
  expect(rows[0].evasion).toBe(pcStats(pc).evasion)
  expect(rows[1].evasion).toBeUndefined()
  expect(prepareAdversaryAttack(fight(), [pc], 5, 'a', attack(['midnightSpirit'])).problem).toBeTruthy()
})

it('Famiglio si dissolve al bersagliamento senza dado né danno; le altre evocazioni restano', () => {
  const pcs = [hero()], combat = fight(), before = structuredClone({ pcs, combat }), rng = vi.fn(() => 0)
  const result = prepareAdversaryAttack(combat, pcs, 5, 'a', attack(['naturalFamiliar'], { tableRolls: undefined, fear: 1 }), rng)
  expect(result.problem).toBeUndefined(); expect(result.fear).toBe(4)
  expect(result.roll).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  expect(result.combat?.adversaries[0].activations).toBe(1)
  expect(summons(result.pcs!)).toEqual(['construct', 'midnightSpirit'])
  expect({ pcs, combat }).toEqual(before)
})

it('bersagli misti: un solo tiro e un costo, Famiglio dissolto anche quando tutti gli altri sono mancati', () => {
  const result = prepareAdversaryAttack(fight(), [hero()], 5, 'a', attack(['p', 'construct', 'naturalFamiliar'], { tableRolls: [1], fear: 2 }))
  expect(result.fear).toBe(3); expect(result.roll?.rolls).toEqual([1])
  expect(result.targets?.map((t) => t.hit)).toEqual([false, false])
  expect(summons(result.pcs!)).toEqual(['construct', 'midnightSpirit'])
})

it('errore di costo o bersaglio non dissolve niente e non tira dadi', () => {
  const pcs = [hero()], combat = fight(), rng = vi.fn()
  for (const request of [attack(['naturalFamiliar'], { fear: 6 }), attack(['naturalFamiliar', 'assente']), attack(['naturalFamiliar', 'p'], { confirmedTargets: false }), attack(['construct'], { focusDefenses: { construct: true } })]) {
    expect(prepareAdversaryAttack(combat, pcs, 5, 'a', request, rng).combat).toBeUndefined()
  }
  expect(summons(pcs)).toHaveLength(3); expect(rng).not.toHaveBeenCalled()
})

it('Costrutto: mancato e zero danni conservano; danno positivo dissolve solo quella fonte', () => {
  const pcs = [hero()], combat = fight()
  expect(prepareAdversaryAttack(combat, pcs, 5, 'a', attack(['construct'], { tableRolls: [1] })).targets?.[0].hit).toBe(false)
  const zero = resolveSummonDamage(pcs, combat, 'construct', 0, 'zero')
  expect(summons(zero.pcs!)).toHaveLength(3)
  expect(resolveSummonDamage(zero.pcs!, zero.combat!, 'construct', 0, 'zero').problem).toMatch(/già applicato/)
  const hit = resolveSummonDamage(zero.pcs!, zero.combat!, 'construct', 1, 'hit')
  expect(summons(hit.pcs!)).toEqual(['naturalFamiliar', 'midnightSpirit'])
  expect(pcs[0].hpMarked).toBe(0)
  expect(resolveSummonDamage(hit.pcs!, hit.combat!, 'construct', 1, 'hit').problem).toMatch(/già applicato/)
})

it('Spirito non dissolve per danno o bersagliamento, solo al proprio riposo', () => {
  let pcs = coreCardEvent([hero()], { kind: 'damage', ownerId: 'p', targetId: 'midnightSpirit', targeted: true, amount: 20, eventId: 'damage' })
  expect(summons(pcs)).toHaveLength(3)
  pcs = coreCardEvent(pcs, { kind: 'rest', ownerId: 'other', eventId: 'rest-other' })
  expect(summons(pcs)).toHaveLength(3)
  pcs = coreCardEvent(pcs, { kind: 'rest', ownerId: 'p', eventId: 'rest' })
  expect(summons(pcs)).toEqual(['construct'])
})

it('identità ambigue e ricevute malformate non modificano lo stato', () => {
  const pc = hero(), other = { ...hero(), id: 'q', coreCards: { ongoing: [], resolvedEvents: [], summons: [{ id: 'construct', ownerId: 'q', cardId: 'other', kind: 'construct' as const, flying: false }] } }, combat = fight()
  expect(resolveSummonDamage([pc, other], combat, 'construct', 1, 'hit').problem).toMatch(/ambigua/)
  expect(prepareAdversaryAttack(combat, [pc, other], 5, 'a', attack(['construct'])).problem).toMatch(/ambigua/)
  const changed = coreCardEvent([pc, other], { kind: 'damage', ownerId: 'p', targetId: 'construct', amount: 1, eventId: 'hit' })
  expect(sanitizeCoreCardState(changed[1].coreCards, 'q').summons).toHaveLength(1)
  expect(resolveSummonDamage([pc], { ...combat, resolvedEventIds: [''] }, 'construct', 1, 'hit').problem).toMatch(/Ricevute/)
  expect(resolveSummonDamage([pc], combat, 'construct', -1, 'hit').problem).toBeTruthy()
})

it('rilancio condiviso del Mago include Costrutto senza attribuirgli privilegi del PG', () => {
  const pcs = [hero()], combat = fight(), result = prepareAdversaryAttack(combat, pcs, 5, 'a', attack(['p', 'construct']))
  const context: AttackDefenseContext = { id: 'attack', combatId: 'c', enemyId: 'a', roll: result.roll!, targets: result.targets!, damageExpr: '1d6', damageInst: combat.adversaries[0], advantage: 0, attackSides: 20, meleeTargets: [], appliedIds: [] }
  expect(availableAttackDefenses(pcs, context).some((c) => c.kind === 'wizard-attack')).toBe(true)
  const rerolled = resolveAttackDefense(pcs, result.combat!, context, { ownerId: 'p', kind: 'wizard-attack', confirmed: true, tableAttack: [1] })
  expect(rerolled.problem).toBeUndefined()
  expect(rerolled.context?.targets.map((t) => t.hit)).toEqual([false, false])
  expect(rerolled.pcs?.[0].hope).toBe(3)
})
