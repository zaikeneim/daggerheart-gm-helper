import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC, Weapon } from '../types.ts'
import { cooperativeAttackers, prepareCooperation, settleCooperation, type CooperationRequest, type CooperativeActor } from './cooperation.ts'
import { COOPERATIVE_MOMENTS, cooperativeAttackMoments, cooperativeMomentContext, resolveCooperativeAttackMoment } from './cooperativeAssassin.ts'
import type { DamageRoll } from './dice.ts'

/** Assassino e compagno inventati; dadi della Dualità al tavolo per esiti certi. */
const blade: Weapon = { id: 'blade', name: 'Lama inventata', category: 'primary', tier: 1, trait: 'Finesse', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '', source: 'custom' }
const assassin = (id = 'a', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Assassino ${id}`, classId: 'assassin', subclass: 'Gilda dei Carnefici', subclassStage: 'mastery', level: 8, coreRules: 'manual', hope: 5, stressMax: 6, stressMarked: 0, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: blade, effects: [], domainCards: [], ...patch })
const partner = (id = 'b'): PC => ({ ...newPc(), id, name: `Compagno ${id}`, classId: 'warrior', subclass: '', level: 8, coreRules: 'manual', hope: 5, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, domainCards: [] })
const actor = (id: string, patch: Partial<CooperativeActor> = {}): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 3 }, ...patch })
const request = (mode: CooperationRequest['mode'], actors: CooperativeActor[], difficulty = 10): CooperationRequest => ({ mode, confirmed: true, difficulty, actors, id: 'coop-1' })
const damage: DamageRoll = { expr: '2d8', rolls: [3, 4], bonusFromCrit: 0, modifier: 0, total: 7 }
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: [{ id: 'e', label: 'Bersaglio inventato', template: { ...blankAdversary(), hp: 8, stress: 4, difficulty: 10, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] })

describe('Assassino nei tiri cooperativi: chi attacca davvero', () => {
  it('l’attacco dichiarato è dell’iniziatore o dei due del Combinato, mai del dado Aiuto', () => {
    const tag = prepareCooperation([assassin(), partner()], request('tag', [actor('a', { attack: true, weaponId: 'blade' }), actor('b')]), () => 0).draft!
    expect(cooperativeAttackers(tag)).toEqual([{ id: 'a', index: 0 }])
    expect(prepareCooperation([partner('b'), assassin()], request('help', [actor('b'), actor('a', { attack: true, table: undefined })]), () => 0).problem).toContain('attacco')
    expect(prepareCooperation([assassin(), partner()], request('tag', [actor('a', { weaponId: 'blade' }), actor('b')]), () => 0).problem).toContain('Arma dell’attacco')
    expect(prepareCooperation([assassin(), partner()], request('tag', [actor('a', { attack: true, weaponId: 'altro' }), actor('b')]), () => 0).problem).toContain('Arma dell’attacco')
  })

  it('Primo Colpo: la conferma registra il primo attacco della scena, riuscito o da confermare', () => {
    const pcs = [assassin(), partner()]
    const hit = prepareCooperation(pcs, request('tag', [actor('a', { attack: true }), actor('b')]), () => 0).draft!
    const settled = settleCooperation(hit, pcs, 0)
    expect(settled.pcs![0].effects?.map((e) => e.id)).toContain('hf:first-strike:ready:coop-1:a')
    const missed = prepareCooperation(pcs, request('tag', [actor('a', { attack: true }), actor('b')], 30), () => 0).draft!
    expect(settleCooperation(missed, pcs, 0).pcs![0].effects?.map((e) => e.id)).toContain('hf:first-strike:pending:coop-1:a')
    // senza dichiarazione d'attacco nessuna memoria di scena
    const plain = prepareCooperation(pcs, request('tag', [actor('a'), actor('b')]), () => 0).draft!
    expect(settleCooperation(plain, pcs, 0).pcs![0].effects ?? []).toEqual([])
  })
})

describe('capacità dell’Assassino sul proprio contributo', () => {
  function ready() {
    const pcs = [assassin(), partner()]
    const draft = prepareCooperation(pcs, request('tag', [actor('a', { attack: true, weaponId: 'blade' }), actor('b')]), () => 0).draft!
    const settled = settleCooperation(draft, pcs, 0)
    return { draft, pcs: settled.pcs!, roll: settled.roll! }
  }

  it('Primo Colpo raddoppia solo il contributo dell’autore, una volta per scena e con conferma', () => {
    const { draft, pcs, roll } = ready()
    const context = cooperativeMomentContext(draft, pcs[0], roll, damage, 'phy')!
    expect(context).toMatchObject({ id: 'coop-1:a', weaponId: 'blade', meleeWeapon: true })
    expect(cooperativeAttackMoments(pcs[0], context, pcs).map((c) => c.id)).toEqual(['assassin-first-strike', 'assassin-death-strike'])
    expect(resolveCooperativeAttackMoment(pcs, null, context, { kind: 'assassin-first-strike', confirmed: true, hitConfirmed: true }).problem).toContain('primo colpo')
    const doubled = resolveCooperativeAttackMoment(pcs, null, context, { kind: 'assassin-first-strike', confirmed: true, hitConfirmed: true, firstHitConfirmed: true })
    expect(doubled.context?.damage.total).toBe(14)
    expect(doubled.pcs![0].effects?.map((e) => e.id)).toContain('hf:first-strike:used:coop-1:a')
    expect(cooperativeAttackMoments(doubled.pcs![0], doubled.context!, doubled.pcs!).map((c) => c.id)).not.toContain('assassin-first-strike')
    // il compagno non è un attaccante con privilegi d'Assassino
    expect(cooperativeMomentContext(draft, pcs[1], roll, damage, 'phy')).toBeUndefined()
  })

  it('Colpo Mortale: 1 Stress e 1 PF aggiuntivo al bersaglio dopo un danno Grave confermato, una sola volta', () => {
    const { draft, pcs, roll } = ready(), combat = fight()
    const context = cooperativeMomentContext(draft, pcs[0], roll, damage, 'phy', combat.id)!
    const strike = { kind: 'assassin-death-strike' as const, confirmed: true, hitConfirmed: true, primaryId: 'e' }
    expect(resolveCooperativeAttackMoment(pcs, combat, context, strike).problem).toContain('Grave')
    const done = resolveCooperativeAttackMoment(pcs, combat, context, { ...strike, severeConfirmed: true })
    expect(done.problem).toBeUndefined()
    expect(done.combat!.adversaries[0].hpMarked).toBe(1)
    expect(done.pcs![0].stressMarked).toBe(1)
    expect(resolveCooperativeAttackMoment(done.pcs!, done.combat!, done.context!, { ...strike, severeConfirmed: true }).problem).toBeTruthy()
  })

  it('le altre capacità sul danno restano al tavolo nel tiro cooperativo', () => {
    const { draft, pcs, roll } = ready()
    const context = cooperativeMomentContext(draft, pcs[0], roll, damage, 'phy')!
    expect(COOPERATIVE_MOMENTS).not.toContain('chaos')
    expect(resolveCooperativeAttackMoment(pcs, null, context, { kind: 'chaos', confirmed: true, hitConfirmed: true }).problem).toContain('soltanto')
  })
})

describe('Colpo Preciso nel tiro cooperativo', () => {
  it('l’attacco fallito dell’Assassino che tiene l’esito diventa un successo per 1 Speranza, una volta per riposo lungo', () => {
    const pcs = [assassin(), partner()]
    const draft = prepareCooperation(pcs, request('tag', [actor('a', { attack: true }), actor('b')], 30), () => 0).draft!
    const plain = settleCooperation(draft, pcs, 0)
    const precise = settleCooperation(draft, pcs, 0, () => 0, { trueStrikeId: 'a' })
    expect(precise.problem).toBeUndefined()
    expect(precise.roll).toMatchObject({ success: true })
    expect(precise.rolls?.[0].success).toBe(true)
    expect(precise.pcs![0].hope).toBe(plain.pcs![0].hope - 1)
    expect(precise.pcs![0].effects?.map((e) => e.id)).toEqual(expect.arrayContaining(['hf:true-strike:spent', 'hf:first-strike:ready:coop-1:a']))
    // non sull'esito del compagno, non senza attacco dichiarato, non due volte
    expect(settleCooperation(draft, pcs, 1, () => 0, { trueStrikeId: 'a' }).problem).toContain('Colpo Preciso')
    const noAttack = prepareCooperation(pcs, request('tag', [actor('a'), actor('b')], 30), () => 0).draft!
    expect(settleCooperation(noAttack, pcs, 0, () => 0, { trueStrikeId: 'a' }).problem).toContain('Colpo Preciso')
    // seconda volta prima del riposo lungo: anche in un Aiuto il Colpo Preciso è già speso
    const spent = [{ ...precise.pcs![0], hope: 5 }, pcs[1]]
    const again = prepareCooperation(spent, { ...request('help', [actor('a', { attack: true, table: { hope: 8, fear: 3, advantageDie: 1 } }), actor('b', { helpValue: 1, table: undefined })], 30), id: 'coop-2' }, () => 0).draft!
    expect(settleCooperation(again, spent, 0, () => 0, { trueStrikeId: 'a' }).problem).toContain('Colpo Preciso')
  })

  it('nell’Aiuto vale per il beneficiario che attacca', () => {
    const pcs = [assassin(), partner()]
    const draft = prepareCooperation(pcs, request('help', [actor('a', { attack: true, table: { hope: 8, fear: 3, advantageDie: 1 } }), actor('b', { helpValue: 1, table: undefined })], 30), () => 0).draft!
    expect(settleCooperation(draft, pcs, 0, () => 0, { trueStrikeId: 'a' }).roll?.success).toBe(true)
  })
})
