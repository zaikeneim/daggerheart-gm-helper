import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from './attackMoments.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { endShadowCloud, updateShadowCloudScope } from './shadowCloud.ts'

const weapon: Weapon = { id: 'wand', name: 'Catalizzatore inventato', source: 'custom', tier: 2, category: 'primary', trait: 'Finesse', range: 'Far', damage: 'd6+2', damageType: 'mag', burden: 1, feature: '' }
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'rogue', name: 'Ombra inventata', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'specialization', level: 5, coreRules: 'manual', hope: 4, stressMarked: 1, primaryWeapon: weapon, multiclass: { classId: 'sorcerer', subclass: 'Potere Primordiale', spellcastTrait: 'instinct' }, shadowCloud: { rollId: 'cast', active: true, combatId: 'battle', blockedEnemyIds: ['a', 'b'] }, ...patch })
const battle = (): Combat => ({ id: 'battle', name: 'Scontro inventato', environment: null, startedAt: 1, gmActivations: 1, adversaries: ['a', 'b', 'c'].map((id) => ({ id, label: `Guardia inventata ${id}`, template: { ...blankAdversary(), id: `template-${id}`, difficulty: 12, major: 8, severe: 16, hp: 5, stress: 3 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, conditions: [], tokens: 0, notes: '' })) })
const context = (patch: Partial<AttackMomentContext> = {}): AttackMomentContext => ({ id: 'attack', ownerId: 'rogue', combatId: 'battle', roll: rollDuality({ modifier: 3, advantage: 0, disadvantage: 0, difficulty: 12, table: { hope: 10, fear: 4 } }), damage: rollDamage('d6+8', false, () => 0)!, magic: true, damageType: 'mag', weaponId: 'wand', weaponDice: 1, targetId: 'a', used: [], damageTargetIds: ['a', 'b'], ...patch })
const request = (kind: AttackMomentRequest['kind'] = 'primal-extra', patch: Partial<AttackMomentRequest> = {}): AttackMomentRequest => ({ kind, primaryId: 'a', targets: ['b'], confirmed: true, hitConfirmed: true, ...patch })
const freeze = <T>(value: T): T => { if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freeze) } return value }

describe('danno della Nube di Tenebra verso bersagli aggiuntivi', () => {
  it('il Ladro multiclasse Stregone usa il danno già tirato soltanto contro un altro ID congelato', () => {
    const pc = freeze(hero()), combat = freeze(battle()), ctx = freeze(context()), rng = vi.fn(() => 0)
    expect(availableAttackMoments(pc, ctx).some((choice) => choice.id === 'primal-extra')).toBe(true)
    const out = resolveAttackMoment([pc], combat, ctx, request(), rng)
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0]).toMatchObject({ hope: 4, stressMarked: 2 })
    expect(out.combat?.adversaries.map((enemy) => enemy.hpMarked)).toEqual([0, 2, 0])
    expect(out.context?.damage).toEqual(ctx.damage)
    expect(out.context?.damageTargetIds).toEqual(['a', 'b'])
    expect(out.context?.committed).toBe(true)
    expect(out.combat?.resolvedEventIds).toEqual(['moment:attack:rogue:primal-extra'])
    expect(pc.stressMarked).toBe(1); expect(combat.adversaries[1].hpMarked).toBe(0)
    expect(rng).not.toHaveBeenCalled()
  })

  it.each(['primal-extra', 'ranger-extra'] as const)('rifiuta %s fuori ambito prima di costo, Furia, RNG o evento risolto', (kind) => {
    const pc = freeze(hero({ ...(kind === 'ranger-extra' ? { classId: 'ranger', subclass: 'Apripista', multiclass: undefined } : {}), stressMax: 2, hf: { transformation: 'werewolf', wolfForm: true } })), combat = freeze(battle()), ctx = freeze(context()), before = structuredClone([pc, combat, ctx]), rng = vi.fn(() => 0)
    const out = resolveAttackMoment([pc], combat, ctx, request(kind, { targets: kind === 'ranger-extra' ? ['b', 'c'] : ['c'] }), rng)
    expect(out.problem).toContain('nube')
    expect(out.pcs).toBeUndefined(); expect(out.combat).toBeUndefined(); expect(out.context).toBeUndefined()
    expect([pc, combat, ctx]).toEqual(before)
    expect(rng).not.toHaveBeenCalled()
  })

  it('Tienili a Bada condivide il danno solo se entrambi gli ID aggiuntivi erano nell’ambito originale', () => {
    const pc = hero({ classId: 'ranger', subclass: 'Apripista', multiclass: undefined }), combat = battle(), ctx = context({ damageTargetIds: ['a', 'b', 'c'] }), rng = vi.fn(() => 0)
    const out = resolveAttackMoment([pc], combat, ctx, request('ranger-extra', { targets: ['b', 'c'] }), rng)
    expect(out.pcs?.[0].hope).toBe(1)
    expect(out.combat?.adversaries.map((enemy) => enemy.hpMarked)).toEqual([0, 2, 2])
    expect(out.context?.damage).toEqual(ctx.damage)
    expect(out.context?.damageTargetIds).toEqual(ctx.damageTargetIds)
    expect(rng).not.toHaveBeenCalled()
  })

  it('allargare la nube dopo il tiro non allarga gli ID del danno già congelato', () => {
    const pc = hero(), combat = battle(), ctx = freeze(context({ damageTargetIds: [...pc.shadowCloud!.blockedEnemyIds] }))
    const moved = updateShadowCloudScope(pc, combat, { confirmed: true, visibilityConfirmed: true, blockedEnemyIds: ['a', 'b', 'c'] }).pc!
    expect(moved.shadowCloud?.blockedEnemyIds).toEqual(['a', 'b', 'c'])
    const rng = vi.fn(() => 0), out = resolveAttackMoment([moved], combat, ctx, request('primal-extra', { targets: ['c'] }), rng)
    expect(out.problem).toContain('nube'); expect(out.pcs).toBeUndefined()
    expect(ctx.damageTargetIds).toEqual(['a', 'b'])
    expect(moved.stressMarked).toBe(1); expect(rng).not.toHaveBeenCalled()
    expect(resolveAttackMoment([moved], combat, ctx, request(), rng).combat?.adversaries[1].hpMarked).toBe(2)
  })

  it('terminare la nube non riscrive il danno del tiro già effettuato contro gli ID originali', () => {
    const pc = hero(), ctx = context(), ended = endShadowCloud(pc).pc!, rng = vi.fn(() => 0)
    const out = resolveAttackMoment([ended], battle(), ctx, request(), rng)
    expect(out.problem).toBeUndefined()
    expect(out.combat?.adversaries[1].hpMarked).toBe(2)
    expect(out.context?.damageTargetIds).toEqual(['a', 'b'])
    expect(out.pcs?.[0].shadowCloud?.active).toBe(false)
    expect(rng).not.toHaveBeenCalled()
  })

  it('un attacco senza bonus contestuale conserva i normali bersagli aggiuntivi anche fuori dalla nube attuale', () => {
    const pc = hero(), ctx = context({ damageTargetIds: undefined, damage: rollDamage('d6+2', false, () => 0)! }), rng = vi.fn(() => 0)
    const out = resolveAttackMoment([pc], battle(), ctx, request('primal-extra', { targets: ['c'] }), rng)
    expect(out.problem).toBeUndefined()
    expect(out.combat?.adversaries.map((enemy) => enemy.hpMarked)).toEqual([0, 0, 1])
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([null, 'b', []])('ambito congelato malformato o vuoto %j non è un via libera', (ids) => {
    const pc = hero(), ctx = context({ damageTargetIds: ids as unknown as string[] }), rng = vi.fn(() => 0)
    const out = resolveAttackMoment([pc], battle(), ctx, request(), rng)
    expect(out.problem).toContain('nube'); expect(out.pcs).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })

  it('Acqua resta ammessa fuori ambito perché applica soltanto Stress, senza replicare il danno furtivo', () => {
    const pc = freeze(hero({ multiclass: { classId: 'druid', subclass: 'Custode degli Elementi', spellcastTrait: 'instinct' }, classState: { channel: { element: 'water' } } })), combat = freeze(battle()), ctx = freeze(context({ damageTargetIds: ['a'] })), rng = vi.fn(() => 0)
    const out = resolveAttackMoment([pc], combat, ctx, request('water-pulse', { targets: ['b', 'c'], melee: true }), rng)
    expect(out.problem).toBeUndefined()
    expect(out.combat?.adversaries.map((enemy) => [enemy.hpMarked, enemy.stressMarked])).toEqual([[0, 0], [0, 1], [0, 1]])
    expect(out.pcs?.[0]).toMatchObject({ hope: 4, stressMarked: 1 })
    expect(out.context?.damage).toEqual(ctx.damage)
    expect(rng).not.toHaveBeenCalled()
  })
})
