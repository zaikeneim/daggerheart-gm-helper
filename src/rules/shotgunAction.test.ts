import { describe, expect, it, vi } from 'vitest'
import type { Campaign, Combat, PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { DREAD_ADVANCED_CARDS } from './dreadCatalog.ts'
import { activateDreadState, dreadStateTokens, type DreadStateKey } from './dreadStates.ts'
import { payAndRollShotgun, planShotgunAction, resolveShotgunTarget, shotgunStateOf, shotgunStateProblem, type ShotgunActionRequest } from './shotgunAction.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const hero = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, classId: 'warrior', subclass: '', coreRules: 'manual', level: 1, proficiency: 1, hope: 3, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, traits: { agility: 0, strength: 2, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: { id: 'shotgun', name: 'Arma inventata', category: 'primary', tier: 1, trait: 'Strength', range: 'Very Close', damage: 'd6+2', damageType: 'phy', burden: 2, feature: '', source: 'custom' }, armor: { id: 'armor', name: 'Armatura', tier: 1, source: 'custom', baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [10, 17].map((difficulty, i) => ({ id: `e${i}`, label: `Nemico ${i}`, template: { ...blankAdversary(), hp: 6, stress: 6, difficulty, major: 5, severe: 10 }, hpMarked: 0, stressMarked: 0, conditions: [], effects: [], tokens: 0, defeated: false, acted: false, notes: '' })) })
const request = (patch: Partial<ShotgunActionRequest> = {}): ShotgunActionRequest => ({ id: 'attack', ts: 10, weaponId: 'shotgun', targets: [{ kind: 'enemy', id: 'e0' }, { kind: 'enemy', id: 'e1' }], geometryConfirmed: true, modifier: 0, advantage: 0, disadvantage: 0, experiences: [], lineOfSight: false, masteryBonus: false, table: { hope: 9, fear: 3 }, damageDice: [4], ...patch })
const card = (key: DreadStateKey): PcDomainCard => { const m = DREAD_ADVANCED_CARDS[key]; return { id: key, card: { id: key, name: m.name, domain: 'Terrore', level: m.level, type: m.type, recallCost: m.recall, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0, mechanic: key } }

describe('Cartucce · attivazione unica', () => {
  it('conserva un tiro e un danno comuni con DC individuali, premio una sola volta e nessuna mutazione iniziale', () => {
    const pcs = [hero(), hero('outside')], combat = fight(), original = structuredClone([pcs, combat]), rng = vi.fn(() => 0)
    const out = payAndRollShotgun(pcs, campaign(), combat, 'p', request(), 0, rng)
    expect(out.problem).toBeUndefined(); expect(out.pcs![0].hope).toBe(4); expect(out.pcs![1]).toBe(pcs[1])
    const pending = shotgunStateOf(out.pcs![0]).pending!
    expect(pending.roll.total).toBe(14); expect(pending.damage?.total).toBe(6)
    expect(pending.targets.map((t) => [t.hit, t.amount, t.resolved])).toEqual([[true, 6, false], [false, 0, true]])
    expect(out.fearDelta).toBe(0); expect(out.lastRoll).toMatchObject({ ts: 10, reaction: false })
    expect(shotgunStateProblem(shotgunStateOf(out.pcs![0]))).toBeNull()
    expect([pcs, combat]).toEqual(original); expect(rng).not.toHaveBeenCalled()
    expect(payAndRollShotgun(structuredClone(out.pcs!), campaign(), combat, 'p', request(), 0, rng).problem).toContain('già pagato')
  })

  it('con Paura genera una sola Paura anche colpendo più creature, senza un premio per bersaglio', () => {
    const out = payAndRollShotgun([hero()], campaign(), fight(), 'p', request({ table: { hope: 3, fear: 12 }, modifier: 5 }), 0)
    expect(out.fearDelta).toBe(1); expect(out.pcs![0].hope).toBe(3)
    expect(shotgunStateOf(out.pcs![0]).pending?.targets.every((t) => t.hit)).toBe(true)
  })

  it('un critico colpisce tutti e include il massimo dei dadi una sola volta', () => {
    const out = payAndRollShotgun([hero('p', { stressMarked: 2 })], campaign(), fight(), 'p', request({ table: { hope: 1, fear: 1 }, damageDice: [3] }))
    expect(shotgunStateOf(out.pcs![0]).pending!.damage).toMatchObject({ bonusFromCrit: 6, total: 11 })
    expect(out.pcs![0]).toMatchObject({ hope: 4, stressMarked: 1 })
  })

  it('tutti mancati chiude subito il pending ma conserva il costo e il premio ordinario', () => {
    const rng = vi.fn(() => 0), pc = hero('p', { experiences: [{ name: 'Inventata', bonus: 1 }] })
    const out = payAndRollShotgun([pc], campaign(), fight(), 'p', request({ experiences: [0], table: { hope: 2, fear: 1 }, damageDice: undefined }), 0, rng)
    expect(shotgunStateOf(out.pcs![0])).toEqual({ completed: ['attack'] })
    expect(out.pcs![0].hope).toBe(3); expect(rng).not.toHaveBeenCalled()
  })

  it('costi cumulativi, facce fisiche e vantaggi misti falliscono prima di qualsiasi RNG', () => {
    const pc = hero('p', { hope: 2, experiences: [{ name: 'Inventata', bonus: 2 }] }), combat = fight(), rng = vi.fn(() => 0)
    expect(payAndRollShotgun([pc], campaign(), combat, 'p', request({ experiences: [0], lineOfSight: true, table: { hope: 9, fear: 3, advantageDie: 4 } }), 0, rng).problem).toContain('Speranza')
    expect(payAndRollShotgun([hero()], campaign(), combat, 'p', request({ lineOfSight: true }), 0, rng).problem).toContain('d6')
    combat.adversaries[0].conditions = ['vulnerable']
    expect(payAndRollShotgun([hero()], campaign(), combat, 'p', request(), 0, rng).problem).toContain('differenti')
    expect(rng).not.toHaveBeenCalled()
  })

  it('dadi danno insufficienti, fuori facce e array sparsi sono respinti prima del tiro', () => {
    const rng = vi.fn(() => 0)
    for (const dice of [[], [7], new Array<number>(1)]) expect(payAndRollShotgun([hero()], campaign(), fight(), 'p', request({ damageDice: dice }), 0, rng).problem).toContain('dadi')
    expect(rng).not.toHaveBeenCalled()
  })
})

describe('Cartucce · conseguenze per bersaglio', () => {
  it('applica resistenze e soglie nemiche una sola volta, senza nuovi costi o premi', () => {
    const combat = fight(), paid = payAndRollShotgun([hero()], campaign(), combat, 'p', request())
    const result = resolveShotgunTarget(paid.pcs!, campaign(), combat, 'p', 'enemy:e0', { confirmed: true, resistance: 'resistant' })
    expect(result.combat!.adversaries[0].hpMarked).toBe(1)
    expect(result.pcs![0].hope).toBe(4); expect(result.fearDelta).toBeUndefined()
    expect(shotgunStateOf(result.pcs![0]).pending).toBeUndefined()
    expect(resolveShotgunTarget(result.pcs!, campaign(), result.combat!, 'p', 'enemy:e0', { confirmed: true }).problem).toBeDefined()
  })

  it('include alleati e rispetta la loro armatura nel flusso comune del danno', () => {
    const pcs = [hero(), hero('ally')], combat = fight(), req = request({ targets: [{ kind: 'pc', id: 'ally' }], table: { hope: 12, fear: 11 }, damageDice: [6] })
    const paid = payAndRollShotgun(pcs, campaign(), combat, 'p', req)
    const amount = shotgunStateOf(paid.pcs![0]).pending!.targets[0].amount
    const out = resolveShotgunTarget(paid.pcs!, campaign(), combat, 'p', 'pc:ally', { confirmed: true, incoming: { id: 'attack:pc:ally', pcId: 'ally', amount, damageType: 'phy', resistance: 'none', useArmor: true, direct: false, attackHit: true } })
    expect(out.problem).toBeUndefined(); expect(out.pcs![1]).toMatchObject({ hpMarked: 1, armorMarked: 1, hope: 3 })
  })

  it('bersaglio cambiato consente una risoluzione manuale esplicita senza tirare di nuovo', () => {
    const combat = fight(), paid = payAndRollShotgun([hero()], campaign(), combat, 'p', request()), missing = { ...combat, adversaries: combat.adversaries.filter((a) => a.id !== 'e0') }, rng = vi.fn(() => 0)
    expect(resolveShotgunTarget(paid.pcs!, campaign(), missing, 'p', 'enemy:e0', { confirmed: true }, rng).problem).toBeDefined()
    expect(resolveShotgunTarget(paid.pcs!, campaign(), missing, 'p', 'enemy:e0', { confirmed: true, manual: true }, rng).pcs![0].hope).toBe(4)
    expect(rng).not.toHaveBeenCalled()
  })
})

describe('Cartucce · Terrore e trasformazioni', () => {
  it('un flag storico di Lupo non aggiunge d10, Stress o Furia a un’altra trasformazione', () => {
    const pc = hero('p', { hf: { transformation: 'ghost', wolfForm: true }, stressMarked: 5 }), rng = vi.fn(() => 0)
    const result = payAndRollShotgun([pc], campaign(), fight(), 'p', request(), 0, rng)
    expect(result.problem).toBeUndefined(); expect(result.pcs?.[0].stressMarked).toBe(5); expect(result.pcs?.[0].hf).toEqual(pc.hf); expect(rng).not.toHaveBeenCalled()
  })
  it('essere Vampiro non concede un dado Paura d20 gratuito', () => {
    const pc = hero('p', { hf: { transformation: 'vampire', feedTokens: 1 } }), rng = vi.fn(() => 0)
    expect(payAndRollShotgun([pc], campaign(), fight(), 'p', request({ table: { hope: 9, fear: 15 } }), 0, rng).problem).toContain('Dualità')
    expect(rng).not.toHaveBeenCalled(); expect(pc.hf?.feedTokens).toBe(1)
  })
  it('Avatar paga prima delle Esperienze: il premio futuro non finanzia il costo cumulativo', () => {
    const pc = hero('p', { hope: 3, domainCards: [card('dread-dread-avatar')], experiences: [{ name: 'Inventata', bonus: 2 }] })
    const active = activateDreadState([pc], [pc], 'p', 'dread-dread-avatar', { fear: 1, confirmed: true }).pcs![0]
    const poor = { ...active, hope: 1 }, rng = vi.fn(() => 0)
    expect(payAndRollShotgun([poor], campaign(), fight(), 'p', request({ experiences: [0] }), 1, rng).problem).toContain('Speranza')
    expect(rng).not.toHaveBeenCalled()
  })

  it('Avatar d6 e Armata d8 partecipano al massimo critico e consumano gettoni una volta', () => {
    const pc = hero('p', { hope: 6, domainCards: [card('dread-dread-avatar'), card('dread-dark-army')] })
    const avatar = activateDreadState([pc], [pc], 'p', 'dread-dread-avatar', { fear: 1, confirmed: true }).pcs![0]
    const army = activateDreadState([avatar], [avatar], 'p', 'dread-dark-army', { fear: 1, confirmed: true, eventId: 'army', total: 14 }).pcs![0]
    const req = request({ table: { hope: 1, fear: 1 }, damageDice: [1, 2, 3], army: { count: 1, confirmed: true } })
    const result = payAndRollShotgun([army], campaign(), fight(), 'p', req, 1)
    expect(result.problem).toBeUndefined()
    expect(shotgunStateOf(result.pcs![0]).pending?.damage).toMatchObject({ bonusFromCrit: 20, total: 28 })
    expect(dreadStateTokens(result.pcs![0], 'dread-dark-army')).toBe(dreadStateTokens(army, 'dread-dark-army') - 1)
  })

  it('Invocare il Tormento raddoppia solo il danno al bersaglio con Stress pieno, inclusi PG', () => {
    const pc = hero('p', { domainCards: [card('dread-invoke-torment')] }), ally = hero('ally', { stressMarked: 6 }), combat = fight()
    combat.adversaries[0].stressMarked = 6
    // Stress pieno dà Vulnerabile a entrambi: stessa fonte per il tiro comune.
    const req = request({ targets: [{ kind: 'enemy', id: 'e0' }, { kind: 'pc', id: 'ally' }], table: { hope: 12, fear: 11, advantageDie: 1 } })
    const result = payAndRollShotgun([pc, ally], campaign(), combat, 'p', req)
    expect(result.problem).toBeUndefined()
    expect(shotgunStateOf(result.pcs![0]).pending?.targets.map((t) => t.amount)).toEqual([12, 12])
  })

  it('Forma di Lupo richiede il d10 fisico azione, aggiunge il d10 danno e risolve Stress una volta', () => {
    const pc = hero('p', { hf: { transformation: 'werewolf', wolfForm: true }, stressMarked: 2 }), rng = vi.fn(() => 0)
    expect(planShotgunAction([pc], campaign(), fight(), 'p', request({ damageDice: [2, 3] })).problem).toContain('d10')
    const result = payAndRollShotgun([pc], campaign(), fight(), 'p', request({ table: { hope: 9, fear: 3, extra: 5 }, damageDice: [2, 3] }), 0, rng)
    expect(result.pcs![0].stressMarked).toBe(3)
    expect(shotgunStateOf(result.pcs![0]).pending?.damage?.total).toBe(7)
    expect(rng).not.toHaveBeenCalled()
  })
})
