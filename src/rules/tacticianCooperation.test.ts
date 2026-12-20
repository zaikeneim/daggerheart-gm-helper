import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcDomainCard } from '../types.ts'
import { prepareCooperation, settleCooperation, type CooperationRequest } from './cooperation.ts'

const card = (name = 'Tattiche'): PcDomainCard => ({ id: 'tactician', card: { id: 'invented-card', name, domain: 'Bone', level: 3, type: 'Ability', recallCost: 1, text: 'Testo inventato per la prova.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 })
const hero = (id: string): PC => ({ ...newPc(), id, name: id, classId: 'warrior', subclass: '', level: 5, coreRules: 'automatic', hope: 5, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, domainCards: [] })
const request = (owner = 0): CooperationRequest => ({ mode: 'tag', confirmed: true, difficulty: 15, actors: ['a', 'b'].map((id, i) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, ...(i === owner ? { tactician: true } : {}), table: { hope: i === owner ? 19 : 8, fear: 2 } })) })

describe('Tattiche nel Tiro Combinato', () => {
  it.each([0, 1])('il possessore %s usa un d20 fisico e paga solo i costi ordinari', (owner) => {
    const pcs = [hero('a'), hero('b')]
    pcs[owner].domainCards = [card(owner ? 'Tactician' : 'Tattiche')]
    const before = structuredClone(pcs), result = prepareCooperation(pcs, request(owner), () => 0)
    expect(result.problem).toBeUndefined()
    expect(result.draft!.rolls[owner]).toMatchObject({ hope: 19, fear: 2, hopeSides: 20, withHope: true })
    expect(result.draft!.pcs.map((pc) => pc.hope)).toEqual([2, 5])
    expect(result.draft!.notes.join(' ')).toContain('Tattiche')
    expect(pcs).toEqual(before)
  })

  it('anche il dado dell’app usa venti facce, senza alterare Paura o il compagno', () => {
    const pcs = [{ ...hero('a'), domainCards: [card()] }, hero('b')]
    const req = request()
    req.actors = req.actors.map((actor) => ({ ...actor, table: undefined }))
    const result = prepareCooperation(pcs, req, () => 0.99)
    expect(result.draft!.rolls[0]).toMatchObject({ hope: 20, fear: 12, hopeSides: 20 })
    expect(result.draft!.rolls[1].hope).toBe(12)
    expect(result.draft!.rolls[1].hopeSides).toBeUndefined()
  })

  it.each(['reserve', 'exhausted', 'permanent', 'wrong-level', 'wrong-domain', 'wrong-type', 'wrong-name'])('rifiuta una carta %s prima di costi e dadi', (state) => {
    const owned = card()
    if (state === 'reserve') owned.inLoadout = false
    if (state === 'exhausted') owned.exhausted = true
    if (state === 'permanent') owned.permanentVault = true
    if (state === 'wrong-level') owned.card.level = 2
    if (state === 'wrong-domain') owned.card.domain = 'Blade'
    if (state === 'wrong-type') owned.card.type = 'Spell'
    if (state === 'wrong-name') owned.card.name = 'Tattiche della casa inventate'
    const pcs = [{ ...hero('a'), domainCards: [owned] }, hero('b')], rng = vi.fn(() => 0)
    expect(prepareCooperation(pcs, request(), rng).problem).toContain('Tattiche')
    expect(rng).not.toHaveBeenCalled()
    expect(pcs[0].hope).toBe(5)
  })

  it.each(['help', 'group'] as const)('il d20 di Tattiche non viene usato in modalità %s', (mode) => {
    const pcs = [{ ...hero('a'), domainCards: [card()] }, hero('b')], rng = vi.fn(() => 0)
    expect(prepareCooperation(pcs, { ...request(), mode }, rng).problem).toContain('Combinato')
    expect(rng).not.toHaveBeenCalled()
  })

  it('la scelta è esplicita e la carta spostata dopo il tiro invalida la conferma', () => {
    const pcs = [{ ...hero('a'), domainCards: [card()] }, hero('b')], req = request()
    expect(prepareCooperation(pcs, { ...req, actors: req.actors.map((actor) => ({ ...actor, tactician: false })) }).problem).toBeTruthy()
    const draft = prepareCooperation(pcs, req).draft!
    const changed = [{ ...pcs[0], domainCards: [{ ...pcs[0].domainCards[0], inLoadout: false }] }, pcs[1]]
    expect(settleCooperation(draft, changed).pcs).toBeUndefined()
    expect(changed[0].hope).toBe(5)
  })
})
