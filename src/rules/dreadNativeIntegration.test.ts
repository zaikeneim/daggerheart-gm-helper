import { expect, it, vi } from 'vitest'
import type { Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { activateDreadState, dreadStateTokens } from './dreadStates.ts'
import { DREAD_ADVANCED_CARDS, type DreadAdvancedMechanic } from './dreadCatalog.ts'
import { payAndRollDreadSpell, resolveDreadSpell } from './dreadSpells.ts'
import { prepareAdversaryAttack } from './adversaryAttack.ts'
import { availableAttackDefenses, resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'
import { dreadWitheringReceipt, rollAdversaryAttackDamage } from './dreadAttack.ts'
import { rollDamage } from './dice.ts'

const card = (key: DreadAdvancedMechanic): PcDomainCard => {
  const m = DREAD_ADVANCED_CARDS[key]
  return { id: key, card: { id: key, name: m.name, domain: 'Dread', level: m.level, type: m.type, recallCost: m.recall, text: '', source: 'custom' }, mechanic: key, inLoadout: true, exhausted: false, tokens: 0 }
}
const hero = (key: DreadAdvancedMechanic): PC => ({ ...newPc(), id: 'p', name: 'Incantatore', classId: 'wizard', subclass: '', coreRules: 'manual', spellcastTrait: 'knowledge', traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 3 }, proficiency: 1, hope: 6, hpMax: 6, hpMarked: 0, domainCards: [card(key)] })
const fight = (): Combat => ({ id: 'c', name: 'Prova', startedAt: 1, environment: null, adversaries: [{ id: 'a', label: 'Minaccia', template: { ...blankAdversary(), hp: 10, stress: 6, difficulty: 10, atk: 0, damage: '21', major: 10, severe: 20 }, hpMarked: 0, stressMarked: 0, defeated: false, conditions: [], acted: false, tokens: 0, notes: '' }] })
function attack(pc: PC, combat = fight(), die = 13): AttackDefenseContext {
  const ready = prepareAdversaryAttack(combat, [pc], 4, 'a', { mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: '21', confirmedTargets: true, tableRolls: [die] })
  expect(ready.problem).toBeUndefined()
  return { id: 'attack', combatId: combat.id, enemyId: 'a', roll: ready.roll!, targets: ready.targets!, damageExpr: ready.damage!, damageInst: combat.adversaries[0], advantage: 0, attackSides: 20, appliedIds: [], meleeTargets: [] }
}
function cast() {
  const pc = hero('dread-withering-bolt'), combat = fight()
  const ready = payAndRollDreadSpell([pc], [pc], combat, { id: 'spell', pcId: pc.id, mechanic: 'dread-withering-bolt', targetIds: ['a'], confirmed: true, rangeConfirmed: true, trait: 'knowledge', modifier: 0, advantage: 0, disadvantage: 0, experiences: [], table: { hope: 8, fear: 4 } })
  const done = resolveDreadSpell(ready.pcs!, ready.pcs!, ready.combat!, pc.id, { confirmed: true, spend: 0, applyEffect: true, damageDice: [1], targets: [{ id: 'a', resistance: 'none' }], splashIds: [], splashConfirmed: false })
  expect(done.problem).toBeUndefined()
  return { pc: done.pcs![0], combat: done.combat! }
}

it('Velo rettifica solo il bersaglio che spende e conserva il dado naturale', () => {
  const pc = hero('dread-liminal-veil'), active = activateDreadState([pc], [pc], pc.id, 'dread-liminal-veil', { fear: 4, confirmed: true }).pcs![0]
  const other = { ...newPc(), id: 'q', name: 'Alleato', evasion: 10 }
  const combat = fight(), ctx = attack(active)
  ctx.targets.push({ id: other.id, name: other.name, evasion: 10, hit: true })
  expect(availableAttackDefenses([active, other], ctx).some((c) => c.kind === 'liminal-veil')).toBe(true)
  const done = resolveAttackDefense([active, other], combat, ctx, { ownerId: 'p', kind: 'liminal-veil', confirmed: true, value: 4 })
  expect(done.problem).toBeUndefined()
  expect(done.context?.targets.map((t) => t.hit)).toEqual([false, true])
  expect(done.context?.targets[0].evasion).toBe(ctx.targets[0].evasion)
  expect(done.context?.roll).toMatchObject({ kept: 13, total: 13 })
  expect(dreadStateTokens(done.pcs![0], 'dread-liminal-veil')).toBe(0)
  expect(resolveAttackDefense(done.pcs!, done.combat!, ctx, { ownerId: 'p', kind: 'liminal-veil', confirmed: true, value: 1 }).problem).toBeTruthy()
})

it('Velo non annulla un critico e rifiuta quantità invalide senza pagare o tirare', () => {
  const pc = hero('dread-liminal-veil'), active = activateDreadState([pc], [pc], pc.id, 'dread-liminal-veil', { fear: 4, confirmed: true }).pcs![0]
  const combat = fight(), ctx = attack(active, combat, 20), rng = vi.fn(() => 0)
  for (const value of [0, -1, 1.5, 5]) expect(resolveAttackDefense([active], combat, ctx, { ownerId: 'p', kind: 'liminal-veil', confirmed: true, value }, rng).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
  const done = resolveAttackDefense([active], combat, ctx, { ownerId: 'p', kind: 'liminal-veil', confirmed: true, value: 4 })
  expect(done.context?.targets[0].hit).toBe(true)
  expect(done.context?.roll.crit).toBe(true)
})

it('Folgore passa dalla carta al consumo del colpo, anche con immunità del destinatario', () => {
  const { pc, combat } = cast(), ctx = attack(pc, combat)
  const effectIds = combat.adversaries[0].effects!.filter((e) => e.id.startsWith('dread:withering:')).map((e) => e.id)
  expect(effectIds).toHaveLength(1)
  const req: IncomingDamageRequest = { id: 'incoming', pcId: pc.id, amount: 11, damageType: 'phy', resistance: 'immune', useArmor: false, direct: false, attackHit: true, enemyId: 'a', dreadWithering: { attackId: ctx.id, enemyId: 'a', effectIds } }
  const done = resolveIncomingDamage([pc], combat, req, () => 'last')
  expect(done.problem).toBeUndefined()
  expect(done.hp).toBe(0)
  expect(done.combat?.adversaries[0].effects?.some((e) => e.id.startsWith('dread:withering:'))).toBe(false)
  expect(combat.adversaries[0].effects).toHaveLength(1)
  expect(resolveIncomingDamage(done.pcs!, done.combat!, req, () => 'last').problem).toBeTruthy()
})

it('Folgore non consuma una nuova applicazione della carta durante i bersagli dello stesso attacco', () => {
  const { pc, combat } = cast(), effectIds = combat.adversaries[0].effects!.map((e) => e.id)
  const req: IncomingDamageRequest = { id: 'one', pcId: pc.id, amount: 11, damageType: 'phy', resistance: 'immune', useArmor: false, direct: false, attackHit: true, enemyId: 'a', dreadWithering: { attackId: 'attack', enemyId: 'a', effectIds } }
  const done = resolveIncomingDamage([pc], combat, req, () => 'last')
  const fresh = { id: 'dread:withering:new', name: 'Nuova Folgore', source: 'Altro lancio', conditions: [] }
  const next: Combat = { ...done.combat!, adversaries: done.combat!.adversaries.map((a) => ({ ...a, effects: [fresh] })) }
  const other = { ...pc, id: 'q' }
  const second = resolveIncomingDamage([...done.pcs!, other], next, { ...req, id: 'two', pcId: other.id }, () => 'last')
  expect(second.combat?.adversaries[0].effects).toEqual([fresh])
})

it('Folgore dimezza con arrotondamento per eccesso; i rilanci conservano la fonte fino al colpo finale', () => {
  const { pc, combat } = cast(), ctx = attack(pc, combat)
  expect(rollAdversaryAttackDamage(ctx)?.damage.total).toBe(11)
  expect(rollAdversaryAttackDamage(ctx)?.damage.total).toBe(11)
  expect(combat.adversaries[0].effects).toHaveLength(1)
  const damageContext = { ...ctx, damage: rollDamage('21')! }
  const rerolled = resolveAttackDefense([pc], combat, damageContext, { ownerId: pc.id, kind: 'wizard-damage', confirmed: true }, () => 0)
  expect(rerolled.context?.damage?.total).toBe(11)
  expect(rerolled.combat?.adversaries[0].effects).toHaveLength(1)
  const missed = resolveAttackDefense([pc], combat, ctx, { ownerId: pc.id, kind: 'wizard-attack', confirmed: true, tableAttack: [1] })
  expect(missed.context?.targets[0].hit).toBe(false)
  expect(missed.combat?.adversaries[0].effects).toHaveLength(1)
})

it('Velo conserva la penalità individuale dopo il rilancio del Mago', () => {
  const pc = hero('dread-liminal-veil'), active = activateDreadState([pc], [pc], pc.id, 'dread-liminal-veil', { fear: 4, confirmed: true }).pcs![0]
  const combat = fight(), ctx = attack(active), veil = resolveAttackDefense([active], combat, ctx, { ownerId: pc.id, kind: 'liminal-veil', confirmed: true, value: 4 })
  const rerolled = resolveAttackDefense(veil.pcs!, veil.combat!, veil.context!, { ownerId: pc.id, kind: 'wizard-attack', confirmed: true, tableAttack: [13] })
  expect(rerolled.context?.attackPenalties?.[pc.id]).toBe(4)
  expect(rerolled.context?.targets[0].hit).toBe(false)
  expect(dreadStateTokens(rerolled.pcs![0], 'dread-liminal-veil')).toBe(0)
})

it('Folgore in Massa dimezza il solo gregario affetto e consuma entrambe le fonti quando presenti', () => {
  const { pc, combat } = cast(), ctx = attack(pc, combat)
  const source = combat.adversaries[0], other = { ...source, id: 'b', label: 'Altro gregario', effects: [] }
  const group = { ...ctx, damageExpr: '42', groupDamage: [{ instance: source, amount: 21 }, { instance: other, amount: 21 }] }
  expect(rollAdversaryAttackDamage(group)?.damage.total).toBe(32)
  const secondSource = { ...other, effects: [{ ...source.effects![0], id: 'dread:withering:second' }] }
  group.groupDamage[1] = { instance: secondSource, amount: 21 }
  expect(rollAdversaryAttackDamage(group)?.damage.total).toBe(22)
  const combined = { ...combat, adversaries: [source, secondSource] }
  const done = resolveIncomingDamage([pc], combined, { id: 'group', pcId: pc.id, amount: 22, damageType: 'phy', resistance: 'immune', useArmor: false, direct: false, attackHit: true, enemyId: 'a', dreadWithering: dreadWitheringReceipt(group) }, () => 'last')
  expect(done.combat?.adversaries.every((a) => !a.effects?.length)).toBe(true)
})

it('una ricevuta Folgore su danno non da attacco è rifiutata senza costi o RNG', () => {
  const { pc, combat } = cast(), rng = vi.fn(() => 0)
  const done = resolveIncomingDamage([pc], combat, { id: 'invalid', pcId: pc.id, amount: 11, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, enemyId: 'a', dreadWithering: { attackId: 'attack', enemyId: 'a', effectIds: ['dread:withering:unknown'] } }, () => 'last', rng)
  expect(done.problem).toContain('Folgore')
  expect(rng).not.toHaveBeenCalled()
})
