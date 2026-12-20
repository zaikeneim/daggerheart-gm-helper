import { describe, expect, it, vi } from 'vitest'
import type { Campaign, Combat, LastRoll, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { adversaryConditions } from './adversaryEffects.ts'
import { applyLasso, dynamiteResourceId, frontierOf, frontierStateProblem, maintainLasso, payAndRollDynamite, registerDynamite, releaseLasso, resolveDynamiteTarget, type DynamiteRequest, type LassoRequest } from './frontierTools.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const hero = (id = 'a', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, classId: 'warrior', subclass: '', coreRules: 'manual', level: 1, hope: 3, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, secondaryWeapon: { id: 'lasso', name: 'Corda inventata', category: 'secondary', tier: 1, trait: 'Agility', range: 'Very Close', damage: 'd4', damageType: 'phy', burden: 1, feature: '', source: 'custom' }, armor: { id: 'armor', name: 'Armatura inventata', tier: 1, source: 'custom', baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: ['x', 'y'].map((id) => ({ id, label: `Avversario ${id}`, template: { ...blankAdversary(), hp: 6, stress: 3, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], effects: [], tokens: 0, defeated: false, acted: false, notes: '' })) })
const lastRoll = (ts = 10): LastRoll => ({ who: hero().name, total: 15, hope: 9, fear: 3, kind: 'hope', label: 'Successo', reaction: false, ts })
const lasso = (patch: Partial<LassoRequest> = {}): LassoRequest => ({ weaponId: 'lasso', targetId: 'x', lastRoll: lastRoll(), hitConfirmed: true, near: true, noDamage: true, confirmed: true, ...patch })
const pcTarget = (id = 'b', hope = 1, fear = 8) => ({ kind: 'pc' as const, id, reaction: { trait: 'agility' as const, modifier: 0, advantage: 0, disadvantage: 0, table: { hope, fear } } })
const stocked = (pcs = [hero(), hero('b')]) => registerDynamite(pcs, campaign(), 'a', 2, 'stock').pcs!
const request = (patch: Partial<DynamiteRequest> = {}): DynamiteRequest => ({ id: 'explosion', resourceId: dynamiteResourceId('stock'), confirmed: true, targets: [pcTarget()], damageDie: 10, ...patch })
const incoming = (amount = 15, pcId = 'b') => ({ id: `explosion:pc:${pcId}`, pcId, amount, damageType: 'phy' as const, resistance: 'none' as const, useArmor: false, direct: false, attackHit: false })

it('Dinamite non scatena Furia da un flag storico con un’altra trasformazione', () => {
  const pcs = stocked([hero(), hero('b', { stressMarked: 5, hf: { transformation: 'ghost', wolfForm: true } })]), rng = vi.fn(() => 0)
  const paid = payAndRollDynamite(pcs, campaign(), fight(), 'a', request({ targets: [pcTarget('b', 12, 11)] }), rng)
  const result = resolveDynamiteTarget(paid.pcs!, campaign(), fight(), 'a', 'pc:b', { confirmed: true }, rng)
  expect(result.pcs?.[1].stressMarked).toBe(6); expect(result.pcs?.[1].hf).toEqual(pcs[1].hf); expect(rng).not.toHaveBeenCalled()
})

describe('Lazo · Legato', () => {
  it('sostituisce il danno con una fonte distinta di Trattenuto e Vulnerabile senza premi o spese', () => {
    const pcs = [hero()], combat = fight(), request = lasso(), before = structuredClone([pcs, combat]), rng = vi.spyOn(Math, 'random')
    try {
      const out = applyLasso(pcs, campaign(), combat, 'a', request)
      expect(out.problem).toBeUndefined()
      expect(out.combat?.adversaries[0].hpMarked).toBe(0)
      expect(adversaryConditions(out.combat!.adversaries[0])).toEqual(['restrained', 'vulnerable'])
      expect(out.pcs?.[0].hope).toBe(3)
      expect(frontierOf(out.pcs![0]).usedLassoRolls).toEqual([10])
      expect([pcs, combat]).toEqual(before); expect(rng).not.toHaveBeenCalled()
    } finally { rng.mockRestore() }
  })

  it('una corda sostituisce soltanto il proprio legame e conserva fonti manuali o di altri', () => {
    const combat = fight()
    combat.adversaries[0].conditions = ['restrained']
    combat.adversaries[0].effects = [{ id: 'other', name: 'Altra fonte', source: 'Altro', conditions: ['vulnerable'] }]
    const first = applyLasso([hero()], campaign(), combat, 'a', lasso())
    const second = applyLasso(first.pcs!, campaign(), first.combat!, 'a', lasso({ targetId: 'y', lastRoll: lastRoll(11) }))
    expect(second.combat!.adversaries[0].conditions).toEqual(['restrained'])
    expect(second.combat!.adversaries[0].effects?.map((e) => e.id)).toEqual(['other'])
    expect(frontierOf(second.pcs![0]).lassos).toHaveLength(1)
    const released = releaseLasso(second.pcs!, campaign(), second.combat!, 'a', 'lasso', true)
    expect(released.combat!.adversaries[1].effects).toEqual([])
    expect(released.combat!.adversaries[0].effects?.[0].id).toBe('other')
  })

  it('blocca una doppia applicazione e richiede successo, distanza, arma e rinuncia al danno', () => {
    const first = applyLasso([hero()], campaign(), fight(), 'a', lasso())
    expect(applyLasso(first.pcs!, campaign(), first.combat!, 'a', lasso()).problem).toContain('già usato')
    for (const patch of [{ hitConfirmed: false }, { near: false }, { noDamage: false }, { confirmed: false }, { weaponId: 'other' }, { lastRoll: { ...lastRoll(), reaction: true } }]) expect(applyLasso([hero()], campaign(), fight(), 'a', lasso(patch)).problem).toBeDefined()
  })

  it('la reazione di Forza non genera Speranza/Paura e una ricevuta impedisce ripetere lo stesso tentativo', () => {
    const first = applyLasso([hero()], campaign(), fight(), 'a', lasso()), rng = vi.fn(() => 0)
    const keep = { escapeId: 'escape', difficulty: 8, modifier: 0, advantage: 0, disadvantage: 0, near: true, escapeConfirmed: true, table: { hope: 9, fear: 1 } }
    const out = maintainLasso(first.pcs!, campaign(), first.combat!, 'a', 'lasso', keep, rng)
    expect(frontierOf(out.pcs![0]).lassos).toHaveLength(1)
    expect(out.pcs![0].hope).toBe(3)
    expect(out).not.toHaveProperty('fearDelta')
    expect(maintainLasso(out.pcs!, campaign(), out.combat!, 'a', 'lasso', keep, rng).problem).toBeDefined()
    const failed = maintainLasso(out.pcs!, campaign(), out.combat!, 'a', 'lasso', { ...keep, escapeId: 'next', difficulty: 12, table: { hope: 1, fear: 8 } }, rng)
    expect(frontierOf(failed.pcs![0]).lassos).toEqual([])
    expect(failed.combat!.adversaries[0].effects).toEqual([])
    expect(failed.pcs![0].hope).toBe(3)
    expect(rng).not.toHaveBeenCalled()
  })

  it('parametri di mantenimento invalidi falliscono prima di qualsiasi dado', () => {
    const first = applyLasso([hero()], campaign(), fight(), 'a', lasso()), rng = vi.fn(() => 0)
    const req = { escapeId: 'escape', difficulty: 12, modifier: 0, advantage: 1, disadvantage: 0, near: true, escapeConfirmed: true, table: { hope: 9, fear: 1 } }
    expect(maintainLasso(first.pcs!, campaign(), first.combat!, 'a', 'lasso', req, rng).problem).toContain('d6')
    expect(rng).not.toHaveBeenCalled()
  })
})

describe('Dinamite · pagamento e risultati', () => {
  it('consuma una sola unità e conserva reazioni/danno unico; chiudere, clonare e riprendere non ritira', () => {
    const pcs = stocked(), rng = vi.fn(() => 0)
    const paid = payAndRollDynamite(pcs, campaign(), fight(), 'a', request({ targets: [pcTarget(), { kind: 'enemy', id: 'x', reactionTotal: 14 }, { kind: 'structure', id: 'wall', label: 'Muro' }] }), rng)
    expect(paid.pcs![0].resources?.[0].current).toBe(1)
    const pending = frontierOf(paid.pcs![0]).pendingDynamite!
    expect(pending.damage).toBe(15)
    expect(pending.targets.map((t) => [t.key, t.success, t.amount])).toEqual([['pc:b', false, 15], ['enemy:x', true, 0], ['structure:wall', false, 30]])
    expect(frontierStateProblem(frontierOf(paid.pcs![0]))).toBeNull()
    expect(payAndRollDynamite(structuredClone(paid.pcs!), campaign(), fight(), 'a', request(), rng).problem).toContain('già pagati')
    expect(paid.pcs![1].hope).toBe(3); expect(paid).not.toHaveProperty('fearDelta')
    expect(rng).not.toHaveBeenCalled()
  })

  it('una scorta esaurita, bersaglio invalido o dado fisico mancante non consuma e non tira', () => {
    const pcs = stocked(), before = structuredClone(pcs), rng = vi.fn(() => 0)
    const cases = [request({ resourceId: 'missing' }), request({ targets: new Array(1) }), request({ damageDie: 21 }), request({ targets: [{ ...pcTarget(), reaction: { ...pcTarget().reaction, advantage: 1 } }] }), request({ targets: [{ kind: 'enemy', id: 'missing', reactionTotal: 10 }] })]
    for (const req of cases) expect(payAndRollDynamite(pcs, campaign(), fight(), 'a', req, rng).problem).toBeDefined()
    const empty = pcs.map((p) => p.id === 'a' ? { ...p, resources: p.resources!.map((r) => ({ ...r, current: 0 })) } : p)
    expect(payAndRollDynamite(empty, campaign(), fight(), 'a', request(), rng).problem).toContain('esaurita')
    expect(pcs).toEqual(before); expect(rng).not.toHaveBeenCalled()
  })

  it('tira un solo danno comune per i fallimenti; tutti i successi non richiedono un dado di danno', () => {
    const rng = vi.fn(() => 0.5), pcs = stocked()
    const paid = payAndRollDynamite(pcs, campaign(), fight(), 'a', request({ targets: [{ kind: 'enemy', id: 'x', reactionTotal: 1 }, { kind: 'enemy', id: 'y', reactionTotal: 2 }], damageDie: undefined }), rng)
    expect(frontierOf(paid.pcs![0]).pendingDynamite?.targets.map((t) => t.amount)).toEqual([16, 16])
    expect(rng).toHaveBeenCalledTimes(1)
    rng.mockClear()
    const successes = payAndRollDynamite(pcs, campaign(), fight(), 'a', request({ targets: [{ kind: 'enemy', id: 'x', reactionTotal: 14 }], damageDie: undefined }), rng)
    expect(frontierOf(successes.pcs![0]).pendingDynamite?.damage).toBe(0)
    expect(rng).not.toHaveBeenCalled()
  })

  it('la registrazione non reinizializza scorte esistenti o recupera gettoni ai riposi', () => {
    const pcs = stocked()
    expect(pcs[0].resources?.[0]).toMatchObject({ source: 'Dinamite · Ferri del Mestiere', refresh: 'manual', max: 2 })
    expect(registerDynamite(pcs, campaign(), 'a', 2, 'stock').problem).toBeDefined()
    expect(registerDynamite(pcs, emptyCampaign(), 'a', 2, 'new').problem).toBeDefined()
  })
})

describe('Dinamite · conseguenze indipendenti', () => {
  it('usa soglie e armatura ordinarie del PG, senza applicare PF al momento del tiro', () => {
    const pcs = stocked(), combat = fight(), paid = payAndRollDynamite(pcs, campaign(), combat, 'a', request())
    expect(paid.pcs![1].hpMarked).toBe(0)
    const out = resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'pc:b', { confirmed: true, incoming: { ...incoming(), useArmor: true } })
    expect(out.problem).toBeUndefined()
    expect(out.pcs![1]).toMatchObject({ hpMarked: 2, armorMarked: 1, hope: 3 })
    expect(frontierOf(out.pcs![0]).pendingDynamite).toBeUndefined()
    expect(frontierOf(out.pcs![0]).completedDynamite).toContain('explosion')
    expect(resolveDynamiteTarget(out.pcs!, campaign(), out.combat!, 'a', 'pc:b', { confirmed: true, incoming: incoming() }).problem).toBeDefined()
  })

  it('Protettore Fedele usa soglie, costo Stress e armatura del destinatario effettivo', () => {
    const pcs = stocked([hero(), hero('b', { hpMarked: 4 }), hero('g', { classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery' })]), combat = fight(), paid = payAndRollDynamite(pcs, campaign(), combat, 'a', request())
    const out = resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'pc:b', { confirmed: true, incoming: { ...incoming(), useArmor: true, protection: { redirectId: 'g', confirmed: true } } })
    expect(out.problem).toBeUndefined()
    expect(out.pcs![1].hpMarked).toBe(4)
    expect(out.pcs![2]).toMatchObject({ hpMarked: 2, stressMarked: 1, armorMarked: 1 })
  })

  it('il successo marca Stress forzato e il trabocco ignora armatura, senza premi di Dualità', () => {
    const pcs = stocked([hero(), hero('b', { stressMarked: 6 })]), combat = fight(), paid = payAndRollDynamite(pcs, campaign(), combat, 'a', request({ targets: [pcTarget('b', 12, 2)] }))
    const out = resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'pc:b', { confirmed: true })
    expect(out.pcs![1]).toMatchObject({ hpMarked: 1, stressMarked: 6, armorMarked: 0, hope: 3 })
    expect(out).not.toHaveProperty('fearDelta')
  })

  it('l’ultimo Stress del lupo scatena Furia una volta e chiude la forma', () => {
    const pcs = stocked([hero(), hero('b', { stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: true } })]), combat = fight(), paid = payAndRollDynamite(pcs, campaign(), combat, 'a', request({ targets: [pcTarget('b', 12, 2)] })), rng = vi.fn(() => 0)
    const out = resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'pc:b', { confirmed: true }, rng)
    expect(out.pcs![1]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
    expect(out.note).toContain('Furia Ululante: 1 danni fisici')
    expect(rng).toHaveBeenCalledTimes(1)
  })

  it('resistenza dei nemici precede le soglie; le strutture ricevono il doppio solo nel report esplicito', () => {
    const pcs = stocked(), combat = fight(), paid = payAndRollDynamite(pcs, campaign(), combat, 'a', request({ targets: [{ kind: 'enemy', id: 'x', reactionTotal: 1 }, { kind: 'object', id: 'door', label: 'Porta' }] }))
    const enemy = resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'enemy:x', { confirmed: true, resistance: 'resistant' })
    expect(enemy.combat!.adversaries[0].hpMarked).toBe(2)
    expect(frontierOf(enemy.pcs![0]).pendingDynamite?.targets[1].amount).toBe(30)
    const object = resolveDynamiteTarget(enemy.pcs!, campaign(), enemy.combat!, 'a', 'object:door', { confirmed: true })
    expect(object.note).toContain('30 danni fisici')
    expect(object.combat!.adversaries[0].hpMarked).toBe(2)
  })

  it('protezioni invalide e danno alterato non consumano un’altra scorta o producono dadi', () => {
    const pcs = stocked(), combat = fight(), paid = payAndRollDynamite(pcs, campaign(), combat, 'a', request()), rng = vi.fn(() => 0)
    expect(resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'pc:b', { confirmed: true, incoming: incoming(999) }, rng).problem).toBeDefined()
    expect(resolveDynamiteTarget(paid.pcs!, campaign(), combat, 'a', 'pc:b', { confirmed: true, incoming: { ...incoming(), protection: { redirectId: 'missing', confirmed: true } } }, rng).problem).toBeDefined()
    expect(paid.pcs![0].resources![0].current).toBe(1)
    expect(rng).not.toHaveBeenCalled()
  })

  it('dati persistiti corrotti restano bloccati senza ricreare il consumo', () => {
    const pcs = stocked(), paid = payAndRollDynamite(pcs, campaign(), fight(), 'a', request()), malformed = structuredClone(paid.pcs!)
    malformed[0].classState!.frontier!.pendingDynamite!.targets[0].amount = 99
    expect(frontierStateProblem(frontierOf(malformed[0]))).toContain('non validi')
    expect(resolveDynamiteTarget(malformed, campaign(), fight(), 'a', 'pc:b', { confirmed: true, manual: true }).problem).toBeDefined()
  })
})
