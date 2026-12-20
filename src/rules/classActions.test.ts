import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { classAction, classUses, CORE_COUNTER } from './classActions.ts'
import { isUnstoppable, rallySides } from './classState.ts'
import { applyPcEvent, conditionsOf } from './effects.ts'
import { resolveDamage } from './damage.ts'
import { pcStats } from './equipment.ts'

let serial = 0
const makeId = () => `inventato-${++serial}`
const hero = (id: string, classId: PC['classId']): PC => ({ ...newPc(), id, name: id, classId, coreRules: 'automatic' })
describe('dadi e privilegi core', () => {
  it('assegna un dado a ciascun alleato scelto e a sé, una volta per sessione', () => {
    const bard = hero('Bardo inventato', 'bard'), ally = hero('Alleato inventato', 'warrior')
    const result = classAction([bard, ally], bard.id, { kind: 'rally', targets: [ally.id] }, makeId)
    expect(result.pcs?.map((p) => p.classState?.rallyDice?.[0].sides)).toEqual([6, 6])
    expect(classUses(result.pcs![0], CORE_COUNTER.rally)).toBe(0)
    expect(classAction(result.pcs!, bard.id, { kind: 'rally', targets: [ally.id] }, makeId).problem).toBeTruthy()
    expect(rallySides({ ...bard, level: 5 })).toBe(8)
    expect(rallySides({ ...bard, subclass: 'Oratore', subclassStage: 'mastery' })).toBe(10)
  })
  it('consuma il dado solo dal destinatario, con valore al tavolo o tiro per Stress', () => {
    const owner = hero('A', 'warrior')
    owner.classState = { rallyDice: [{ id: 'r1', fromId: 'B', sides: 6 }] }
    owner.stressMarked = 6
    const result = classAction([owner], owner.id, { kind: 'rallySpend', dieId: 'r1', purpose: 'stress', tableValue: 4 }, makeId)
    expect(result.pcs?.[0]).toMatchObject({ stressMarked: 2, classState: { rallyDice: [] } })
    expect(classAction(result.pcs!, owner.id, { kind: 'rallySpend', dieId: 'r1', purpose: 'roll' }, makeId).problem).toBeTruthy()
    expect(classAction([owner], owner.id, { kind: 'rallySpend', dieId: 'r1', purpose: 'stress', tableValue: 9 }, makeId).pcs).toBeUndefined()
    expect(classAction([{ ...owner, hope: 0 }], owner.id, { kind: 'rallySpend', dieId: 'r1', purpose: 'roll', hopeCost: 1 }, makeId).pcs).toBeUndefined()
    expect(owner.classState.rallyDice).toHaveLength(1)
  })
  it('Preghiera conserva i valori tirati, il Devoto scarta il minore', () => {
    const pc = { ...hero('S', 'seraph'), subclass: 'Emissario Divino', subclassStage: 'specialization' as const, spellcastTrait: 'strength' as const, traits: { ...newPc().traits, strength: 2 } }
    const numbers = [0, 0.99, 0.5]
    const result = classAction([pc], pc.id, { kind: 'prayerInit' }, makeId, () => numbers.shift()!)
    expect(result.pcs?.[0].classState?.prayerDice?.map((d) => d.value)).toEqual([4, 3])
    expect(classAction(result.pcs!, pc.id, { kind: 'prayerInit' }, makeId).problem).toBeTruthy()
    const dice = result.pcs![0].classState!.prayerDice!
    const spent = classAction(result.pcs!, pc.id, { kind: 'prayerSpend', targetId: pc.id, dieIds: [dice[0].id], purpose: 'hope' }, makeId)
    expect(spent.pcs?.[0].hope).toBe(6)
    expect(spent.pcs?.[0].classState?.prayerDice).toHaveLength(1)
    expect(classAction(spent.pcs!, pc.id, { kind: 'prayerSpend', targetId: pc.id, dieIds: [dice[0].id], purpose: 'roll' }, makeId).problem).toBeTruthy()
  })
  it('valida i dadi Preghiera del tavolo prima di segnare la preparazione', () => {
    const pc = { ...hero('S', 'seraph'), spellcastTrait: 'strength' as const, traits: { ...newPc().traits, strength: 2 } }
    expect(classAction([pc], pc.id, { kind: 'prayerInit', values: [0, 5] }, makeId).pcs).toBeUndefined()
    expect(classUses(pc, CORE_COUNTER.prayer)).toBe(1)
    const result = classAction([pc], pc.id, { kind: 'prayerInit', values: [1, 4] }, makeId)
    expect(result.pcs?.[0].classState?.prayerDice?.map((d) => d.value)).toEqual([1, 4])
  })
  it('Inarrestabile sospende le condizioni senza cancellarne le cause e aggiunge danni', () => {
    const pc = { ...hero('G', 'guardian'), conditions: ['restrained' as const], stressMarked: 7 }
    const active = classAction([pc], pc.id, { kind: 'unstoppable' }, makeId).pcs![0]
    expect(isUnstoppable(active)).toBe(true)
    expect(conditionsOf(active)).toEqual([])
    expect(pcStats(active).damageBonus).toBe(1)
    const after = applyPcEvent(active, 'scene')
    expect(isUnstoppable(after)).toBe(false)
    expect(conditionsOf(after)).toEqual(['restrained', 'vulnerable'])
    expect(classAction([after], pc.id, { kind: 'unstoppable' }, makeId).problem).toBeTruthy()
    expect(classAction([applyPcEvent(after, 'longRest')], pc.id, { kind: 'unstoppable' }, makeId).problem).toBeUndefined()
  })
  it('avanza solo una volta per tiro che ha inflitto PF, fino a superare il dado', () => {
    const pc = { ...hero('G', 'guardian'), level: 5 }
    let active = classAction([pc], pc.id, { kind: 'unstoppable' }, makeId).pcs![0]
    expect(active.classState?.unstoppable?.sides).toBe(6)
    active = classAction([active], pc.id, { kind: 'advanceUnstoppable', hitId: 'a' }, makeId).pcs![0]
    expect(active.classState?.unstoppable?.value).toBe(2)
    expect(classAction([active], pc.id, { kind: 'advanceUnstoppable', hitId: 'a' }, makeId).problem).toBeTruthy()
    for (let i = 0; i < 5; i++) active = classAction([active], pc.id, { kind: 'advanceUnstoppable', hitId: `b${i}` }, makeId).pcs![0]
    expect(active.classState?.unstoppable).toBeNull()
  })
  it('riduce la gravità prima dell’armatura e non consuma armatura se non serve', () => {
    expect(resolveDamage({ amount: 18, major: 8, severe: 16, severityReduction: 1, useArmor: true })).toMatchObject({ hp: 1, severity: 'minor', armorUsed: true })
    expect(resolveDamage({ amount: 3, major: 8, severe: 16, severityReduction: 1, useArmor: true })).toMatchObject({ hp: 0, armorUsed: false })
    expect(resolveDamage({ amount: 18, major: 8, severe: 16, severityReduction: 1, useArmor: true, direct: true }).hp).toBe(2)
  })
  it('i dadi di sessione non scadono con un riposo, ma spariscono alla nuova sessione', () => {
    const pc = hero('S', 'seraph')
    pc.classState = { prayerDice: [{ id: 'p', value: 4 }], rallyDice: [{ id: 'r', fromId: 'b', sides: 6 }] }
    expect(applyPcEvent(pc, 'longRest').classState?.prayerDice).toHaveLength(1)
    expect(applyPcEvent(pc, 'session').classState).toMatchObject({ prayerDice: [], rallyDice: [] })
  })
})
