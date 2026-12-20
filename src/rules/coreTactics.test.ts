// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { classAction } from './classActions.ts'
import { applyPcEvent } from './effects.ts'
import { focusTarget, slayerPool } from './coreTactics.ts'
import { finishTacticRoll, NO_TACTICS, prepareTacticRoll, rollTacticDamage } from './tacticRoll.ts'
import { rollDuality } from './dice.ts'
import { applyDowntimeMoves } from './downtime.ts'
import { applyRollResources } from './rollResources.ts'
import { cleanTableState } from './pcSheet.ts'
import { safeClassState } from './classState.ts'
import { useStore } from '../store/useStore.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'r', name: 'Eroe inventato', classId: 'ranger', hope: 4, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Bersaglio inventato', template: blankAdversary(), hpMarked: 0, stressMarked: 0, defeated: false, acted: false, tokens: 0, conditions: [], notes: '' }] })
const success = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 10, table: { hope: 10, fear: 2 } })

describe('Focus e Dadi dello Sterminatore', () => {
  it('paga prima del tiro, marca solo se colpisce e non aggiunge dadi al danno', () => {
    const pc = hero(), combat = fight(), options = { ...NO_TACTICS, targetId: 'a', focusNew: true }
    const paid = prepareTacticRoll(pc, options, combat, true, false, 2)
    expect(paid.pc?.hope).toBe(3)
    expect(paid.bonus).toBe(0)
    expect(finishTacticRoll(paid.pc!, options, combat, { ...success, success: false }, 'x', false).pc.classState?.rangerFocus).toBeUndefined()
    const active = finishTacticRoll(paid.pc!, options, combat, success, 'x', false).pc
    expect(focusTarget(active, combat)?.id).toBe('a')
    expect(applyPcEvent(active, 'scene').classState?.rangerFocus).toBeTruthy()
    expect(prepareTacticRoll({ ...pc, hope: 2 }, options, combat, true, false, 2).pc).toBeUndefined()
    expect(prepareTacticRoll(pc, options, combat, true, true, 0).pc).toBeUndefined()
  })
  it('rilancia solo i due d12 e rimuove Focus anche se il secondo tiro fallisce', () => {
    const pc = hero({ classState: { rangerFocus: { targetId: 'a', label: 'Bersaglio' } } })
    const options = { ...NO_TACTICS, targetId: 'a', focusRetry: true, retryValues: [11, 2] as [number, number] }
    const first = rollDuality({ modifier: 1, advantage: 1, disadvantage: 0, difficulty: 19, table: { hope: 1, fear: 2, advantageDie: 4, extra: 3 } })
    const out = finishTacticRoll(pc, options, fight(), first, 'x', false)
    expect(out).toMatchObject({ retried: true, roll: { hope: 11, fear: 2, extra: 3, advantageApplied: 4, total: 21, success: true } })
    expect(out.pc.classState?.rangerFocus).toBeNull()
    expect(prepareTacticRoll(pc, { ...options, retryValues: [20, 2] }, fight(), true, false, 0).pc).toBeUndefined()
  })
  it('Stress sul bersaglio: un danno confermato una volta, anche con due fonti', () => {
    const combat = fight(), pc = hero({ subclass: 'Apripista', classState: { rangerFocus: { targetId: 'a', label: 'Bersaglio' } } })
    const action = { kind: 'focusHit', targetId: 'a', hitId: 'danno-1', severe: true } as const
    const hit = classAction([pc], pc.id, action, () => 'x', Math.random, combat)
    expect(hit.combat?.adversaries[0].stressMarked).toBe(2)
    expect(classAction(hit.pcs!, pc.id, action, () => 'x', Math.random, hit.combat).pcs).toBeUndefined()
    expect(combat.adversaries[0].stressMarked).toBe(0)
  })
  it('Dominante è della Maestria primaria e rimuove Paura solo se colpisce', () => {
    const pc = hero({ subclass: 'Apripista', subclassStage: 'mastery', classState: { rangerFocus: { targetId: 'a', label: 'Bersaglio' } } })
    const options = { ...NO_TACTICS, targetId: 'a', dominant: true }
    expect(prepareTacticRoll(pc, options, fight(), true, false, 0).pc?.hope).toBe(3)
    expect(finishTacticRoll(pc, options, fight(), success, 'x', false).fearReduction).toBe(1)
    expect(prepareTacticRoll({ ...pc, classId: 'wizard', multiclass: { classId: 'ranger', subclass: 'Apripista', spellcastTrait: 'agility' } }, options, fight(), true, false, 0).pc).toBeUndefined()
  })
  it('conserva d6 al posto della Speranza del tiro, entro Competenza; reazioni escluse', () => {
    const pc = hero({ classId: 'warrior', subclass: 'Chiamata dello Sterminatore', proficiency: 2 })
    const options = { ...NO_TACTICS, storeSlayer: true }
    const out = finishTacticRoll(pc, options, null, success, 'r1', false)
    expect(out.replaceHope).toBe(true)
    expect(slayerPool(out.pc)).toBe(1)
    expect(finishTacticRoll({ ...out.pc, classState: { slayerDice: 2 } }, options, null, success, 'r2', false).replaceHope).toBe(false)
    expect(finishTacticRoll(pc, options, null, success, 'r3', true).replaceHope).toBe(false)
    const markPc = vi.fn(), changeFear = vi.fn()
    applyRollResources({ ...pc, hf: { wolfForm: true } }, success, false, { markPc, changeFear }, { replaceHope: true })
    expect(markPc.mock.calls).toEqual([[pc.id, 'stress', 1, 'Forma di Lupo: tiro con Speranza']])
    expect(changeFear).not.toHaveBeenCalled()
  })
  it('spesa reale e rilancio degli 1 una volta per lungo, nessun consumo su valori invalidi', () => {
    const pc = hero({ classId: 'warrior', subclass: 'Chiamata dello Sterminatore', subclassStage: 'specialization', classState: { slayerDice: 3 } })
    const options = { ...NO_TACTICS, slayerAttack: 2, slayerValues: [1, 4], rerollOnes: true }
    const paid = prepareTacticRoll(pc, options, null, true, false, 0, () => 0.99)
    expect(paid.bonus).toBe(10)
    expect(slayerPool(paid.pc!)).toBe(1)
    expect(prepareTacticRoll(paid.pc!, { ...options, slayerAttack: 1, slayerValues: [1] }, null, true, false, 0).pc).toBeUndefined()
    expect(prepareTacticRoll(pc, { ...options, slayerValues: [9, 2] }, null, true, false, 0).pc).toBeUndefined()
    expect(prepareTacticRoll(applyPcEvent(paid.pc!, 'longRest'), { ...options, slayerAttack: 1, slayerValues: [1] }, null, true, false, 0).pc).toBeTruthy()
  })
  it('critico include i d6 ma non raddoppia bonus fissi; rilancia solo gli 1 della riserva', () => {
    expect(rollTacticDamage('1d8+2+2d6', 2, true, false, () => 0)).toMatchObject({ total: 25, bonusFromCrit: 20, rolls: [1, 1, 1] })
    const values = [0, 0, 0.5, 0.99]; let i = 0
    expect(rollTacticDamage('1d8+2d6', 2, false, true, () => values[i++])).toMatchObject({ rolls: [1, 6, 4], total: 11 })
    const noRng = () => { throw new Error('Non deve tirare in fase di pagamento') }
    const pc = hero({ classState: { slayerDice: 1 } })
    expect(classAction([pc], pc.id, { kind: 'slayerSpend', count: 1, deferRoll: true }, () => 'x', noRng).pcs?.[0].classState?.slayerDice).toBe(0)
  })
  it('Addestramento Marziale concede dadi anche agli alleati che scelgono la mossa; conversione di sessione', () => {
    const pc = hero({ classId: 'warrior', subclass: 'Chiamata dello Sterminatore', subclassStage: 'mastery', proficiency: 3 })
    const ally = hero({ id: 'ally', classId: 'wizard' })
    const trained = applyDowntimeMoves([pc, ally], ['r', 'ally'], { r: [{ key: 'martialTraining' }], ally: [{ key: 'martialTraining' }] }, 'short')
    expect(trained.pcs?.map(slayerPool)).toEqual([1, 1])
    expect(applyDowntimeMoves([ally], ['ally'], { ally: [{ key: 'martialTraining' }] }, 'long').pcs).toBeUndefined()
    const after = applyPcEvent(trained.pcs![0], 'session')
    expect(after.hope).toBe(5)
    expect(slayerPool(after)).toBe(0)
    expect(cleanTableState(trained.pcs![1]).classState?.slayerDice).toBe(0)
    expect(safeClassState({ rangerFocus: { targetId: 3, label: 'x' }, slayerDice: -3 })).toMatchObject({ rangerFocus: null, slayerDice: 0 })
  })
  it('costi del danno congiunti: un A Raccolta non più disponibile non consuma Stress o riserva', () => {
    const pc = hero({ subclass: 'Apripista', classState: { slayerDice: 2 } })
    const failed = classAction([pc], pc.id, { kind: 'tacticDamage', slayerCount: 1, rallyId: 'assente', ruthless: true }, () => 'x')
    expect(failed.pcs).toBeUndefined()
    expect(pc).toMatchObject({ stressMarked: 0, classState: { slayerDice: 2 } })
    const ready = { ...pc, classState: { ...pc.classState, rallyDice: [{ id: 'd', fromId: 'b', sides: 8 as const }] } }
    const used = classAction([ready], pc.id, { kind: 'tacticDamage', slayerCount: 1, rallyId: 'd', ruthless: true }, () => 'x')
    expect(used.pcs?.[0]).toMatchObject({ stressMarked: 1, classState: { slayerDice: 1, rallyDice: [] } })
    expect(used.sides).toBe(8)
  })
  it('un costo di classe all’ultimo Stress conserva Furia Ululante anche nel nuovo percorso', () => {
    const pc = hero({ subclass: 'Apripista', stressMax: 3, stressMarked: 2, hf: { transformation: 'werewolf', wolfForm: true } })
    useStore.setState({ pcs: [pc], log: [] })
    expect(useStore.getState().actPcClass(pc.id, { kind: 'tacticDamage', slayerCount: 0, ruthless: true }).problem).toBeUndefined()
    expect(useStore.getState().pcs[0].hf?.wolfForm).toBe(false)
    expect(useStore.getState().log[0].text).toContain('Furia Ululante')
    useStore.getState().resetAll()
  })
})
