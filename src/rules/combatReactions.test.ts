import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC, Weapon } from '../types.ts'
import { prepareOpportunity, resolveOpportunity, resolveEnemyExperience, rollOpportunityDamage, type OpportunityRequest } from './combatReactions.ts'

const weapon: Weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Guerriero inventato', primaryWeapon: weapon, hope: 3, stressMarked: 2, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), id: 't', difficulty: 12, major: 5, severe: 10, hp: 5, atk: 20, experiences: [{ name: 'Esperienza privata inventata', bonus: 3 }] }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, acted: false, defeated: false, notes: '' }] })
const request = (patch: Partial<OpportunityRequest> = {}): OpportunityRequest => ({ eventId: 'event', pcId: 'p', enemyId: 'a', trait: 'knowledge', modifier: 0, advantage: 0, disadvantage: 0, confirmed: true, table: { hope: 8, fear: 7 }, ...patch })

describe('opportunità guidata del Guerriero', () => {
  it('consente qualsiasi tratto e non genera risorse ordinarie né consuma prossimo attacco', () => {
    const pc = hero({ effects: [{ id: 'later', name: 'Attacco futuro', source: 'Inventato', expires: 'attack', conditions: [], modifiers: { attack: 4 } }] }), pcs = [pc], c = fight()
    const draft = prepareOpportunity(pcs, c, request()).draft!
    expect(draft.roll.total).toBe(15)
    const result = resolveOpportunity(pcs, c, draft, { benefits: ['stop'], resistance: 'none' })
    expect(result.pcs![0]).toMatchObject({ hope: 3, stressMarked: 2, effects: pc.effects })
    expect(result.combat!.adversaries[0].acted).toBe(false)
  })
  it('un critico dà due scelte, senza rimuovere Stress o raddoppiare il danno dell’arma', () => {
    const pcs = [hero()], c = fight(), draft = prepareOpportunity(pcs, c, request({ table: { hope: 6, fear: 6 } })).draft!
    expect(draft.roll.crit).toBe(true)
    expect(rollOpportunityDamage(draft, () => 0)?.total).toBe(2)
    expect(resolveOpportunity(pcs, c, draft, { benefits: ['stop'], resistance: 'none' }).problem).toMatch(/2 effetti/)
    const r = resolveOpportunity(pcs, c, draft, { benefits: ['stop', 'damage'], damage: 10, resistance: 'none' })
    expect(r.pcs![0].stressMarked).toBe(2)
    expect(r.combat!.adversaries[0].hpMarked).toBe(3)
  })
  it('fallimento con Paura non assegna Paura e può terminare Svanire, non gli altri effetti', () => {
    const pcs = [hero({ classState: { cloaked: true, vanished: true } })], c = fight()
    const draft = prepareOpportunity(pcs, c, request({ table: { hope: 1, fear: 2 } })).draft!
    expect(resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 8, resistance: 'none' }).problem).toMatch(/0 effetti/)
    const r = resolveOpportunity(pcs, c, draft, { benefits: [], resistance: 'none' })
    expect(r.pcs![0]).toMatchObject({ hope: 3, stressMarked: 2, classState: { vanished: false, cloaked: false } })
  })
  it('mancanza di presupposti, PG non Guerriero o dadi invalidi non tirano', () => {
    const rng = vi.fn(() => 0.5)
    expect(prepareOpportunity([hero()], fight(), request({ confirmed: false }), rng).draft).toBeUndefined()
    expect(prepareOpportunity([hero({ classId: 'ranger' })], fight(), request(), rng).draft).toBeUndefined()
    expect(prepareOpportunity([hero()], fight(), request({ table: { hope: 21, fear: 2 } }), rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('d20 del Coraggio solo quando disponibile, compresa la Specializzazione', () => {
    const pc = hero({ subclass: 'Chiamata del Coraggio', subclassStage: 'specialization', hpMax: 6, hpMarked: 4 })
    expect(prepareOpportunity([pc], fight(), request({ challenge: true, table: { hope: 19, fear: 2 } })).draft?.roll.hopeSides).toBe(20)
    expect(prepareOpportunity([hero()], fight(), request({ challenge: true, table: { hope: 19, fear: 2 } })).problem).toMatch(/Valori/)
  })
  it('non conferma due volte né usa una situazione diventata obsoleta', () => {
    const pcs = [hero()], c = fight(), draft = prepareOpportunity(pcs, c, request()).draft!
    const r = resolveOpportunity(pcs, c, draft, { benefits: ['stop'], resistance: 'none' })
    expect(resolveOpportunity(r.pcs!, r.combat!, draft, { benefits: ['stop'], resistance: 'none' }).problem).toMatch(/già/)
    expect(resolveOpportunity([hero({ hope: 2 })], c, draft, { benefits: ['stop'], resistance: 'none' }).problem).toMatch(/cambiata/)
  })
  it('seguire aggiorna il teatro, ma fermare non può spostare il nemico in un’altra zona', () => {
    const pcs = [hero()], c: Combat = { ...fight(), stage: { zones: [{ id: 'x', name: 'Partenza', feature: '' }, { id: 'y', name: 'Arrivo', feature: '' }], where: { p: 'x', a: 'x' }, engaged: [['p', 'a']] } }
    const draft = prepareOpportunity(pcs, c, request()).draft!, r = resolveOpportunity(pcs, c, draft, { benefits: ['follow'], followZone: 'y', resistance: 'none' })
    expect(r.combat!.stage!.where).toEqual({ p: 'y', a: 'y' }); expect(r.combat!.stage!.engaged).toContainEqual(['p', 'a'])
    const crit = prepareOpportunity(pcs, c, request({ table: { hope: 6, fear: 6 } })).draft!
    expect(resolveOpportunity(pcs, c, crit, { benefits: ['stop', 'follow'], followZone: 'y', resistance: 'none' }).problem).toMatch(/fermare/)
  })
  it('immunità con un gregario non richiede un numero negativo di bersagli aggiuntivi', () => {
    const pcs = [hero()], c = fight(); c.adversaries[0].template.type = 'Minion'
    const draft = prepareOpportunity(pcs, c, request()).draft!
    const r = resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 10, resistance: 'immune' })
    expect(r.combat?.adversaries[0].defeated).toBe(false)
  })
})

describe('Esperienze degli avversari fuori dal tiro attacco', () => {
  it('aggiunge l’Esperienza alla Difficoltà di una richiesta, mai alla scheda o al testo pubblico', () => {
    const c = fight(), r = resolveEnemyExperience([hero()], c, 4, { eventId: 'e', enemyId: 'a', experienceIndex: 0, purpose: 'difficulty', confirmed: true, pcId: 'p', trait: 'presence' })
    expect(r.fear).toBe(3); expect(r.request).toMatchObject({ difficulty: 15, showDifficulty: false, reason: '', reaction: false, pcName: 'Guerriero inventato' })
    expect(r.combat!.adversaries[0].template.difficulty).toBe(12); expect(r.combat!.gmActivations).toBe(0)
  })
  it('reazione: d20 + Esperienza + modifica GM, non ATT; nessun Riflettori', () => {
    const r = resolveEnemyExperience([hero()], fight(), 4, { eventId: 'e', enemyId: 'a', experienceIndex: 0, purpose: 'reaction', confirmed: true, difficulty: 15, modifier: -2, tableDie: 10 })
    expect(r.roll).toMatchObject({ total: 11, modifier: 1, success: false }); expect(r.fear).toBe(3)
    expect(r.combat!.adversaries[0].acted).toBe(false)
  })
  it('senza Paura o con un evento ripetuto non tira e non prepara richieste', () => {
    const input = { eventId: 'e', enemyId: 'a', experienceIndex: 0, purpose: 'reaction' as const, confirmed: true, difficulty: 12 }, rng = vi.fn(() => 0.5)
    expect(resolveEnemyExperience([hero()], fight(), 0, input, rng).combat).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
    const r = resolveEnemyExperience([hero()], fight(), 2, input)
    expect(resolveEnemyExperience([hero()], r.combat!, r.fear!, input).combat).toBeUndefined()
  })
})
