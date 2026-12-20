import { describe, expect, it } from 'vitest'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { availableAttackDefenses, resolveAttackDefense, type AttackDefenseContext } from './attackDefenses.ts'
import { pcStats } from './equipment.ts'
import { rollD20 } from './dice.ts'

const hero = (feature: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', classId: 'wizard', subclass: '', armorMarked: 0, stressMarked: 0, armor: { id: 'arm', name: 'Cotta inventata', source: 'custom', tier: 4, baseMajor: 13, baseSevere: 36, baseScore: 7, feature }, ...patch })
const actor = (): AdversaryInstance => ({ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 3, atk: 0 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: true, activations: 1, tokens: 0, notes: '' })
const fight = (): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [actor()], gmActivations: 1 })
/** Tiro d'attacco totale = Evasione + 2 (dado 1 + modificatore) */
const context = (p: PC, patch: Partial<AttackDefenseContext> = {}): AttackDefenseContext => {
  const evasion = pcStats(p).evasion
  return { id: 'attack', combatId: 'c', enemyId: 'a', targets: [{ id: p.id, name: p.name, evasion, hit: true }], roll: { ...rollD20({ modifier: evasion + 1, advantage: 0 }, () => 0), success: true }, damageExpr: 'd6', damageInst: actor(), advantage: 0, attackSides: 20, meleeTargets: ['p'], appliedIds: [], ...patch }
}

describe('Fermatempo: reazione dell’armatura all’attacco in arrivo', () => {
  it('segna una Casella Armatura e aggiunge il d4 all’Evasione solo contro questo attacco', () => {
    const pc = hero('Fermatempo: proprietà inventata'), c = fight(), ctx = context(pc), evasion = pcStats(pc).evasion
    expect(ctx.roll.total).toBe(evasion + 2)
    expect(availableAttackDefenses([pc], ctx).map((x) => x.kind)).toContain('timeslowing')
    expect(resolveAttackDefense([pc], c, ctx, { ownerId: pc.id, kind: 'timeslowing', confirmed: true, value: 5 }).problem).toContain('d4')
    expect(resolveAttackDefense([pc], c, ctx, { ownerId: pc.id, kind: 'timeslowing', confirmed: false, value: 2 }).problem).toBeTruthy()
    const low = resolveAttackDefense([pc], c, ctx, { ownerId: pc.id, kind: 'timeslowing', confirmed: true, value: 2 })
    expect(low.pcs?.[0]).toMatchObject({ armorMarked: 1, stressMarked: 0 })
    expect(low.context?.targets[0]).toMatchObject({ evasion: evasion + 2, hit: true })
    const high = resolveAttackDefense([pc], c, ctx, { ownerId: pc.id, kind: 'timeslowing', confirmed: true, value: 3 })
    expect(high.context?.targets[0]).toMatchObject({ evasion: evasion + 3, hit: false })
    expect(high.context?.damage).toBeUndefined()
    expect(high.note).toContain('1 Casella Armatura')
    // la scheda non cambia Evasione e la reazione non si ripete sullo stesso attacco
    expect(pcStats(high.pcs![0]).evasion).toBe(evasion)
    expect(resolveAttackDefense(high.pcs!, high.combat!, ctx, { ownerId: pc.id, kind: 'timeslowing', confirmed: true, value: 1 }).problem).toBeTruthy()
  })

  it('tira il d4 nell’app quando il valore manca', () => {
    const pc = hero('Timeslowing: invented property'), ctx = context(pc)
    const rolled = resolveAttackDefense([pc], fight(), ctx, { ownerId: pc.id, kind: 'timeslowing', confirmed: true }, () => 0.99)
    expect(rolled.context?.shieldBonuses?.[pc.id]).toBe(4)
  })

  it('con un’armatura Dolorose non esiste insieme; senza caselle, senza colpo o con altra proprietà non compare', () => {
    const pc = hero('Fermatempo: proprietà inventata')
    expect(availableAttackDefenses([{ ...pc, armorMarked: 7 }], context(pc)).map((x) => x.kind)).not.toContain('timeslowing')
    expect(availableAttackDefenses([pc], context(pc, { targets: [{ id: pc.id, name: pc.name, evasion: 30, hit: false }] })).map((x) => x.kind)).not.toContain('timeslowing')
    const other = hero('Rinforzata: altra proprietà')
    expect(availableAttackDefenses([other], context(other)).map((x) => x.kind)).not.toContain('timeslowing')
  })
})
