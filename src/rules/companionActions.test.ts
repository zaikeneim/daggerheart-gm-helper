import { beforeEach, describe, expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc, useStore } from '../store/useStore.ts'
import { classAction, classUses, CORE_COUNTER } from './classActions.ts'
import { newCompanion } from './companion.ts'
import { applyPcEvent } from './effects.ts'
import { cleanTableState, sanitizePc } from './pcSheet.ts'
import { applyLevelUp } from './leveling.ts'
import { companionSpellcast } from './companion.ts'

const ranger = (): PC => ({ ...newPc(), id: 'r', name: 'Ranger inventato', classId: 'ranger', subclass: 'Ferale', companion: { ...newCompanion(), name: 'Piuma inventata', upgrades: ['comfort', 'bonded', 'armored'] } })
let serial = 0
const makeId = () => `evento-${++serial}`

beforeEach(() => useStore.getState().resetAll())

describe('azioni del compagno', () => {
  it('Conforto rimuove Stress a entrambi, una volta per riposo e non per scena/sessione', () => {
    const pc = ranger()
    pc.stressMarked = 2
    pc.companion!.stressMarked = 2
    const result = classAction([pc], pc.id, { kind: 'companionComfort', benefit: 'stress' }, makeId)
    expect(result.pcs?.[0]).toMatchObject({ stressMarked: 1, companion: { stressMarked: 1 } })
    const used = result.pcs![0]
    expect(classUses(used, CORE_COUNTER.comfort)).toBe(0)
    expect(classAction([applyPcEvent(used, 'scene')], pc.id, { kind: 'companionComfort', benefit: 'hope' }, makeId).problem).toBeTruthy()
    expect(classAction([applyPcEvent(used, 'session')], pc.id, { kind: 'companionComfort', benefit: 'hope' }, makeId).problem).toBeTruthy()
    expect(classAction([applyPcEvent(used, 'shortRest')], pc.id, { kind: 'companionComfort', benefit: 'hope' }, makeId).pcs?.[0].hope).toBe(pc.hope + 1)
    expect(classAction([{ ...pc, companion: { ...pc.companion!, away: true } }], pc.id, { kind: 'companionComfort', benefit: 'hope' }, makeId).pcs).toBeUndefined()
  })

  it('Corazzato valida la casella prima di evitare lo Stress', () => {
    const pc = ranger()
    const paid = classAction([pc], pc.id, { kind: 'companionHit', armored: true }, makeId).pcs![0]
    expect(paid).toMatchObject({ armorMarked: 1, companion: { stressMarked: 0 } })
    const noArmor = { ...pc, armorMarked: 99 }
    expect(classAction([noArmor], pc.id, { kind: 'companionHit', armored: true }, makeId).pcs).toBeUndefined()
    expect(classAction([pc], pc.id, { kind: 'companionHit' }, makeId).pcs?.[0].companion?.stressMarked).toBe(1)
  })

  it('ultimo PF anche da Stress: Legame usa tutti gli Stress liberi, una sola volta per evento', () => {
    const pc = ranger()
    pc.hpMarked = pc.hpMax - 1
    pc.stressMarked = pc.stressMax
    useStore.setState({ pcs: [pc] })
    useStore.getState().markPc(pc.id, 'stress', 1, 'prova inventata')
    const dying = useStore.getState().pcs[0]
    expect(dying.classState?.companionBond).toMatchObject({ used: false })
    const eventId = dying.classState!.companionBond!.id
    expect(classAction([dying], pc.id, { kind: 'companionBond', eventId, values: [1, 7, 6] }, makeId).pcs).toBeUndefined()
    const saved = classAction([dying], pc.id, { kind: 'companionBond', eventId, values: [1, 6, 2] }, makeId).pcs![0]
    expect(saved).toMatchObject({ hpMarked: pc.hpMax - 1, unconscious: false, companion: { stressMarked: 3, away: true }, classState: { companionBond: { used: true, rolls: [1, 6, 2] } } })
    expect(classAction([saved], pc.id, { kind: 'companionBond', eventId, values: [6, 6, 6] }, makeId).pcs).toBeUndefined()
  })

  it('Legame fallito consuma comunque gli Stress, non sceglie una mossa di morte e rifiuta eventi vecchi', () => {
    const pc = ranger()
    pc.hpMarked = pc.hpMax
    pc.classState = { companionBond: { id: 'caduta', used: false } }
    pc.companion!.stressMarked = 1
    expect(classAction([pc], pc.id, { kind: 'companionBond', eventId: 'vecchio' }, makeId).pcs).toBeUndefined()
    const failed = classAction([pc], pc.id, { kind: 'companionBond', eventId: 'caduta', values: [2, 3] }, makeId).pcs![0]
    expect(failed.hpMarked).toBe(pc.hpMax)
    expect(failed.dead).toBe(false)
    expect(failed.companion).toMatchObject({ stressMarked: 3, away: true })
    expect(failed.classState?.companionBond?.used).toBe(true)
  })

  it('vantaggio condizionale: reazioni non consumano la prossima azione; scena e azione sì', () => {
    const pc = ranger()
    const result = classAction([pc], pc.id, { kind: 'companionSuccess', rollId: 'tiro-1' }, makeId).pcs![0]
    expect(result.classState?.companionFollowUp).toBe(true)
    expect(applyPcEvent(result, 'attack').classState?.companionFollowUp).toBe(true)
    const next = applyPcEvent(result, 'action')
    expect(next.classState?.companionFollowUp).toBe(false)
    expect(classAction([next], pc.id, { kind: 'companionSuccess', rollId: 'tiro-1' }, makeId).pcs).toBeUndefined()
    expect(applyPcEvent(result, 'scene').classState?.companionFollowUp).toBe(false)
    expect(cleanTableState(result).classState?.companionFollowUp).toBe(false)
    const clean = sanitizePc({ ...pc, classState: { companionFollowUp: 'no', companionBond: { id: 'x', used: false, rolls: [7] } } })
    expect(typeof clean).not.toBe('string')
    expect((clean as PC).classState?.companionFollowUp).not.toBe(true)
    expect((clean as PC).classState?.companionBond).toBeUndefined()
  })

  it('la tappa aggiunge una vera Esperienza del compagno, senza inventare il nome', () => {
    const pc = ranger()
    const picks = [{ tier: 2 as const, id: 'hp' as const }, { tier: 2 as const, id: 'stress' as const }]
    const choices = { newExperience: 'Passo sulle nubi', traits: [], experiences: [] }
    const blank = applyLevelUp(pc, picks, choices).patch.companion!
    expect(blank.experiences).toHaveLength(3)
    expect(blank.experiences[2]).toEqual({ name: '', bonus: 2 })
    const named = applyLevelUp(pc, picks, { ...choices, newCompanionExperience: 'Scova le stelle' }).patch.companion!
    expect(named.experiences[2]).toEqual({ name: 'Scova le stelle', bonus: 2 })
    expect(pc.companion!.experiences).toHaveLength(2)
    expect(companionSpellcast({ ...pc, spellcastTrait: 'knowledge', multiclass: { classId: 'wizard', subclass: 'Scuola della Conoscenza', spellcastTrait: 'knowledge', originalSpellcastTrait: 'agility' } })).toBe('agility')
  })
})
