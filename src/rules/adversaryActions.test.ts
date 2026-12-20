import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { activationCount, activationLimit, hasOpenSpotlight, isSlow, resetGmTurn, resolveAdversaryAction } from './adversaryActions.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'

const enemy = (patch: Partial<AdversaryInstance> = {}): AdversaryInstance => ({ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', hp: 5, stress: 3, damage: '1d6' }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '', ...patch })
const fight = (adversaries = [enemy()]): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries })
const attack = (patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: '1d6', confirmedTargets: false, tableRolls: [12], ...patch })

describe('attivazioni e costi degli avversari', () => {
  it('primo Riflettori gratuito, azione usa quello aperto, secondo nemico costa Paura', () => {
    const c = fight([enemy(), enemy({ id: 'b' })])
    const first = resolveAdversaryAction(c, 4, 'a', { mode: 'spotlight' })
    expect(first.fear).toBe(4); expect(hasOpenSpotlight(first.combat!, 'a')).toBe(true)
    const action = resolveAdversaryAction(first.combat!, 4, 'a', { mode: 'action', fear: 2, stress: 1 })
    expect(action.fear).toBe(2); expect(action.combat!.adversaries[0]).toMatchObject({ activations: 1, activationOpen: false, stressMarked: 1 })
    expect(resolveAdversaryAction(action.combat!, 2, 'b', { mode: 'spotlight' }).fear).toBe(1)
  })
  it('Inesorabile permette X attivazioni, non X azioni gratuite', () => {
    const a = enemy(), c = fight([{ ...a, template: { ...a.template, features: [{ name: 'Inesorabile (3)', kind: 'Passive', text: 'Esempio inventato.' }] } }])
    expect(activationLimit(c.adversaries[0])).toBe(3)
    let result = resolveAdversaryAction(c, 4, 'a', { mode: 'action' })
    result = resolveAdversaryAction(result.combat!, result.fear!, 'a', { mode: 'action' })
    result = resolveAdversaryAction(result.combat!, result.fear!, 'a', { mode: 'action' })
    expect(result.fear).toBe(2); expect(activationCount(result.combat!.adversaries[0])).toBe(3)
    expect(resolveAdversaryAction(result.combat!, result.fear!, 'a', { mode: 'action' }).problem).toMatch(/Limite/)
  })
  it('Lento: preparazione distinta dai segnalini e conservata al turno seguente', () => {
    const a = enemy(), c = fight([{ ...a, tokens: 9, template: { ...a.template, slow: true } }])
    expect(isSlow(c.adversaries[0])).toBe(true)
    expect(resolveAdversaryAction(c, 4, 'a', { mode: 'action', fear: 2 }).problem).toMatch(/Lento/)
    const prepared = resolveAdversaryAction(c, 4, 'a', { mode: 'spotlight' })
    expect(prepared).toMatchObject({ prepared: true, fear: 4 })
    const next = resetGmTurn(prepared.combat!)
    expect(next.adversaries[0]).toMatchObject({ slowReady: true, activations: 0, tokens: 9 })
    const acted = resolveAdversaryAction(next, 4, 'a', { mode: 'action', fear: 2 })
    expect(acted.fear).toBe(2); expect(acted.combat!.adversaries[0].slowReady).toBe(false)
  })
  it('risorse insufficienti non consumano né attivazione né parte del costo', () => {
    const c = fight([enemy({ stressMarked: 3 })])
    expect(resolveAdversaryAction(c, 4, 'a', { mode: 'action', fear: 1, stress: 1 }).combat).toBeUndefined()
    expect(c.adversaries[0]).toMatchObject({ acted: false, stressMarked: 3 })
    expect(resolveAdversaryAction(c, 0, 'a', { mode: 'action', fear: 1 }).combat).toBeUndefined()
  })
  it('reazione non consuma Riflettori e conserva quelli già aperti', () => {
    const open = resolveAdversaryAction(fight(), 4, 'a', { mode: 'spotlight' }).combat!
    const r = resolveAdversaryAction(open, 4, 'a', { mode: 'reaction', stress: 1 })
    expect(r.combat!.gmActivations).toBe(1)
    expect(hasOpenSpotlight(r.combat!, 'a')).toBe(true)
  })
  it('eccezione GM richiede motivazione e non regala Paura o Stress', () => {
    const c = fight([enemy({ acted: true })])
    expect(resolveAdversaryAction(c, 4, 'a', { mode: 'action', overrideReason: '  ' }).problem).toMatch(/Limite/)
    expect(resolveAdversaryAction(c, 4, 'a', { mode: 'action', overrideReason: 'Reazione narrativa confermata' }).fear).toBe(3)
    expect(resolveAdversaryAction(c, 0, 'a', { mode: 'action', overrideReason: 'Eccezione' }).combat).toBeUndefined()
  })
  it('i vecchi booleani restano conteggiati finché non inizia un nuovo turno', () => {
    const c = fight([enemy({ acted: true }), enemy({ id: 'b' })])
    expect(resolveAdversaryAction(c, 4, 'b', { mode: 'spotlight' }).fear).toBe(3)
    expect(resetGmTurn(c).adversaries[0]).toMatchObject({ acted: false, activations: 0 })
  })
})

describe('attacco condiviso, gregari e bonus dello scontro', () => {
  const pcs: PC[] = [{ ...newPc(), id: 'p', name: 'Primo inventato', classId: 'bard', evasionBonus: 0 }, { ...newPc(), id: 'q', name: 'Secondo inventato', classId: 'bard', evasionBonus: 8 }]
  it('un unico d20, due Evasioni, un’espressione danno per tutti i colpiti', () => {
    const c = fight(), rng = vi.fn(() => 0.5)
    const r = prepareAdversaryAttack(c, pcs, 4, 'a', attack({ targets: ['p', 'q'], confirmedTargets: true }), rng)
    expect(r.targets?.map((p) => p.hit)).toEqual([true, false]); expect(r.roll?.rolls).toEqual([12]); expect(r.damage).toBe('1d6')
    expect(rng).not.toHaveBeenCalled()
  })
  it('bersagli non confermati, dadi o danni invalidi non pagano e non tirano', () => {
    const rng = vi.fn(() => 0.5)
    for (const patch of [{ targets: ['p', 'q'] }, { damage: 'non dadi' }, { tableRolls: [21] }, { targets: ['assente'] }]) expect(prepareAdversaryAttack(fight(), pcs, 4, 'a', attack(patch), rng).combat).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('l’Esperienza costa Paura in aggiunta ai Riflettori e al costo dell’attacco', () => {
    const a = enemy(), c = fight([{ ...a, template: { ...a.template, atk: 0, experiences: [{ name: 'Addestramento inventato', bonus: 2 }] } }, enemy({ id: 'b', acted: true })])
    const r = prepareAdversaryAttack(c, pcs, 4, 'a', attack({ experienceIndex: 0, fear: 1, stress: 2 }))
    expect(r.fear).toBe(1); expect(r.roll?.total).toBe(14); expect(r.combat!.adversaries[0].stressMarked).toBe(2)
  })
  it('Attacco in Massa: uno spotlight + un costo gruppo, tutti agiscono e sommano danni fissi', () => {
    const a = enemy(), template = { ...a.template, type: 'Minion' as const, damage: '3', atk: 0 }
    const c = fight(['a', 'b', 'c'].map((id) => ({ ...a, id, template })))
    const r = prepareAdversaryAttack(c, pcs, 4, 'a', attack({ damage: '3', groupIds: ['a', 'b', 'c'], confirmed: true }))
    expect(r.fear).toBe(3); expect(r.damage).toBe('9'); expect(r.combat!.adversaries.map((p) => p.activations)).toEqual([1, 1, 1])
    expect(resolveAdversaryAction(r.combat!, 3, 'b', { mode: 'action' }).problem).toMatch(/Limite/)
  })
  it('un gregario già attivato impedisce la spesa collettiva', () => {
    const a = enemy(), template = { ...a.template, type: 'Minion' as const }
    const c = fight([{ ...a, template }, { ...a, id: 'b', template, acted: true }])
    expect(prepareAdversaryAttack(c, pcs, 4, 'a', attack({ damage: '2', groupIds: ['a', 'b'], confirmed: true })).problem).toMatch(/gregario/)
  })
  it('bonus dello scontro applicato anche dopo dimezzamento Orda e per ciascun gregario', () => {
    const c = { ...fight(), damageBoost: 2 }
    expect(prepareAdversaryAttack(c, pcs, 4, 'a', attack({ damage: '1d4+1' })).damage).toBe('1d4+1+2')
    const a = enemy(), template = { ...a.template, type: 'Minion' as const }
    expect(prepareAdversaryAttack({ ...fight([{ ...a, template }, { ...a, id: 'b', template }]), damageBoost: 2 }, pcs, 4, 'a', attack({ damage: '1', groupIds: ['a', 'b'], confirmed: true })).damage).toBe('6')
  })
})
