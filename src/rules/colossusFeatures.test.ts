import { describe, expect, it } from 'vitest'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { blankAdversary } from '../store/factories.ts'
import { newPc } from '../store/core.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { colossusSegmentHp, collapseReady, releaseSlam, resolveColossusFury, resolveShrugOff, segmentClimbBonus, shaken, slamHeldBy } from './colossusFeatures.ts'
import type { DualityResult } from './dice.ts'

/** Colosso, segmenti e PG inventati; solo i titoli delle caratteristiche vengono dal manuale. */
const feature = (name: string, kind: 'Passive' | 'Action' | 'Reaction' = 'Passive') => ({ name, kind, text: 'Testo inventato.' })
const segment = (id: string, features: ReturnType<typeof feature>[] = [], hp = 3, hpMarked = 0): AdversaryInstance => ({ id, label: `Segmento ${id}`, template: { ...blankAdversary(), id, type: 'Solo', difficulty: 12, hp, major: 10, severe: 20, stress: 6, atk: 0, features }, hpMarked, stressMarked: 0, tokens: 0, conditions: [], notes: '', acted: false, defeated: false })
const combat = (adversaries: AdversaryInstance[], positions: Record<string, string> = {}, legIds?: string[]): Combat => ({ id: 'c', name: 'Scontro inventato', environment: null, startedAt: 0, adversaries, colossi: [{ id: 'g', name: 'Colosso inventato', segmentIds: adversaries.map((a) => a.id), major: 10, severe: 20, stress: 6, stressMarked: 0, brokenIds: [], fatalIds: [], cohesion: {}, positions, ...(legIds ? { legIds } : {}) }] })
const pcs = (): PC[] => ['p', 'q'].map((id) => ({ ...newPc(), id, name: id, coreRules: 'manual' as const, hope: 3, hpMarked: 0, stressMarked: 0, effects: [] }))
const attack = (patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: 'd6', confirmedTargets: true, ...patch })

describe('passive dei segmenti', () => {
  it('Attacchi (Mischia): immune agli attacchi a distanza; Corazzato −1 PF; Punto Debole +1 PF in Mischia', () => {
    const head = segment('h', [feature('Attacchi (Mischia)')]), armored = segment('a', [feature('Corazzato')]), weak = segment('w', [feature('Punto Debole')])
    expect(colossusSegmentHp(head, 2, { attack: true, melee: false }).hp).toBe(0)
    expect(colossusSegmentHp(head, 2, { attack: true, melee: true }).hp).toBe(2)
    expect(colossusSegmentHp(head, 2, { attack: false, melee: false }).hp).toBe(2)
    expect(colossusSegmentHp(armored, 2, { attack: true, melee: true }).hp).toBe(1)
    expect(colossusSegmentHp(armored, 2, { attack: false, melee: false }).hp).toBe(2)
    expect(colossusSegmentHp(weak, 2, { attack: true, melee: true }).hp).toBe(3)
    expect(colossusSegmentHp(weak, 2, { attack: true, melee: false }).hp).toBe(2)
    expect(segmentClimbBonus(segment('x', [feature('Arrampicata (+3)')]))).toBe(3)
    expect(segmentClimbBonus(segment('x', [feature('Arrampicata (-3)')]))).toBe(-3)
  })
  it('Collasso: innescato quando ogni gamba indicata ha al massimo 1 PF residuo', () => {
    const legs = [segment('l1', [], 3, 2), segment('l2', [], 3, 1), segment('t')]
    const c = combat(legs, {}, ['l1', 'l2'])
    expect(collapseReady(c, c.colossi![0])).toBe(false)
    legs[1].hpMarked = 2
    expect(collapseReady(combat(legs, {}, ['l1', 'l2']), combat(legs, {}, ['l1', 'l2']).colossi![0])).toBe(true)
    expect(collapseReady(combat(legs), combat(legs).colossi![0])).toBe(false)
  })
})

describe('azioni e reazioni del colosso', () => {
  it('Scrollarsi di Dosso: più occupanti, chi fallisce cade con 1 PF, chi riesce segna 1 Stress', () => {
    const c = combat([segment('t', [feature('Scrollarsi di Dosso', 'Action')]), segment('a')], { p: 't', q: 'a' })
    const done = resolveShrugOff(pcs(), c, 2, { groupId: 'g', segmentId: 't', failedIds: ['p'], confirmed: true, eventId: 'e1' })
    expect(done.problem).toBeUndefined(); expect(done.fearDelta).toBe(-1)
    expect(done.pcs?.map((p) => [p.hpMarked, p.stressMarked])).toEqual([[1, 0], [0, 1]])
    expect(done.combat?.colossi?.[0].positions).toEqual({ q: 'a' })
    expect(resolveShrugOff(pcs(), c, 0, { groupId: 'g', segmentId: 't', failedIds: [], confirmed: true, eventId: 'e2' }).problem).toContain('Paura')
  })
  it('Schianto: i colpiti restano Trattenuti dal braccio fino a un danno Maggiore; la nuova attivazione li trova ancora presi', () => {
    const arm = segment('arm', [feature('Schianto', 'Action')]), c = combat([arm, segment('t')], { p: 't' })
    const hit = prepareAdversaryAttack(c, pcs(), 3, 'arm', attack({ featureName: 'Schianto', tableRolls: [20] }))
    expect(hit.targets?.[0].hit).toBe(true)
    expect(slamHeldBy(hit.pcs!, 'arm').map((p) => p.id)).toEqual(['p'])
    expect(hit.pcs![0].effects?.[0].conditions).toEqual(['restrained'])
    expect(slamHeldBy(releaseSlam(hit.pcs!, 'arm'), 'arm')).toEqual([])
  })
  it('Forza Colossale: attacco fallito dà 1 Paura; Schiacciare gli Insetti aggiunge 1d20 al danno', () => {
    const c = combat([segment('a', [feature('Forza Colossale', 'Reaction'), feature('Schiacciare gli Insetti', 'Reaction')]), segment('b')])
    const miss = prepareAdversaryAttack(c, pcs(), 3, 'a', attack({ tableRolls: [1] }))
    expect(miss.targets?.[0].hit).toBe(false); expect(miss.fear).toBe(4)
    const swat = prepareAdversaryAttack(c, pcs(), 3, 'a', attack({ tableRolls: [20], swatBugs: true }))
    expect(swat.damage).toBe('d6+1d20'); expect(swat.fear).toBe(3)
  })
  it('Furia: 2 Paure; lo Scosso non ottiene Speranza dal successo con Speranza e perde la condizione', () => {
    const c = combat([segment('k', [feature('Furia di Kudamat', 'Action')]), segment('b')])
    const done = resolveColossusFury(pcs(), c, 3, { segmentId: 'k', failedIds: ['p'], confirmed: true, eventId: 'f1' })
    expect(done.fearDelta).toBe(-2); expect(shaken(done.pcs![0])).toBe(true); expect(shaken(done.pcs![1])).toBe(false)
    const roll = { hope: 9, fear: 3, total: 14, modifier: 2, extra: 0, advantageDice: [], advantageApplied: 0, withHope: true, crit: false, success: true, difficulty: 10 } as DualityResult
    const settled = settleActionOutcome(done.pcs!, ['p'], [], roll, () => 0).pcs![0]
    expect(settled.hope).toBe(3); expect(shaken(settled)).toBe(false)
    expect(resolveColossusFury(pcs(), c, 1, { segmentId: 'k', failedIds: [], confirmed: true, eventId: 'f2' }).problem).toContain('2 Paure')
  })
})
