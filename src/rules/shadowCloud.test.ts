import { describe, expect, it, vi } from 'vitest'
import type { Combat, LastRoll, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { applyShadowCloud, endShadowCloud, shadowCloudAvailable, shadowCloudCastProblem, shadowCloudCloaked, updateShadowCloudScope, type ShadowCloudRequest } from './shadowCloud.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'rogue', name: 'Ombra', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'specialization', hope: 4, stressMarked: 1, ...patch })
const roll = (): LastRoll => ({ who: 'Ombra', hope: 9, fear: 4, total: 16, kind: 'hope', label: 'Successo con Speranza', reaction: false, ts: 1,
  declaration: { ...{ feature: 'shadow-cloud' as const }, id: 'cast-1', pcId: 'rogue', trait: 'finesse', spell: true, attack: false, difficulty: 15, resourcesApplied: true },
})
const battle = (): Combat => ({ id: 'combat', name: 'Scontro', environment: null, startedAt: 1, adversaries: ['one', 'two'].map((id) => ({ id, label: id, template: blankAdversary(), hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) })
const request = (): ShadowCloudRequest => ({ confirmed: true, visibilityConfirmed: true, blockedEnemyIds: ['one'] })
const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freeze) }
  return value
}

describe('Nube di Tenebra: native roll and explicit visibility', () => {
  it('records one selected enemy without granting global hidden or changing any settled resource', () => {
    const pc = freeze(hero({ classState: { cloaked: false }, conditions: ['vulnerable'], effects: [{ id: 'other', name: 'Altra fonte', source: 'GM', expires: 'manual', conditions: ['hidden'] }] }))
    const cast = freeze(roll()), combat = freeze(battle()), command = freeze(request())
    const random = vi.spyOn(Math, 'random')
    try {
      const result = applyShadowCloud(pc, cast, combat, command)
      expect(result.problem).toBeUndefined()
      expect(result.pc).toEqual({ ...pc, shadowCloud: { rollId: 'cast-1', active: true, combatId: 'combat', blockedEnemyIds: ['one'] } })
      expect(result.pc?.classState).toBe(pc.classState)
      expect(result.pc?.conditions).toBe(pc.conditions)
      expect(result.pc?.effects).toBe(pc.effects)
      expect(result.pc?.shadowCloud?.blockedEnemyIds).not.toBe(command.blockedEnemyIds)
      expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
  })

  it.each(['specialization', 'mastery'] as const)('accepts the primary subclass at %s', (subclassStage) => {
    expect(shadowCloudAvailable(hero({ subclassStage }))).toBe(true)
    expect(applyShadowCloud(hero({ subclassStage }), roll(), battle(), request()).pc).toBeDefined()
  })

  it.each(['Nightwalker', '  nightwalker  ', 'ombra notturna'])('recognizes the canonical primary subclass alias %s', (subclass) => {
    expect(shadowCloudAvailable(hero({ subclass }))).toBe(true)
    expect(applyShadowCloud(hero({ subclass }), roll(), battle(), request()).pc).toBeDefined()
  })

  it.each([null, undefined, {}, { classId: 'rogue', subclass: null }, { classId: 'rogue', subclass: 'Nightwalker', advancements: {} }])('does not throw or enable the UI for malformed role data %j', (pc) => {
    expect(shadowCloudAvailable(pc as PC)).toBe(false)
  })

  it('accepts an earned specialization when no explicit stage overrides its advancement', () => {
    const pc = hero({ subclassStage: undefined, advancements: [{ id: 'subclass', tier: 3, level: 5 }] })
    expect(applyShadowCloud(pc, roll(), battle(), request()).pc).toBeDefined()
  })

  it('allows an explicitly confirmed area outside combat without inventing hidden enemies', () => {
    const result = applyShadowCloud(hero(), roll(), null, { ...request(), blockedEnemyIds: [] })
    expect(result.pc?.shadowCloud).toEqual({ rollId: 'cast-1', active: true, combatId: null, blockedEnemyIds: [] })
    expect(result.pc?.classState?.cloaked).not.toBe(true)
    expect(result.pc?.conditions).not.toContain('hidden')
  })

  it('accepts a real critical success even below difficulty and a successful roll with Fear', () => {
    expect(applyShadowCloud(hero(), { ...roll(), hope: 1, fear: 1, total: -2, kind: 'crit' }, battle(), request()).pc).toBeDefined()
    expect(applyShadowCloud(hero(), { ...roll(), hope: 4, fear: 9, kind: 'fear' }, battle(), request()).pc).toBeDefined()
  })

  it('validates explicit d20 exceptions against their declared faces instead of assuming every cast uses d12', () => {
    const cast = roll()
    Object.assign(cast.declaration!, { hopeSides: 12, fearSides: 20 })
    Object.assign(cast, { fear: 18, kind: 'fear', total: 24 })
    expect(applyShadowCloud(hero(), cast, battle(), request()).pc).toBeDefined()
    Object.assign(cast, { fear: 21 })
    expect(applyShadowCloud(hero(), cast, battle(), request()).pc).toBeUndefined()
    Object.assign(cast, { fear: 18 })
    Object.assign(cast.declaration!, { fearSides: 13 })
    expect(applyShadowCloud(hero(), cast, battle(), request()).pc).toBeUndefined()
  })

  it('rejects the same casting receipt before and after the cloud is ended', () => {
    const active = applyShadowCloud(hero(), roll(), battle(), request()).pc!
    expect(applyShadowCloud(active, roll(), battle(), request()).problem).toContain('già creato')
    const ended = endShadowCloud(active).pc!
    expect(ended.shadowCloud?.active).toBe(false)
    expect(applyShadowCloud(ended, roll(), battle(), request()).problem).toContain('già creato')
    expect(applyShadowCloud(ended, { ...roll(), declaration: { ...roll().declaration!, id: 'cast-2' } }, battle(), request()).pc?.shadowCloud?.rollId).toBe('cast-2')
  })

  it('ends a cloud while unconscious, cursed or dead, preserving other hidden sources and its receipt', () => {
    const active = applyShadowCloud(hero({ classState: { cloaked: true }, conditions: ['hidden'] }), roll(), battle(), request()).pc!
    const pc = freeze({ ...active, dead: true, unconscious: true, hf: { curse: 'petrified' as const }, hpMarked: active.hpMax })
    const result = endShadowCloud(pc)
    expect(result.pc).toEqual({ ...pc, shadowCloud: { ...pc.shadowCloud, active: false } })
    expect(result.pc?.classState?.cloaked).toBe(true)
    expect(result.pc?.conditions).toEqual(['hidden'])
    expect(endShadowCloud(result.pc!).pc).toBe(result.pc)
  })

  it('updates only GM visibility after movement, even for a dead or cursed caster, without replaying the spell', () => {
    const active = applyShadowCloud(hero({ classState: { cloaked: true }, conditions: ['hidden'] }), roll(), battle(), request()).pc!
    const pc = freeze({ ...active, dead: true, unconscious: true, hpMarked: active.hpMax, hf: { curse: 'petrified' as const } })
    const combat = freeze(battle()), command = freeze({ ...request(), blockedEnemyIds: ['two'] })
    const random = vi.spyOn(Math, 'random')
    try {
      const result = updateShadowCloudScope(pc, combat, command)
      expect(result.problem).toBeUndefined()
      expect(result.pc).toEqual({ ...pc, shadowCloud: { ...pc.shadowCloud, blockedEnemyIds: ['two'] } })
      expect(result.pc?.shadowCloud?.rollId).toBe('cast-1')
      expect(result.pc?.shadowCloud?.active).toBe(true)
      expect(result.pc?.classState).toBe(pc.classState)
      expect(result.pc?.conditions).toBe(pc.conditions)
      expect(result.pc?.shadowCloud?.blockedEnemyIds).not.toBe(command.blockedEnemyIds)
      expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
  })

  it('can clear all sightlines or bind the active area to the current combat while keeping the original receipt', () => {
    const active = applyShadowCloud(hero(), roll(), null, { ...request(), blockedEnemyIds: [] }).pc!
    const scoped = updateShadowCloudScope(active, battle(), request()).pc!
    expect(scoped.shadowCloud).toEqual({ rollId: 'cast-1', active: true, combatId: 'combat', blockedEnemyIds: ['one'] })
    const outside = updateShadowCloudScope(scoped, null, { ...request(), blockedEnemyIds: [] }).pc!
    expect(outside.shadowCloud).toEqual({ rollId: 'cast-1', active: true, combatId: null, blockedEnemyIds: [] })
  })

  it('does not reactivate an ended cloud or create a cloud through a GM visibility correction', () => {
    const active = applyShadowCloud(hero(), roll(), battle(), request()).pc!
    const ended = freeze(endShadowCloud(active).pc!)
    expect(updateShadowCloudScope(ended, battle(), request()).pc).toBeUndefined()
    expect(updateShadowCloudScope(hero(), battle(), request()).pc).toBeUndefined()
    expect(ended.shadowCloud?.active).toBe(false)
    expect(ended.shadowCloud?.rollId).toBe('cast-1')
  })

  it.each([
    { confirmed: false }, { visibilityConfirmed: false },
    { blockedEnemyIds: ['one', 'one'] }, { blockedEnemyIds: ['missing'] },
    { blockedEnemyIds: [''] },
  ])('rejects an invalid visibility correction without replacing the active scope: %j', (patch) => {
    const active = freeze(applyShadowCloud(hero(), roll(), battle(), request()).pc!)
    const before = structuredClone(active)
    expect(updateShadowCloudScope(active, battle(), { ...request(), ...patch }).pc).toBeUndefined()
    expect(active).toEqual(before)
  })

  it('rejects malformed current combat and defeated targets when updating an active cloud', () => {
    const active = applyShadowCloud(hero(), roll(), battle(), request()).pc!
    const combat = battle()
    combat.adversaries[0].defeated = true
    expect(updateShadowCloudScope(active, combat, request()).pc).toBeUndefined()
    combat.adversaries[0].defeated = false
    combat.adversaries.push(combat.adversaries[0])
    expect(updateShadowCloudScope(active, combat, request()).pc).toBeUndefined()
    expect(updateShadowCloudScope(active, null, request()).pc).toBeUndefined()
  })

  it.each([
    ['foundation', { subclassStage: 'foundation' }],
    ['another subclass', { subclass: 'Ladro' }],
    ['another primary class', { classId: 'wizard' }],
    ['secondary rogue', { classId: 'wizard', subclass: 'Scuola della Guerra', subclassStage: 'mastery', multiclass: { classId: 'rogue', subclass: 'Ombra Notturna', spellcastTrait: 'finesse' } }],
    ['invalid stage', { subclassStage: 'invented' }], ['invalid advancements', { advancements: {} }],
  ] as [string, Partial<PC>][])('rejects an unavailable caster: %s', (_, patch) => {
    expect(shadowCloudCastProblem(hero(patch))).toEqual(expect.any(String))
    expect(applyShadowCloud(hero(patch), roll(), battle(), request())).toEqual({ problem: expect.any(String) })
  })

  it.each([
    { dead: true }, { unconscious: true }, { hpMarked: 6, hpMax: 6 },
    { hpMarked: NaN }, { hpMax: 0 }, { hf: { curse: 'petrified' } },
    { hf: { curse: 'weredrake' } }, { hf: { curse: 'invented' } }, { beastform: {} },
  ] as Partial<PC>[])('blocks incapacity before dice but permits recording an already settled cast: %j', (patch) => {
    expect(shadowCloudCastProblem(hero(patch))).toEqual(expect.any(String))
    expect(applyShadowCloud(hero(patch), roll(), battle(), request()).pc?.shadowCloud?.active).toBe(true)
  })

  it('accepts a recorded Fear-to-Hope conversion while rejecting invented conversions and false criticals', () => {
    const converted = { ...roll(), hope: 4, fear: 9, declaration: { ...roll().declaration!, kindConverted: true } }
    expect(applyShadowCloud(hero(), converted, battle(), request()).pc).toBeDefined()
    for (const cast of [
      { ...converted, declaration: { ...converted.declaration, kindConverted: false } },
      { ...converted, kind: 'crit' as const },
      { ...converted, hope: 9, fear: 4 },
      { ...converted, hope: 4, fear: 4 },
      { ...converted, declaration: { ...converted.declaration, kindConverted: 'true' } } as unknown as LastRoll,
    ]) expect(applyShadowCloud(hero(), cast, battle(), request()).pc).toBeUndefined()
  })

  it('grants Cloaked only for a confirmed living target in the same combat, ending with its source', () => {
    const combat = battle(), active = applyShadowCloud(hero(), roll(), combat, request()).pc!
    expect(shadowCloudCloaked(active, combat, 'one')).toBe(true)
    expect(shadowCloudCloaked(active, combat, 'two')).toBe(false)
    expect(shadowCloudCloaked(active, combat, '')).toBe(false)
    expect(shadowCloudCloaked(active, { ...combat, id: 'other' }, 'one')).toBe(false)
    expect(shadowCloudCloaked(active, null, 'one')).toBe(false)
    expect(shadowCloudCloaked(endShadowCloud(active).pc!, combat, 'one')).toBe(false)
    expect(shadowCloudCloaked(hero(), combat, 'one')).toBe(false)
    combat.adversaries[0].defeated = true
    expect(shadowCloudCloaked(active, combat, 'one')).toBe(false)
  })

  it.each([
    ['legacy roll', (cast: LastRoll) => { delete cast.declaration }],
    ['unrelated spell not declared as Shadow Cloud', (cast: LastRoll) => { delete (cast.declaration as unknown as Record<string, unknown>).feature }],
    ['another declared feature', (cast: LastRoll) => { Object.assign(cast.declaration!, { feature: 'other' }) }],
    ['wrong actor', (cast: LastRoll) => { cast.declaration!.pcId = 'other' }],
    ['wrong trait', (cast: LastRoll) => { cast.declaration!.trait = 'agility' }],
    ['not a spell', (cast: LastRoll) => { cast.declaration!.spell = false }],
    ['weapon attack', (cast: LastRoll) => { cast.declaration!.attack = true }],
    ['wrong difficulty', (cast: LastRoll) => { cast.declaration!.difficulty = 14 }],
    ['unknown difficulty', (cast: LastRoll) => { cast.declaration!.difficulty = null }],
    ['unsettled resources', (cast: LastRoll) => { cast.declaration!.resourcesApplied = false }],
    ['reaction', (cast: LastRoll) => { cast.reaction = true }],
    ['empty receipt', (cast: LastRoll) => { cast.declaration!.id = ' ' }],
    ['failed roll', (cast: LastRoll) => { cast.total = 14 }],
    ['false critical', (cast: LastRoll) => { cast.kind = 'crit' }],
    ['wrong prevailing die', (cast: LastRoll) => { cast.kind = 'fear' }],
    ['unlabelled critical', (cast: LastRoll) => { cast.fear = cast.hope }],
    ['zero face', (cast: LastRoll) => { cast.hope = 0 }],
    ['fractional face', (cast: LastRoll) => { cast.hope = 9.5 }],
    ['face outside d12', (cast: LastRoll) => { cast.hope = 13 }],
    ['non-finite total', (cast: LastRoll) => { cast.total = Infinity }],
  ])('rejects %s without dice or second payment', (_, invalidate) => {
    const cast = roll(), pc = freeze(hero()), combat = freeze(battle()), command = request()
    invalidate(cast)
    const before = structuredClone(pc), random = vi.spyOn(Math, 'random')
    try {
      expect(applyShadowCloud(pc, cast, combat, command)).toEqual({ problem: expect.any(String) })
      expect(pc).toEqual(before)
      expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
  })

  it.each([
    ['not confirmed', { confirmed: false }], ['visibility not confirmed', { visibilityConfirmed: false }],
    ['duplicate enemy', { blockedEnemyIds: ['one', 'one'] }], ['missing enemy', { blockedEnemyIds: ['missing'] }],
    ['invalid reference', { blockedEnemyIds: [''] }],
  ])('rejects visibility selection: %s', (_, patch) => {
    expect(applyShadowCloud(hero(), roll(), battle(), { ...request(), ...patch })).toEqual({ problem: expect.any(String) })
  })

  it('rejects defeated enemies, duplicate combat ids and references outside combat', () => {
    const combat = battle()
    combat.adversaries[0].defeated = true
    expect(applyShadowCloud(hero(), roll(), combat, request()).pc).toBeUndefined()
    combat.adversaries[0].defeated = false
    combat.adversaries.push(combat.adversaries[0])
    expect(applyShadowCloud(hero(), roll(), combat, request()).pc).toBeUndefined()
    expect(applyShadowCloud(hero(), roll(), null, request()).pc).toBeUndefined()
  })

  it.each([
    null, {}, { rollId: '', active: false, combatId: null, blockedEnemyIds: [] },
    { rollId: 'old', active: 'yes', combatId: null, blockedEnemyIds: [] },
    { rollId: 'old', active: true, combatId: null, blockedEnemyIds: ['one'] },
    { rollId: 'old', active: true, combatId: 'old-combat', blockedEnemyIds: ['one', 'one'] },
  ])('rejects malformed prior receipts without silently discarding them: %j', (shadowCloud) => {
    const pc = hero({ shadowCloud: shadowCloud as PC['shadowCloud'] })
    expect(applyShadowCloud(pc, roll(), battle(), request()).pc).toBeUndefined()
    expect(endShadowCloud(pc).pc).toBeUndefined()
    expect(updateShadowCloudScope(pc, battle(), request()).pc).toBeUndefined()
  })
})
