import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat } from '../types.ts'
import { blankAdversary } from '../store/factories.ts'
import { newPc } from '../store/core.ts'
import { useStore } from '../store/useStore.ts'
import { colossusProblem, reconcileColossi, type ColossusCombat } from './colossusCombat.ts'
import { colossusAttackBonus, colossusWholeDifficulty, resolveColossusMove, type ColossusMoveRequest } from './colossusSpace.ts'
import { prepareAdversaryAttack, type AdversaryAttackRequest } from './adversaryAttack.ts'
import { prepareCooperation, settleCooperation, type CooperationRequest } from './cooperation.ts'
import { effectiveDifficulty } from './hopeFear.ts'

const pcs = () => ['p', 'q'].map((id) => ({ ...newPc(), id, name: id, hope: 6, coreRules: 'manual' as const }))
const combat = (patch: Partial<ColossusCombat> = {}): Combat => ({ id: 'c', name: 'Prova originale', environment: null, startedAt: 0, adversaries: ['a', 'b', 'c', 'd'].map((id, i) => ({ id, label: id, template: { ...blankAdversary(), id, type: 'Solo', difficulty: 10 + i, hp: 3, major: 10, severe: 20, stress: 6, features: [{ name: 'Azione originale', kind: 'Action', text: 'Consente i bersagli concordati.' }, { name: 'Passivo originale', kind: 'Passive', text: 'Descrizione originale.' }] }, hpMarked: 0, stressMarked: 0, tokens: 0, conditions: [], notes: '', acted: false, defeated: false })), colossi: [{ id: 'g', name: 'Colosso originale', segmentIds: ['a', 'b', 'c'], major: 10, severe: 20, stress: 6, stressMarked: 0, brokenIds: [], fatalIds: [], cohesion: {}, ...patch }] })
const move = (c: Combat, patch: Partial<ColossusMoveRequest> = {}) => resolveColossusMove(c, pcs(), { groupId: 'g', pcId: 'p', targetId: 'a', confirmed: true, ...patch })
const attack = (patch: Partial<AdversaryAttackRequest> = {}): AdversaryAttackRequest => ({ mode: 'action', targets: ['p'], advantage: 0, experienceIndex: -1, damage: 'd6', confirmedTargets: true, stress: 2, fear: 1, ...patch })
const coop = (mode: CooperationRequest['mode'] = 'tag'): CooperationRequest => ({ mode, confirmed: true, difficulty: 5, actors: ['p', 'q'].map((id) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 2 } })) })

describe('posizioni esplicite dei colossi', () => {
  it('registra la salita già risolta, conservando tutti i PF, costi e originali', () => {
    const c = combat(), before = structuredClone(c), result = move(c)
    expect(result.problem).toBeUndefined(); expect(result.combat!.colossi![0].positions).toEqual({ p: 'a' })
    expect(result.combat!.adversaries).toBe(c.adversaries); expect(c).toEqual(before)
    expect(move(c, { confirmed: false }).problem).toContain('già risolto')
    expect(move(c, { targetId: 'd' }).problem).toContain('segmento')
  })
  it('richiede adiacenza per saltare e permette una motivazione esplicita per gli spostamenti speciali', () => {
    const c = combat({ positions: { p: 'a' }, adjacency: { a: ['b'], b: ['a'] } })
    expect(move(c, { targetId: 'b' }).combat!.colossi![0].positions).toEqual({ p: 'b' })
    expect(move(c, { targetId: 'c' }).problem).toContain('adiacenti')
    expect(move(c, { targetId: 'c', overrideReason: 'Teletrasporto concordato' }).combat!.colossi![0].positions).toEqual({ p: 'c' })
    expect(move(c, { targetId: 'c', overrideReason: 'x' }).problem).toContain('5–400')
    expect(move(c).problem).toContain('già questo segmento')
    expect(move(c, { targetId: '' }).combat!.colossi![0].positions).toEqual({})
    expect(move(combat(), { targetId: '' }).problem).toContain('non si trova')
  })
  it('non scala segmenti vietati prima del crollo; un segmento distrutto resta presente', () => {
    const c = combat({ unclimbableIds: ['a'] })
    expect(move(c).problem).toContain('non è scalabile')
    expect(move(combat({ unclimbableIds: ['a'], collapsed: true })).combat).toBeDefined()
    expect(move(c, { overrideReason: 'Volo concordato' }).combat).toBeDefined()
    const destroyed = combat(); destroyed.adversaries[0] = { ...destroyed.adversaries[0], hpMarked: 3, defeated: true }
    expect(move(destroyed).combat).toBeDefined()
    expect(colossusAttackBonus(destroyed, 'p', 'a')).toBe(0)
  })
  it('mantiene una sola posizione anche nei passaggi speciali fra colossi', () => {
    const c = combat({ segmentIds: ['a', 'b'], positions: { p: 'a' } })
    c.colossi!.push({ ...c.colossi![0], id: 'other', segmentIds: ['c', 'd'], positions: {} })
    const request = { groupId: 'other', pcId: 'p', targetId: 'c', confirmed: true }
    expect(resolveColossusMove(c, pcs(), request).problem).toContain('fra colossi')
    const result = resolveColossusMove(c, pcs(), { ...request, overrideReason: 'Salto speciale concordato' }).combat!
    expect(result.colossi!.map((g) => g.positions)).toEqual([{}, { p: 'c' }])
    expect(result.colossi!.every((g) => !colossusProblem(result, g))).toBe(true)
  })
  it('gli identificatori importati non ereditano adiacenze dal prototipo', () => {
    const c = combat({ segmentIds: ['constructor', 'b'], positions: { p: 'constructor' }, adjacency: {} })
    c.adversaries[0].id = 'constructor'
    expect(colossusProblem(c, c.colossi![0])).toBeNull()
    expect(move(c, { targetId: 'b' }).problem).toContain('non sono adiacenti')
    const special = move(c, { targetId: 'b', overrideReason: 'Salto speciale concordato' }).combat!
    expect(special.colossi![0].positions).toEqual({ p: 'b' })
  })
  it('non muove un PG indisponibile salvo movimento forzato motivato', () => {
    const c = combat(), party = pcs(); party[0].unconscious = true
    const request = { groupId: 'g', pcId: 'p', targetId: 'a', confirmed: true }
    expect(resolveColossusMove(c, party, request).problem).toContain('non disponibile')
    expect(resolveColossusMove(c, party, { ...request, overrideReason: 'Movimento forzato concordato' }).combat).toBeDefined()
    expect(resolveColossusMove(c, [], request).problem).toContain('non disponibile')
  })
  it('rifiuta metadati importati incoerenti e non attiva vantaggi da un gruppo invalido', () => {
    for (const patch of [{ positions: { p: 'missing' } }, { adjacency: { a: ['b'] } }, { adjacency: { a: ['a'] } }, { unclimbableIds: ['a', 'a'] }, { collapsed: 'yes' }, { positions: [] }]) {
      const c = combat(patch as Partial<ColossusCombat>)
      expect(colossusProblem(c, c.colossi![0])).toBeTruthy(); expect(move(c).combat).toBeUndefined(); expect(colossusAttackBonus(c, 'p', 'a')).toBe(0)
    }
  })
  it('usa la Difficoltà massima effettiva per tutto il colosso, includendo i segmenti distrutti', () => {
    const c = combat(); c.adversaries[2] = { ...c.adversaries[2], hpMarked: 3, defeated: true, template: { ...c.adversaries[2].template, difficulty: 25 } }
    expect(colossusWholeDifficulty(c, 'g', effectiveDifficulty)).toBe(25)
    expect(colossusWholeDifficulty(c, 'missing', effectiveDifficulty)).toBeNull()
  })
  it('conserva soglie proprie esplicite e condivide comunque Stress', () => {
    const c = combat({ ownThresholds: true }); c.adversaries[1].template.major = 30; c.adversaries[1].template.severe = 40
    const next = reconcileColossi(null, c)
    expect(next.adversaries.map((a) => a.template.major)).toEqual([10, 30, 10, 10])
    c.adversaries[1].template.major = null
    expect(colossusProblem(c, c.colossi![0])).toContain('Soglie proprie')
  })
})

describe('attacchi contro e da un segmento occupato', () => {
  it('concede una fonte soltanto al PG sul proprio bersaglio vivo', () => {
    const c = combat({ positions: { p: 'a' } })
    expect(colossusAttackBonus(c, 'p', 'a')).toBe(1)
    expect(colossusAttackBonus(c, 'q', 'a')).toBe(0); expect(colossusAttackBonus(c, 'p', 'b')).toBe(0)
    expect(colossusAttackBonus({ ...c, colossi: undefined }, 'p', 'a')).toBe(0)
  })
  it('blocca attacco base e conferme senza vera caratteristica prima di costi e RNG', () => {
    const c = combat({ positions: { p: 'a' } }), rng = vi.fn(() => 0), before = structuredClone(c)
    for (const request of [attack(), attack({ colossusOccupantTargets: true }), attack({ colossusOccupantTargets: true, featureName: 'Passivo originale' }), attack({ featureName: 'Azione originale' })]) {
      expect(prepareAdversaryAttack(c, pcs(), 6, 'a', request, rng).problem).toContain('attacco base')
    }
    expect(rng).not.toHaveBeenCalled(); expect(c).toEqual(before)
  })
  it('permette eccezione esplicita del testo, paga una volta; altro segmento usa attacco base', () => {
    const c = combat({ positions: { p: 'a' } })
    const result = prepareAdversaryAttack(c, pcs(), 6, 'a', attack({ featureName: 'Azione originale', colossusOccupantTargets: true, tableRolls: [10] }), () => 0)
    expect(result.problem).toBeUndefined(); expect(result.fear).toBe(5); expect(result.combat!.colossi![0].stressMarked).toBe(2)
    expect(prepareAdversaryAttack(c, pcs(), 6, 'b', attack(), () => 0).problem).toBeUndefined()
  })
  it('blocca anche un occupante fra i bersagli aggiuntivi senza bloccare gli scontri precedenti', () => {
    const c = combat({ positions: { p: 'a' } }), rng = vi.fn(() => 0)
    expect(prepareAdversaryAttack(c, pcs(), 6, 'a', attack({ targets: ['q', 'p'] }), rng).problem).toContain('attacco base')
    expect(rng).not.toHaveBeenCalled()
    expect(prepareAdversaryAttack({ ...c, colossi: undefined }, pcs(), 6, 'a', attack(), () => 0).problem).toBeUndefined()
  })
  it('applica la fonte al Combinato e richiede il d6 fisico prima di tutti i costi', () => {
    const c = combat({ positions: { p: 'a' } }), request = coop(), rng = vi.fn(() => 0)
    request.actors[0].colossusTargetId = 'a'
    expect(prepareCooperation(pcs(), request, rng, undefined, c).problem).toContain('d6')
    expect(rng).not.toHaveBeenCalled()
    request.actors[0].table!.advantageDie = 4
    const draft = prepareCooperation(pcs(), request, rng, undefined, c).draft!
    expect(draft.rolls[0].advantageApplied).toBe(4); expect(draft.rolls[1].advantageApplied).toBe(0)
    expect(draft.pcs[0].hope).toBe(3)
    const moved = move(c, { targetId: '', confirmed: true }).combat!
    expect(settleCooperation(draft, pcs(), 0, rng, {}, undefined, moved).problem).toContain('scontro')
  })
  it('non concede il vantaggio del segmento a dadi Aiuto o reazioni alleate', () => {
    for (const mode of ['help', 'group'] as const) {
      const request = coop(mode); request.actors[1].colossusTargetId = 'b'
      const rng = vi.fn(() => 0)
      expect(prepareCooperation(pcs(), request, rng, undefined, combat({ positions: { q: 'b' } })).problem).toContain('non ai dadi Aiuto')
      expect(rng).not.toHaveBeenCalled()
    }
  })
  it('compone Aiuto e svantaggio con la fonte del beneficiario una sola volta', () => {
    const request = coop('help'); request.actors[0].colossusTargetId = 'a'; request.actors[0].disadvantage = 1; request.actors[1].helpValue = 5
    const draft = prepareCooperation(pcs(), request, () => 0, undefined, combat({ positions: { p: 'a' } })).draft!
    expect(draft.rolls[0].advantageApplied).toBe(5); expect(draft.pcs[1].hope).toBe(5)
  })
})

describe('persistenza delle posizioni', () => {
  beforeEach(() => useStore.getState().resetAll())
  it('backup e ripristino conservano geometria e posizioni senza cambiare PF o risorse', () => {
    const party = pcs(), c = combat({ positions: { p: 'a' }, adjacency: { a: ['b'], b: ['a'] }, unclimbableIds: ['c'], collapsed: true, ownThresholds: true })
    useStore.setState({ pcs: party, combat: c }); const backup = JSON.parse(JSON.stringify(useStore.getState().exportBackup()))
    useStore.getState().resetAll(); useStore.getState().importBackup(backup)
    expect(useStore.getState().combat).toEqual(c); expect(useStore.getState().pcs).toEqual(party)
  })
})
