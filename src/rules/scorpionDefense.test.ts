import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { attackEvasion } from './attackDefenseMath.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { pcStats } from './equipment.ts'
import { rollD20 } from './dice.ts'

const assassin = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Assassino inventato', classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'specialization', coreRules: 'automatic', level: 5, ...patch })
const enemy = (patch: Partial<AdversaryInstance> = {}): AdversaryInstance => ({ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, atk: 0 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, activations: 0, tokens: 0, notes: '', marks: [{ kind: 'markedForDeath', pcId: 'another-assassin', tier: 1 }], ...patch })
const fight = (actor = enemy()): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [actor] })
const request = (patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: '8', confirmedTargets: false, tableRolls: [13], ...patch })
const context = (p: PC, patch: Partial<AttackDefenseContext> = {}): AttackDefenseContext => ({ id: 'attack', combatId: 'c', enemyId: 'a', roll: { ...rollD20({ modifier: 0, advantage: 0 }, () => 0.875), success: true }, targets: [{ id: p.id, name: p.name, evasion: 14, hit: true }], damageExpr: '8', damageInst: enemy(), advantage: 0, attackSides: 20, meleeTargets: ['p'], appliedIds: [], scorpionDefenses: { p: true }, ...patch })

describe('Posa dello Scorpione: Evasione contro il Marchiato a Morte', () => {
  it.each(['specialization', 'mastery'] as const)('applica +2 alla %s anche per il marchio di un altro assassino', (stage) => {
    const pc = assassin({ subclassStage: stage }), actor = enemy()
    expect(attackEvasion(pc, actor.id, { enemy: actor })).toEqual({ evasion: pcStats(pc).evasion + 2, sources: ['Posa dello Scorpione +2'] })
    expect(pc.evasionBonus).toBe(0)
  })

  it('non presume Specializzazione dalla Base, da un’altra gilda o dalla classe secondaria', () => {
    const actor = enemy()
    for (const pc of [assassin({ subclassStage: 'foundation' }), assassin({ subclass: 'Gilda degli Avvelenatori' }), assassin({ classId: 'wizard', subclass: 'Scuola della Guerra', subclassStage: 'mastery', multiclass: { classId: 'assassin', subclass: 'Gilda dei Carnefici', spellcastTrait: 'agility' } })]) {
      expect(attackEvasion(pc, actor.id, { enemy: actor, scorpion: true }).evasion).toBe(pcStats(pc).evasion)
    }
  })

  it('non duplica più marchi, non modifica la scheda e non usa i marchi di un altro attaccante', () => {
    const pc = assassin(), actor = enemy({ marks: [{ kind: 'markedForDeath', pcId: 'p' }, { kind: 'markedForDeath', pcId: 'other' }] })
    expect(attackEvasion(pc, 'a', { enemy: actor }).evasion).toBe(pcStats(pc).evasion + 2)
    expect(attackEvasion(pc, 'other', { enemy: actor }).evasion).toBe(pcStats(pc).evasion)
    expect(attackEvasion(pc, 'a', { enemy: { ...actor, marks: [] } }).evasion).toBe(pcStats(pc).evasion)
    expect(pcStats(pc).evasion).toBe(12)
  })

  it('in manuale richiede una scelta esplicita e consente di escludere il bonus già incluso', () => {
    const pc = assassin({ coreRules: 'manual', evasionBonus: 2 }), actor = enemy()
    expect(attackEvasion(pc, 'a', { enemy: actor }).evasion).toBe(pcStats(pc).evasion)
    expect(attackEvasion(pc, 'a', { enemy: actor, scorpion: true }).evasion).toBe(pcStats(pc).evasion + 2)
    expect(attackEvasion(assassin(), 'a', { enemy: actor, scorpion: false }).evasion).toBe(12)
  })

  it('confronta lo stesso attacco con ogni difesa e conserva la scelta effettiva', () => {
    const pcs = [assassin(), assassin({ id: 'q', subclassStage: 'foundation' })]
    const r = prepareAdversaryAttack(fight(), pcs, 4, 'a', request({ targets: ['p', 'q'], confirmedTargets: true }))
    expect(r.targets).toEqual([{ id: 'p', name: pcs[0].name, evasion: 14, hit: false }, { id: 'q', name: pcs[1].name, evasion: 12, hit: true }])
    expect(r.scorpionDefenses).toEqual({ p: true, q: false })
    expect(pcs.map((p) => p.evasionBonus)).toEqual([0, 0])
  })

  it('conserva il critico naturale anche quando l’Evasione supera il risultato', () => {
    const r = prepareAdversaryAttack(fight(), [assassin({ evasionBonus: 20 })], 4, 'a', request({ tableRolls: [20] }))
    expect(r.roll?.crit).toBe(true)
    expect(r.targets?.[0]).toMatchObject({ evasion: 34, hit: true })
  })

  it('rifiuta richieste non disponibili prima di Paura, attivazioni e dadi', () => {
    const rng = vi.fn(() => 0.5), c = fight(), pc = assassin({ subclassStage: 'foundation' })
    for (const selection of [{ p: true }, { absent: true }, { p: 'yes' }]) {
      const out = prepareAdversaryAttack(c, [pc], 4, 'a', request({ fear: 1, scorpionDefenses: selection as unknown as Record<string, boolean> }), rng)
      expect(out.problem).toContain('Posa dello Scorpione')
      expect(out.combat).toBeUndefined()
    }
    expect(rng).not.toHaveBeenCalled()
    expect(c.adversaries[0].activations).toBe(0)
  })

  it('il rilancio ricalcola contro i marchi attuali mantenendo il consenso catturato', () => {
    const pc = assassin(), wizard = assassin({ id: 'w', classId: 'wizard', subclass: 'Scuola della Guerra', hope: 3 })
    const ctx = context(pc), use = { ownerId: 'w', kind: 'wizard-attack' as const, confirmed: true, tableAttack: [13] }
    const out = resolveAttackDefense([pc, wizard], fight(), ctx, use)
    expect(out.context?.targets[0]).toMatchObject({ evasion: 14, hit: false })
    expect(out.context?.scorpionDefenses).toEqual({ p: true })
    expect(out.pcs?.[0]).toEqual(pc)
    expect(out.pcs?.[1].hope).toBe(0)
    expect(resolveAttackDefense([pc, wizard], fight(enemy({ marks: [] })), ctx, use).context?.targets[0]).toMatchObject({ evasion: 12, hit: true })
    expect(resolveAttackDefense([pc, wizard], fight(), { ...ctx, scorpionDefenses: { p: false } }, use).context?.targets[0]).toMatchObject({ evasion: 12, hit: true })
    expect(resolveAttackDefense([pc, wizard], fight(), { ...ctx, scorpionDefenses: undefined }, use).context?.targets[0]).toMatchObject({ evasion: 12, hit: true })
  })
})
