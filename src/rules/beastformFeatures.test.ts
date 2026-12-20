import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { ActiveBeastform, Combat, PC } from '../types.ts'
import { beastformActionProblem, beastformHitChoices, hasBeastFeature, resolveBeastformFeature, tickBeastPoison } from './beastformFeatures.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext } from './attackMoments.ts'
import { applyPcEvent } from './effects.ts'
import { resolveIncomingDamage } from './incomingDamage.ts'
import { pcStats } from './equipment.ts'
import { entryExitInfos, prepareEntryExitRoll } from './entryExit.ts'
import { resolveAttackDefense } from './attackDefenses.ts'
import { rollD20 } from './dice.ts'
import { resolveAdversaryAction } from './adversaryActions.ts'

const form = (features: string[], kind: ActiveBeastform['kind'] = 'standard'): ActiveBeastform => ({ name: 'Forma inventata', formIds: ['f'], kind, tier: 3, traitBonuses: {}, evasion: 0, attack: { trait: 'strength', range: 'Melee', damage: 'd8+2', damageType: 'phy' }, damageBonus: 0, thresholds: 0, advantages: [], features: features.map((name) => ({ name, text: '' })), fragile: false, since: 1 })
const hero = (features: string[]): PC => ({ ...newPc(), id: 'p', name: 'Druido', classId: 'druid', subclass: '', coreRules: 'manual', hope: 6, stressMax: 6, stressMarked: 0, proficiency: 2, beastform: form(features), armor: { id: 'armor', name: 'Inventata', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 4, feature: '', source: 'custom' }, armorMarked: 0 })
const fight = (): Combat => ({ id: 'c', name: 'Prova', environment: null, startedAt: 1, adversaries: ['a', 'b'].map((id) => ({ id, label: id, template: { ...blankAdversary(), hp: 10, stress: 5, major: 5, severe: 10, difficulty: id === 'a' ? 10 : 30, atk: 0, damage: '4' }, hpMarked: 0, stressMarked: 0, conditions: [], acted: false, defeated: false, tokens: 0, notes: '' })) })
const context = (): AttackMomentContext => ({ id: 'attack', combatId: 'c', ownerId: 'p', beastformSince: 1, roll: { hope: 8, fear: 2, total: 12, modifier: 2, extra: 0, advantageDice: [], advantageApplied: 0, withHope: true, crit: false, success: true }, damage: { expr: '2d8+2', rolls: [1, 5], modifier: 2, bonusFromCrit: 0, total: 8 }, magic: false, meleeWeapon: true, weaponDice: 2, targetId: 'a', used: [] })

describe('privilegi della forma: proprietà e fonte', () => {
  it.each(['standard', 'evolved', 'hybrid'] as const)('riconosce solo privilegi scelti della forma %s', (kind) => {
    const pc = { ...hero(['Venomous Bite']), beastform: form(['Venomous Bite'], kind) }
    expect(hasBeastFeature(pc, 'bite')).toBe(true); expect(hasBeastFeature(pc, 'snap')).toBe(false)
    expect(availableAttackMoments(pc, context()).some((c) => c.id === 'beast-bite')).toBe(true)
    expect(beastformHitChoices(pc, { ...context(), beastformSince: 0 })).toEqual([])
  })
  it.each([
    ['Colpo Azzoppante', 'beast-hobble', ['vulnerable'], 1, 6], ['Morso Velenoso', 'beast-bite', [], 0, 6],
    ['Azzannare', 'beast-snap', ['restrained', 'vulnerable'], 0, 5], ['Signore dell’Oceano', 'beast-ocean', ['restrained'], 0, 6],
  ] as const)('%s paga e applica una fonte distinta una sola volta', (feature, kind, conditions, stress, hope) => {
    const pc = hero([feature]), combat = fight()
    combat.adversaries[0].effects = [{ id: 'other', name: 'Altro', source: 'Altro PG', conditions: ['vulnerable'] }]
    const done = resolveAttackMoment([pc], combat, context(), { kind, confirmed: true, hitConfirmed: true }, () => 0)
    expect(done.problem).toBeUndefined(); expect(done.pcs?.[0]).toMatchObject({ stressMarked: stress, hope })
    expect(done.combat?.adversaries[0].effects?.[0].id).toBe('other')
    expect(done.combat?.adversaries[0].effects?.[1].conditions).toEqual(conditions)
    expect(resolveAttackMoment(done.pcs!, done.combat!, context(), { kind, confirmed: true, hitConfirmed: true }).pcs).toBeUndefined()
  })
  it('Mazzata aggiunge un solo dado della forma, preservando il bonus fisso', () => {
    const pc = hero(['Mazzata Feroce']), done = resolveAttackMoment([pc], fight(), context(), { kind: 'beast-maul', confirmed: true, hitConfirmed: true, values: [3] })
    expect(done.context?.damage).toMatchObject({ total: 11, modifier: 2, rolls: [1, 5, 3] })
    expect(done.pcs?.[0].hope).toBe(5)
  })
  it('Branco, Furia e Rapace modificano solo i dadi pertinenti e non il massimo critico già presente', () => {
    for (const [feature, kind, values, total] of [['Caccia del Branco', 'beast-pack', [3], 11], ['Furia Belluina', 'beast-rampage', [4], 12], ['Rapace Letale', 'beast-raptor', [7], 14]] as const) {
      const pc = hero([feature]), done = resolveAttackMoment([pc], fight(), context(), { kind, confirmed: true, hitConfirmed: true, values: [...values] })
      expect(done.problem).toBeUndefined(); expect(done.context?.damage.total).toBe(total)
      expect(done.context?.damage.bonusFromCrit).toBe(0)
    }
  })
  it('Colpi Devastanti richiede il danno Grave effettivo e non ripete quello ordinario', () => {
    const pc = hero(['Colpi Devastanti']), c = fight(), rng = vi.fn(() => 0)
    expect(resolveAttackMoment([pc], c, context(), { kind: 'beast-crushing', confirmed: true, hitConfirmed: true }, rng).pcs).toBeUndefined()
    const done = resolveAttackMoment([pc], c, context(), { kind: 'beast-crushing', confirmed: true, hitConfirmed: true, severeConfirmed: true }, rng)
    expect(done.combat?.adversaries[0].hpMarked).toBe(1); expect(done.pcs?.[0].stressMarked).toBe(1)
    expect(rng).not.toHaveBeenCalled()
  })
})

describe('azioni e durate della forma', () => {
  it('Guscio: costo, resistenza, riduzione dopo resistenza e blocco azioni finché resta quella forma', () => {
    const pc = hero(['Guscio Corazzato']), c = fight()
    const done = resolveBeastformFeature([pc], c, 2, { id: 'shell', pcId: pc.id, key: 'shell', targetIds: [], confirmed: true })
    expect(done.pcs?.[0].armorMarked).toBe(1); expect(beastformActionProblem(done.pcs![0])).toContain('Guscio')
    const hit = resolveIncomingDamage(done.pcs!, done.combat!, { id: 'hit', pcId: pc.id, amount: 20, damageType: 'phy', resistance: 'none', direct: true, useArmor: false }, () => 'last')
    expect(hit.note).toContain('Guscio'); expect(hit.hp).toBe(2)
    expect(beastformActionProblem({ ...done.pcs![0], beastform: null })).toBeNull()
    expect(beastformActionProblem({ ...done.pcs![0], beastform: { ...pc.beastform!, since: 2 } })).toBeNull()
  })
  it('Inflessibile risparmia la casella senza perdere la riduzione e non può inventare dadi', () => {
    const pc = hero(['Inflessibile']), c = fight(), base = { id: 'hit', pcId: pc.id, amount: 12, damageType: 'phy' as const, resistance: 'none' as const, useArmor: true, direct: false }
    const done = resolveIncomingDamage([pc], c, { ...base, protection: { confirmed: true, unyieldingDice: [5] } }, () => 'last')
    expect(done.problem).toBeUndefined(); expect(done.pcs?.[0].armorMarked).toBe(0); expect(done.hp).toBe(2)
    expect(resolveIncomingDamage([pc], c, { ...base, protection: { confirmed: true, unyieldingDice: [7] } }, () => 'last').pcs).toBeUndefined()
  })
  it('Vista a Volo d’Uccello dà l’informazione al destinatario, una volta per riposo e un solo tiro pertinente', () => {
    const pc = hero(['Vista a Volo d’Uccello']), q = { ...newPc(), id: 'q' }
    const done = resolveBeastformFeature([pc, q], fight(), 2, { id: 'bird', pcId: pc.id, key: 'bird', targetIds: [], allyId: q.id, confirmed: true })
    expect(entryExitInfos(done.pcs![1])).toHaveLength(1)
    const used = prepareEntryExitRoll(done.pcs![1], entryExitInfos(done.pcs![1])[0].id)
    expect(used.advantage).toBe(1); expect(entryExitInfos(used.pc!)).toEqual([])
    expect(resolveBeastformFeature(done.pcs!, done.combat!, 2, { id: 'other', pcId: pc.id, key: 'bird', targetIds: [], confirmed: true }).pcs).toBeUndefined()
    expect(applyPcEvent(done.pcs![0], 'shortRest').resources?.find((r) => r.id === 'beast:bird:use')?.current).toBe(1)
  })
  it.each(['Travolgere', 'Demolire'] as const)('%s usa un tiro e applica Vulnerabile solo ai colpiti', (feature) => {
    const pc = hero([feature]), done = resolveBeastformFeature([pc], fight(), 2, { id: 'line', pcId: pc.id, key: feature === 'Travolgere' ? 'trample' : 'demolish', targetIds: ['a', 'b'], confirmed: true, table: { hope: 8, fear: 4 }, damageDice: [1, 1] })
    expect(done.problem).toBeUndefined(); expect(done.combat?.adversaries[0].effects?.[0].conditions).toEqual(['vulnerable'])
    expect(done.combat?.adversaries[1].hpMarked).toBe(0)
  })
  it('Palla di Cannone usa Competenza del lanciatore e metà danno automatico sul secondo bersaglio', () => {
    const pc = hero(['Palla di Cannone']), q = { ...newPc(), id: 'q', proficiency: 3, coreRules: 'manual' as const, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 } }
    const done = resolveBeastformFeature([pc, q], fight(), 2, { id: 'cannon', pcId: pc.id, key: 'cannon', allyId: q.id, trait: 'strength', targetIds: ['a', 'b'], confirmed: true, table: { hope: 8, fear: 4 }, damageDice: [1, 1, 1] })
    expect(done.problem).toBeUndefined(); expect(done.combat?.adversaries.map((a) => a.hpMarked)).toEqual([2, 1])
    expect(done.pcs?.[0]).toMatchObject({ hope: 5, stressMarked: 1 }); expect(done.pcs?.[1].hope).toBe(q.hope + 1)
  })
  it('Ragnatele usa Astuzia senza danno; Colpo Velenoso crea il veleno soltanto sui colpiti', () => {
    for (const [feature, key] of [['Ragnatele', 'web'], ['Colpo Velenoso', 'venom']] as const) {
      const pc = hero([feature]), done = resolveBeastformFeature([pc], fight(), 2, { id: key, pcId: pc.id, key, targetIds: ['a'], confirmed: true, table: { hope: 8, fear: 4 }, ...(key === 'venom' ? { damageDice: [1, 1] } : {}) })
      expect(done.problem).toBeUndefined()
      if (key === 'web') { expect(done.combat?.adversaries[0].hpMarked).toBe(0); expect(done.combat?.adversaries[0].effects?.[0].conditions).toEqual(['restrained']) }
      else expect(tickBeastPoison(done.combat!.adversaries[0], () => 0).hpMarked).toBe(2)
    }
  })
  it('Preda Sfuggente paga Stress e cambia solo questa difesa; veleno scatta nelle azioni native', () => {
    const pc = hero(['Preda Sfuggente']), c = fight(), ctx = { id: 'def', combatId: 'c', enemyId: 'a', roll: rollD20({ modifier: 0, advantage: 0 }, () => .55), targets: [{ id: pc.id, name: pc.name, evasion: pcStats(pc).evasion, hit: true }], damageExpr: '4', damageInst: c.adversaries[0], advantage: 0 as const, attackSides: 20 as const, meleeTargets: [], appliedIds: [] }
    const done = resolveAttackDefense([pc], c, ctx, { ownerId: pc.id, kind: 'beast-elusive', confirmed: true, value: 4 })
    expect(done.pcs?.[0].stressMarked).toBe(1); expect(done.context?.targets[0].evasion).toBe(pcStats(pc).evasion + 4)
    c.adversaries[0].effects = [{ id: 'beast:poison:source', name: 'Avvelenato', source: 'Druido', conditions: [] }]
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    const acted = resolveAdversaryAction(c, 2, 'a', { mode: 'action' })
    expect(acted.combat?.adversaries[0].hpMarked).toBe(1)
    random.mockRestore()
  })
})
