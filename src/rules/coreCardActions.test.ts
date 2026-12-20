import { describe, expect, it, vi } from 'vitest'
import type { AdversaryInstance, Combat, PC, PcDomainCard } from '../types.ts'
import { CORE_CARDS, type CoreCardKey } from './coreCardRules.ts'
import { coreCardEvent, coreCardLimitedUseProblem, resolveCoreCardAction, sanitizeCoreCardState, type CoreCardRequest, type CoreCardState } from './coreCardActions.ts'
import { applyPcEvent } from './effects.ts'

const card = (key: CoreCardKey, id: string = key): PcDomainCard => ({ id, card: { id: `raw-${id}`, name: CORE_CARDS[key].names[0], domain: CORE_CARDS[key].domain, level: CORE_CARDS[key].level, type: CORE_CARDS[key].type, recallCost: 0, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 })
const hero = (keys: CoreCardKey | CoreCardKey[] = [], patch: Partial<PC> = {}): PC => ({ id: 'p', name: 'Inventato', pronouns: '', player: '', classId: 'wizard', subclass: '', coreRules: 'manual', ancestry: '', community: '', level: 8, traits: { agility: 2, strength: 1, finesse: 0, instinct: 1, presence: 0, knowledge: 3 }, spellcastTrait: 'knowledge', evasionBonus: 0, hpMax: 6, hpMarked: 2, stressMax: 6, stressMarked: 0, hope: 6, scars: 0, armor: null, armorMarked: 0, proficiency: 2, primaryWeapon: null, secondaryWeapon: null, inventoryWeapons: [], items: [], gold: { handfuls: 0, bags: 0, chests: 0 }, domainCards: (Array.isArray(keys) ? keys : [keys]).map((k) => card(k)), multiclassDomain: '', experiences: [], conditions: [], hooks: '', notes: '', spotlight: 0, unconscious: false, dead: false, ...patch })
const ally = (id = 'q', patch: Partial<PC> = {}) => hero([], { id, name: `Alleato ${id}`, hpMarked: 4, stressMarked: 4, ...patch })
const enemy = (id = 'a'): AdversaryInstance => ({ id, label: `Avversario ${id}`, hpMarked: 0, stressMarked: 0, defeated: false, conditions: [], acted: false, tokens: 0, notes: '', template: { id: `raw-${id}`, name: 'Minaccia', tier: 1, type: 'Standard', description: '', motives: '', difficulty: 12, major: 5, severe: 10, hp: 10, stress: 4, atk: 1, attackName: 'Colpo', range: 'Mischia', damage: '1d6', damageType: 'fis', experiences: [], features: [], source: 'custom' } })
const fight = (): Combat => ({ id: 'combat', name: 'Inventato', adversaries: ['a', 'b', 'c', 'd'].map(enemy), environment: null, startedAt: 1 })
type Body<T> = T extends unknown ? Omit<T, 'ownerId' | 'cardId' | 'eventId' | 'confirmed'> : never
const command = <T extends Body<CoreCardRequest>>(key: CoreCardKey, body: T, eventId = 'event', ownerId = 'p'): T & Pick<CoreCardRequest, 'ownerId' | 'cardId' | 'eventId' | 'confirmed'> => ({ ownerId, cardId: key, eventId, confirmed: true, ...body })
const state = (pc: PC): CoreCardState => sanitizeCoreCardState(pc.coreCards, pc.id)
const target = (id: string) => ({ id, resistance: 'none' as const })
const mastery = (key: CoreCardKey, patch: Partial<PC> = {}): PC => hero(key, { domainCards: [card(key), ...['one', 'two', 'three'].map((id) => ({ ...card(key, id), card: { ...card(key, id).card, name: `Carta inventata ${id}`, level: 1 } }))], ...patch })

describe('costi, identità ed eventi atomici', () => {
  it('Contromagia ha reazione senza premi e mette in riserva solo sul successo', () => {
    const pc = hero('counterspell'), before = structuredClone(pc)
    const miss = resolveCoreCardAction([pc], null, 3, command('counterspell', { kind: 'Counterspell', success: false }))
    expect(miss.pcs?.[0].domainCards[0].inLoadout).toBe(true)
    const request = command('counterspell', { kind: 'Counterspell', success: true }), hit = resolveCoreCardAction([pc], null, 3, request)
    expect(hit.pcs?.[0]).toMatchObject({ hope: 6, stressMarked: 0, domainCards: [{ inLoadout: false }] })
    expect(resolveCoreCardAction(hit.pcs!, null, 3, request).problem).toMatch(/già/)
    expect(pc).toEqual(before); expect(hit.fear).toBe(3)
  })
  it('rifiuta fonte falsa, stato incapace e mancata conferma prima di costi o RNG', () => {
    const rng = vi.fn(() => 0), pc = hero('chainLightning'), request = command('chainLightning', { kind: 'ChainLightning', waves: [{ targets: [{ ...target('a'), reactionPassed: false }] }] })
    for (const [pcs, req] of [ [[pc], { ...request, confirmed: false }], [[{ ...pc, unconscious: true }], request], [[{ ...pc, domainCards: [card('flight', 'chainLightning')] }], request] ] as [PC[], CoreCardRequest][]) expect(resolveCoreCardAction(pcs, fight(), 3, req, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(pc.stressMarked).toBe(0)
  })
  it('Mani Guaritrici distingue destinatari, conta anche il fallimento e resiste a riserva/copie', () => {
    const pc = hero('healingHands', { domainCards: [card('healingHands'), card('healingHands', 'copy')] }), pcs = [pc, ally(), ally('r')]
    const first = resolveCoreCardAction(pcs, null, 3, command('healingHands', { kind: 'HealingHands', targetId: 'q', success: false, choice: 'hp' }))
    expect(first.pcs?.[1].hpMarked).toBe(3); expect(first.pcs?.[0].stressMarked).toBe(1)
    const retry = { ...command('healingHands', { kind: 'HealingHands', targetId: 'q', success: true, choice: 'hp' }, 'retry'), cardId: 'copy' }
    expect(resolveCoreCardAction(first.pcs!, null, 3, retry).pcs).toBeUndefined()
    const second = resolveCoreCardAction(first.pcs!, null, 3, command('healingHands', { kind: 'HealingHands', targetId: 'r', success: true, choice: 'stress' }, 'second'))
    expect(second.pcs?.[2].stressMarked).toBe(2); expect(second.pcs?.[0].stressMarked).toBe(2)
    const short = second.pcs!.map((p) => applyPcEvent(p, 'shortRest'))
    expect(resolveCoreCardAction(short, null, 3, retry).pcs).toBeUndefined()
    const long = second.pcs!.map((p) => applyPcEvent(p, 'longRest'))
    expect(resolveCoreCardAction(long, null, 3, retry).problem).toBeUndefined()
  })
  it('una cura non pagabile non registra il destinatario né altera le tracce', () => {
    const pc = hero('healingHands', { stressMarked: 6 }), pcs = [pc, ally()], before = structuredClone(pcs)
    expect(resolveCoreCardAction(pcs, null, 3, command('healingHands', { kind: 'HealingHands', targetId: 'q', success: true, choice: 'hp' })).pcs).toBeUndefined()
    expect(pcs).toEqual(before)
  })
  it('migrazione conserva usi generici consumati in tutte le copie fino al riposo corretto', () => {
    const old = { ...card('zoneOfProtection', 'copy'), inLoadout: false, exhausted: true, usage: { max: 1, used: 1, refresh: 'manual' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }
    const pc = hero('zoneOfProtection', { domainCards: [card('zoneOfProtection'), old] }), request = command('zoneOfProtection', { kind: 'ZoneActivate', targetIds: ['p'], success: true })
    expect(coreCardLimitedUseProblem(pc, 'zoneOfProtection', 'ZoneActivate')).toMatch(/generico/)
    expect(resolveCoreCardAction([pc], null, 3, request).pcs).toBeUndefined()
    const short = coreCardEvent([pc], { kind: 'rest', ownerId: 'p', restType: 'short', eventId: 'short' })
    expect(resolveCoreCardAction(short, null, 3, request).pcs).toBeUndefined()
    const long = coreCardEvent(short, { kind: 'rest', ownerId: 'p', restType: 'long', eventId: 'long' })
    expect(resolveCoreCardAction(long, null, 3, request).problem).toBeUndefined()
    const arcana = mastery('arcanaTouched'); arcana.domainCards[2].exhausted = true
    const refreshed = coreCardEvent([arcana], { kind: 'rest', ownerId: 'p', restType: 'short', eventId: 'arcana-rest' })
    expect(refreshed[0].domainCards[2].exhausted).toBe(true) // carta inventata: il suo limite resta al GM
    arcana.domainCards[0].exhausted = true
    const swap = command('arcanaTouched', { kind: 'MasteryArcanaSwap', hopeDie: 3, fearDie: 7 })
    expect(resolveCoreCardAction([arcana], null, 3, swap).pcs).toBeUndefined()
    const actual = coreCardEvent([arcana], { kind: 'rest', ownerId: 'p', restType: 'short', eventId: 'actual-arcana-rest' })
    expect(resolveCoreCardAction(actual, null, 3, swap).problem).toBeUndefined()
  })
})

describe('fonti, gettoni e durata', () => {
  it('Sigillo accumula solo da danno reale della fonte, una volta per evento e per possessore', () => {
    const p = hero('sigilOfRetribution', { level: 2 }), q = hero('sigilOfRetribution', { id: 'q', name: 'Altro incantatore' })
    let result = resolveCoreCardAction([p, q], fight(), 3, command('sigilOfRetribution', { kind: 'SigilActivate', enemyId: 'a' }))
    expect(result.fear).toBe(4)
    result = resolveCoreCardAction(result.pcs!, fight(), 4, command('sigilOfRetribution', { kind: 'SigilActivate', enemyId: 'a' }, 'other', 'q'))
    const event = { kind: 'damage' as const, ownerId: 'p', enemyId: 'a', amount: 10, eventId: 'damage' }
    let pcs = coreCardEvent(result.pcs!, event)
    expect(pcs.map((pc) => state(pc).ongoing[0].tokens)).toEqual([1, 1])
    pcs = coreCardEvent(pcs, event)
    expect(pcs.map((pc) => state(pc).ongoing[0].tokens)).toEqual([1, 1])
    pcs = coreCardEvent(pcs, { ...event, amount: 0, eventId: 'zero' })
    pcs = coreCardEvent(pcs, { ...event, enemyId: 'b', eventId: 'different-enemy' })
    expect(state(pcs[0]).ongoing[0].tokens).toBe(1)
    pcs = coreCardEvent(pcs, { ...event, eventId: 'damage2' }); pcs = coreCardEvent(pcs, { ...event, eventId: 'damage3' })
    expect(state(pcs[0]).ongoing[0].tokens).toBe(2)
    const entry = state(pcs[0]).ongoing[0], request = command('sigilOfRetribution', { kind: 'SigilSpend', ongoingId: entry.id, enemyId: 'a', dice: [2, 3], crit: true }, 'spend')
    const spent = resolveCoreCardAction(pcs, fight(), 5, request)
    expect(spent.reaction?.extraDamage).toBe(21); expect(state(spent.pcs![0]).ongoing[0].tokens).toBe(0)
    expect(resolveCoreCardAction(spent.pcs!, fight(), 5, request).pcs).toBeUndefined()
    expect(state(spent.pcs![1]).ongoing[0].tokens).toBe(3)
    const ended = coreCardEvent(spent.pcs!, { ...event, enemyDefeated: true, eventId: 'death' })
    expect(ended.flatMap((pc) => state(pc).ongoing)).toHaveLength(0)
  })
  it('Volare e Invisibilità consumano dopo le azioni del destinatario, non del lanciatore', () => {
    let result = resolveCoreCardAction([hero(['flight', 'invisibility']), ally()], null, 3, command('flight', { kind: 'FlightActivate', success: true }))
    result = resolveCoreCardAction(result.pcs!, null, 3, command('invisibility', { kind: 'InvisibilityActivate', targetId: 'q', success: true }, 'invisible'))
    expect(state(result.pcs![0]).ongoing.map((e) => [e.kind, e.tokens])).toEqual([['flight', 2], ['invisibility', 3]])
    const event = { kind: 'action' as const, ownerId: 'q', eventId: 'q-action' }
    let pcs = coreCardEvent(result.pcs!, event); pcs = coreCardEvent(pcs, event)
    expect(state(pcs[0]).ongoing.map((e) => e.tokens)).toEqual([2, 2])
    pcs = coreCardEvent(pcs, { kind: 'rest', ownerId: 'p', eventId: 'rest' })
    expect(state(pcs[0]).ongoing).toHaveLength(2)
    for (let i = 0; i < 2; i++) pcs = coreCardEvent(pcs, { kind: 'action', ownerId: 'p', eventId: `p-action-${i}` })
    expect(state(pcs[0]).ongoing.map((e) => e.kind)).toEqual(['invisibility'])
    expect(pcs[0].effects).toHaveLength(0); expect(pcs[1].effects?.[0].name).toBe('Invisibilità')
  })
  it('Aura progredisce da1a6, aggiorna occupanti e non consuma su danno zero', () => {
    let result = resolveCoreCardAction([hero('zoneOfProtection'), ally()], null, 3, command('zoneOfProtection', { kind: 'ZoneActivate', targetIds: ['p'], success: true }))
    const entry = state(result.pcs![0]).ongoing[0]
    const invalid = command('zoneOfProtection', { kind: 'ZoneReduce', ongoingId: entry.id, targetId: 'p', amount: 0 }, 'zero')
    expect(resolveCoreCardAction(result.pcs!, null, 3, invalid).pcs).toBeUndefined()
    result = resolveCoreCardAction(result.pcs!, null, 3, command('zoneOfProtection', { kind: 'ZoneOccupants', ongoingId: entry.id, targetIds: ['q'] }, 'moved'))
    for (let i = 1; i <= 6; i++) {
      result = resolveCoreCardAction(result.pcs!, null, 3, command('zoneOfProtection', { kind: 'ZoneReduce', ongoingId: entry.id, targetId: 'q', amount: 20 }, `hit${i}`))
      expect(result.reaction?.damageReduction).toBe(i)
    }
    expect(state(result.pcs![0]).ongoing).toHaveLength(0); expect(result.pcs![1].effects).toHaveLength(0)
    expect(resolveCoreCardAction(result.pcs!, null, 3, command('zoneOfProtection', { kind: 'ZoneActivate', targetIds: ['p'], success: true }, 'again')).pcs).toBeUndefined()
  })
  it('Rifugio concede la mossa solo al possessore e la conserva durante il riposo', () => {
    const initial = [hero('safeHaven'), ally()], cast = resolveCoreCardAction(initial, null, 3, command('safeHaven', { kind: 'SafeHavenActivate' }))
    expect(cast.pcs![0].hope).toBe(4); expect(cast.pcs![0].effects?.[0].restMoves).toBe(1); expect(cast.pcs![1].effects ?? []).toHaveLength(0)
    const rested = coreCardEvent(cast.pcs!, { kind: 'rest', ownerId: 'p', eventId: 'rest' })
    expect(rested[0].effects?.[0].restMoves).toBe(1)
    const end = resolveCoreCardAction(rested, null, 3, command('safeHaven', { kind: 'EndOngoing', ongoingId: state(rested[0]).ongoing[0].id }, 'exit'))
    expect(end.pcs![0].effects).toHaveLength(0)
  })
  it('il riposo non elimina zone precedenti e un nuovo lancio conserva fonti senza unicità esplicita', () => {
    const initial = resolveCoreCardAction([hero('zoneOfProtection')], null, 3, command('zoneOfProtection', { kind: 'ZoneActivate', targetIds: ['p'], success: true }))
    const rested = coreCardEvent(initial.pcs!.map((p) => applyPcEvent(p, 'longRest')), { kind: 'rest', ownerId: 'p', restType: 'long', eventId: 'rest' })
    const another = resolveCoreCardAction(rested, null, 3, command('zoneOfProtection', { kind: 'ZoneActivate', targetIds: ['p'], success: true }, 'another-zone'))
    expect(state(another.pcs![0]).ongoing).toHaveLength(2)
    expect(another.pcs![0].effects).toHaveLength(2)
    const first = state(another.pcs![0]).ongoing[0]
    const ended = resolveCoreCardAction(another.pcs!, null, 3, command('zoneOfProtection', { kind: 'EndOngoing', ongoingId: first.id }, 'end-first'))
    expect(state(ended.pcs![0]).ongoing).toHaveLength(1); expect(ended.pcs![0].effects).toHaveLength(1)
  })
  it('la zona già attiva protegge gli alleati anche se il lanciatore perde i sensi', () => {
    const cast = resolveCoreCardAction([hero('zoneOfProtection'), ally()], null, 3, command('zoneOfProtection', { kind: 'ZoneActivate', targetIds: ['q'], success: true }))
    const pcs = cast.pcs!.map((pc) => pc.id === 'p' ? { ...pc, unconscious: true, hpMarked: pc.hpMax } : pc)
    const entry = state(pcs[0]).ongoing[0]
    expect(resolveCoreCardAction(pcs, null, 3, command('zoneOfProtection', { kind: 'ZoneReduce', ongoingId: entry.id, targetId: 'q', amount: 8 }, 'ally-damage')).reaction?.damageReduction).toBe(1)
  })
})

describe('legami consensuali', () => {
  it('Unione assegna segni pendenti senza curare la fonte, e termina al riposo del lanciatore', () => {
    let result = resolveCoreCardAction([hero('transcendentUnion'), ally(), ally('r')], null, 3, command('transcendentUnion', { kind: 'UnionActivate', targetIds: ['q', 'r'] }))
    expect(result.pcs![0].hope).toBe(1)
    const entry = state(result.pcs![0]).ongoing[0]
    result = resolveCoreCardAction(result.pcs!, null, 3, command('transcendentUnion', { kind: 'LinkTransfer', ongoingId: entry.id, fromId: 'q', toId: 'r', track: 'hp', amount: 1 }, 'transfer'))
    expect(result.pcs![1].hpMarked).toBe(4); expect(result.pcs![2].hpMarked).toBe(5)
    expect(result.reaction?.redirected).toMatchObject({ fromId: 'q', toId: 'r', amount: 1 })
    const allyRest = coreCardEvent(result.pcs!, { kind: 'rest', ownerId: 'q', eventId: 'q-rest' })
    expect(state(allyRest[0]).ongoing).toHaveLength(1)
    const ownerRest = coreCardEvent(allyRest, { kind: 'rest', ownerId: 'p', eventId: 'p-rest' })
    expect(state(ownerRest[0]).ongoing).toHaveLength(0)
  })
  it('Lucidità richiede due creature, sposta solo Stress e scade al loro riposo', () => {
    const owner = hero('bookOfVyola'), original = [owner, ally(), ally('r')]
    expect(resolveCoreCardAction(original, null, 3, command('bookOfVyola', { kind: 'ClarityActivate', targetIds: ['q', 'q'] })).pcs).toBeUndefined()
    let result = resolveCoreCardAction(original, null, 3, command('bookOfVyola', { kind: 'ClarityActivate', targetIds: ['q', 'r'] }))
    const entry = state(result.pcs![0]).ongoing[0], transfer = { ongoingId: entry.id, fromId: 'q', toId: 'r', amount: 3 }
    expect(resolveCoreCardAction(result.pcs!, null, 3, command('bookOfVyola', { kind: 'LinkTransfer', ...transfer, track: 'hp' }, 'hp')).pcs).toBeUndefined()
    result = resolveCoreCardAction(result.pcs!, null, 3, command('bookOfVyola', { kind: 'LinkTransfer', ...transfer, track: 'stress' }, 'stress'))
    expect(result.pcs![1].stressMarked).toBe(4); expect(result.pcs![2]).toMatchObject({ stressMarked: 6, hpMarked: 5 })
    expect(state(coreCardEvent(result.pcs!, { kind: 'rest', ownerId: 'q', eventId: 'rest' })[0]).ongoing).toHaveLength(0)
  })
})

describe('danni articolati', () => {
  it('Fulmine verifica ondate, reazioni e unicità prima di spendere; tutti i danni sono atomici', () => {
    const pc = hero('chainLightning'), combat = fight(), before = structuredClone(combat)
    const request = command('chainLightning', { kind: 'ChainLightning', waves: [{ targets: [{ ...target('a'), reactionPassed: false }, { ...target('b'), reactionPassed: true }] }, { targets: [{ ...target('c'), reactionPassed: false }] }], dice: [4, 4] })
    const result = resolveCoreCardAction([pc], combat, 3, request)
    expect(result.pcs![0].stressMarked).toBe(2); expect(result.combat!.adversaries.map((a) => a.hpMarked)).toEqual([3, 0, 3, 0])
    expect(combat).toEqual(before); expect(resolveCoreCardAction(result.pcs!, result.combat!, 3, request).pcs).toBeUndefined()
    const duplicate = command('chainLightning', { kind: 'ChainLightning', waves: [{ targets: [{ ...target('a'), reactionPassed: false }] }, { targets: [{ ...target('a'), reactionPassed: false }] }] })
    const rng = vi.fn(() => 0)
    expect(resolveCoreCardAction([pc], combat, 3, duplicate, rng).pcs).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
    const noPropagation = command('chainLightning', { kind: 'ChainLightning', waves: [{ targets: [{ ...target('a'), reactionPassed: true }] }, { targets: [{ ...target('b'), reactionPassed: false }] }] })
    expect(resolveCoreCardAction([pc], combat, 3, noPropagation).pcs).toBeUndefined()
  })
  it('Colpo Frammentante1.2 distribuisce un unico totale e aggiunge un dado individuale', () => {
    const pc = hero('splinteringStrike'), combat = fight(), request = command('splinteringStrike', { kind: 'SplinteringStrike', version: 'core-1.2', damagePool: 10, dieSides: 8, allocations: [{ ...target('a'), amount: 6, extraDie: 1 }, { ...target('b'), amount: 4, extraDie: 2 }] })
    const result = resolveCoreCardAction([pc], combat, 3, request)
    expect(result.pcs![0].hope).toBe(5); expect(result.combat!.adversaries.map((a) => a.hpMarked)).toEqual([2, 2, 0, 0])
    expect(resolveCoreCardAction(result.pcs!, combat, 3, { ...request, eventId: 'second' }).pcs).toBeUndefined()
    const invalid = { ...request, damagePool: 11 }
    expect(resolveCoreCardAction([pc], combat, 3, invalid).pcs).toBeUndefined(); expect(pc.hope).toBe(6)
  })
  it('Corsa di Morte rimuove dadi specifici in ordine senza colpire due volte', () => {
    const request = command('deathRun', { kind: 'DeathRun', targets: [target('a'), target('b'), target('c')], dice: [4, 3, 2], removeIndices: [0, 0], bonus: 1, dieSides: 8 })
    const result = resolveCoreCardAction([hero('deathRun')], fight(), 3, request)
    expect(result.pcs![0].hope).toBe(3); expect(result.combat!.adversaries.map((a) => a.hpMarked)).toEqual([3, 2, 1, 0])
    expect(resolveCoreCardAction([hero('deathRun')], fight(), 3, { ...request, removeIndices: [2, 2] }).pcs).toBeUndefined()
    expect(resolveCoreCardAction([hero('deathRun')], fight(), 3, { ...request, targets: [target('a'), target('a'), target('c')] }).pcs).toBeUndefined()
  })
  it('gli attacchi senza successi pagano il costo iniziale senza consumare il successo lungo di Colpo Frammentante', () => {
    const chain = resolveCoreCardAction([hero('chainLightning')], fight(), 3, command('chainLightning', { kind: 'ChainLightning', waves: [] }))
    expect(chain.pcs![0].stressMarked).toBe(2)
    const split = resolveCoreCardAction([hero('splinteringStrike')], fight(), 3, command('splinteringStrike', { kind: 'SplinteringStrike', version: 'core-1.2', damagePool: 0, allocations: [], dieSides: 8 }))
    expect(split.pcs![0].hope).toBe(5); expect(split.pcs![0].resources).toBeUndefined()
    const run = resolveCoreCardAction([hero('deathRun')], fight(), 3, command('deathRun', { kind: 'DeathRun', targets: [], dice: [], removeIndices: [], bonus: 0, dieSides: 8 }))
    expect(run.pcs![0].hope).toBe(3)
  })
})

describe('evocazioni distinte', () => {
  it('Costrutto eredita i valori dal possessore; attacco2d10+3 e distruzione solo se danneggiato', () => {
    const cast = resolveCoreCardAction([hero('bookOfExota')], fight(), 3, command('bookOfExota', { kind: 'SummonActivate', summonKind: 'construct' }))
    const entry = state(cast.pcs![0]).summons[0]
    const hit = resolveCoreCardAction(cast.pcs!, fight(), 3, command('bookOfExota', { kind: 'SummonAttack', summonId: entry.id, target: target('a'), success: true, dice: [1, 1], crit: true }, 'attack'))
    expect(hit.combat!.adversaries[0].hpMarked).toBe(3); expect(state(hit.pcs![0]).summons).toHaveLength(1)
    const rest = coreCardEvent(hit.pcs!, { kind: 'rest', ownerId: 'p', eventId: 'rest' })
    expect(state(rest[0]).summons).toHaveLength(1)
    const missed = coreCardEvent(rest, { kind: 'damage', ownerId: 'p', targetId: entry.id, targeted: true, amount: 0, eventId: 'miss' })
    expect(state(missed[0]).summons).toHaveLength(1)
    expect(state(coreCardEvent(missed, { kind: 'damage', ownerId: 'p', targetId: entry.id, amount: 1, eventId: 'hit' })[0]).summons).toHaveLength(0)
  })
  it('Famiglio volante costa2Speranze, concede un d6 e sparisce quando bersagliato', () => {
    let result = resolveCoreCardAction([hero('naturalFamiliar')], fight(), 3, command('naturalFamiliar', { kind: 'SummonActivate', summonKind: 'naturalFamiliar', flying: true }))
    expect(result.pcs![0].hope).toBe(4)
    const entry = state(result.pcs![0]).summons[0]
    result = resolveCoreCardAction(result.pcs!, fight(), 3, command('naturalFamiliar', { kind: 'FamiliarDamage', summonId: entry.id, enemyId: 'a', die: 3 }, 'bonus'))
    expect(result.reaction?.extraDamage).toBe(3)
    expect(resolveCoreCardAction(result.pcs!, fight(), 3, command('naturalFamiliar', { kind: 'SummonAttack', summonId: entry.id, target: target('a'), success: true }, 'attack')).pcs).toBeUndefined()
    expect(state(coreCardEvent(result.pcs!, { kind: 'damage', ownerId: 'p', targetId: entry.id, amount: 0, targeted: true, eventId: 'targeted' })[0]).summons).toHaveLength(0)
  })
  it('Spirito usa d6 del tratto e si dissipa dopo l’attacco; recast sostituisce soltanto la propria evocazione', () => {
    const pcs = [hero(['midnightSpirit', 'bookOfExota']), hero('midnightSpirit', { id: 'q' })]
    let result = resolveCoreCardAction(pcs, fight(), 3, command('midnightSpirit', { kind: 'SummonActivate', summonKind: 'midnightSpirit' }))
    result = resolveCoreCardAction(result.pcs!, fight(), 3, command('midnightSpirit', { kind: 'SummonActivate', summonKind: 'midnightSpirit' }, 'other', 'q'))
    result = resolveCoreCardAction(result.pcs!, fight(), 3, command('bookOfExota', { kind: 'SummonActivate', summonKind: 'construct' }, 'construct'))
    result = resolveCoreCardAction(result.pcs!, fight(), 3, command('midnightSpirit', { kind: 'SummonActivate', summonKind: 'midnightSpirit' }, 'replace'))
    expect(state(result.pcs![0]).summons).toHaveLength(2); expect(state(result.pcs![1]).summons).toHaveLength(1)
    const entry = state(result.pcs![0]).summons.find((s) => s.kind === 'midnightSpirit')!
    result = resolveCoreCardAction(result.pcs!, fight(), 3, command('midnightSpirit', { kind: 'SummonAttack', summonId: entry.id, target: target('a'), success: true, dice: [1, 2, 3] }, 'attack'))
    expect(result.combat!.adversaries[0].hpMarked).toBe(2); expect(state(result.pcs![0]).summons.map((s) => s.kind)).toEqual(['construct'])
    expect(state(result.pcs![1]).summons).toHaveLength(1)
  })
})

describe('benefici condizionali delle Padronanze', () => {
  it('scambia Dualità una volta per riposo senza premi e richiede quattro carte', () => {
    const request = command('arcanaTouched', { kind: 'MasteryArcanaSwap', hopeDie: 4, fearDie: 9 })
    expect(resolveCoreCardAction([hero('arcanaTouched')], null, 3, request).pcs).toBeUndefined()
    const result = resolveCoreCardAction([mastery('arcanaTouched')], null, 3, request)
    expect(result.reaction?.duality).toEqual({ hope: 9, fear: 4 }); expect(result.pcs![0].hope).toBe(6)
    expect(resolveCoreCardAction(result.pcs!, null, 3, { ...request, eventId: 'another' }).pcs).toBeUndefined()
    expect(resolveCoreCardAction(result.pcs!.map((p) => applyPcEvent(p, 'shortRest')), null, 3, { ...request, eventId: 'next-rest' }).problem).toBeUndefined()
  })
  it('Codice paga Stress per il bonus e scambia la sola Padronanza con la riserva senza richiamo', () => {
    const pc = mastery('codexTouched'), add = resolveCoreCardAction([pc], null, 3, command('codexTouched', { kind: 'MasteryCodexBonus' }))
    expect(add.reaction?.spellcastBonus).toBe(2); expect(add.pcs![0].stressMarked).toBe(1)
    const replacement = { ...card('flight'), inLoadout: false }, ready = { ...pc, domainCards: [...pc.domainCards, replacement] }
    const swap = resolveCoreCardAction([ready], null, 3, command('codexTouched', { kind: 'MasteryCodexSwap', replacementId: 'flight' }))
    expect(swap.pcs![0].domainCards[0].inLoadout).toBe(false); expect(swap.pcs![0].domainCards.at(-1)?.inLoadout).toBe(true); expect(swap.pcs![0].stressMarked).toBe(0)
  })
  it('Grazia sostituisce costi e PF pendenti senza sottrarre danni precedenti', () => {
    const pc = mastery('graceTouched', { armor: { id: 'a', name: 'Armatura', baseScore: 4, baseMajor: 5, baseSevere: 10, tier: 1, feature: '', source: 'custom' } })
    const paid = resolveCoreCardAction([pc], fight(), 3, command('graceTouched', { kind: 'MasteryGracePay', stress: 2 }))
    expect(paid.pcs![0]).toMatchObject({ armorMarked: 2, stressMarked: 0 })
    const converted = resolveCoreCardAction([pc], fight(), 3, command('graceTouched', { kind: 'MasteryGraceConvert', targetId: 'a', hp: 2 }))
    expect(converted.combat!.adversaries[0]).toMatchObject({ hpMarked: 0, stressMarked: 2 })
  })
  it('Mezzanotte distingue la Paura pendente da quella già registrata e usa il Dado Paura originale', () => {
    const pc = mastery('midnightTouched', { hope: 0 })
    const pending = resolveCoreCardAction([pc], null, 3, command('midnightTouched', { kind: 'MasteryMidnightHope', fearAlreadyGained: false }))
    expect(pending.fear).toBe(3); expect(pending.pcs![0].hope).toBe(1)
    const gained = resolveCoreCardAction([pc], null, 3, command('midnightTouched', { kind: 'MasteryMidnightHope', fearAlreadyGained: true }))
    expect(gained.fear).toBe(2)
    const bonus = resolveCoreCardAction([pc], null, 3, command('midnightTouched', { kind: 'MasteryMidnightDamage', fearDie: 11 }))
    expect(bonus.reaction?.extraDamage).toBe(11); expect(bonus.pcs![0].stressMarked).toBe(1)
  })
  it('Saggezza confina bonus al tiro corrente; Splendore paga senza segnare PF, Valore ripara dopo il danno', () => {
    const sage = resolveCoreCardAction([mastery('sageTouched')], null, 3, command('sageTouched', { kind: 'MasterySageDouble', trait: 'agility' }))
    expect(sage.reaction?.traitBonus).toEqual({ trait: 'agility', amount: 2 }); expect(sage.pcs![0].traits.agility).toBe(2)
    const natural = resolveCoreCardAction([mastery('sageTouched')], null, 3, command('sageTouched', { kind: 'MasterySageNatural' }))
    expect(natural.reaction?.spellcastBonus).toBe(2)
    const splendor = resolveCoreCardAction([mastery('splendorTouched')], null, 3, command('splendorTouched', { kind: 'MasterySplendor', hp: 2, choice: 'stress' }))
    expect(splendor.reaction?.cancelHp).toBe(2); expect(splendor.pcs![0]).toMatchObject({ stressMarked: 2, hpMarked: 2 })
    const valor = resolveCoreCardAction([mastery('valorTouched', { armorMarked: 2 })], null, 3, command('valorTouched', { kind: 'MasteryValorRepair', hp: 1, armorSpent: 0 }))
    expect(valor.pcs![0].armorMarked).toBe(1)
  })
})

describe('stato esportabile e limiti', () => {
  it('scarta fonti estranee e stati malformati, conserva solo gli ultimi200 eventi', () => {
    const valid = { id: 'fx', ownerId: 'p', cardId: 'flight', kind: 'flight', targetIds: ['p'], tokens: 2 }
    const result = sanitizeCoreCardState({ ongoing: [valid, { ...valid, ownerId: 'q', id: 'foreign' }, { ...valid, id: 'bad', tokens: Infinity }, { ...valid, id: 'attack', kind: 'execute-code' }], summons: [{ id: 's', ownerId: 'p', cardId: 'bookOfExota', kind: 'construct', flying: false }], resolvedEvents: Array.from({ length: 400 }, (_, i) => `e${i}`) }, 'p')
    expect(result.ongoing).toEqual([valid]); expect(result.summons).toHaveLength(1); expect(result.resolvedEvents).toHaveLength(200); expect(result.resolvedEvents[0]).toBe('e200')
    expect(sanitizeCoreCardState(null)).toEqual({ ongoing: [], summons: [], resolvedEvents: [] })
  })
  it('gli ID lunghi importati non fanno sparire stato e ricevuta al salvataggio', () => {
    const pc = hero('flight', { id: 'p'.repeat(240) }), request = command('flight', { kind: 'FlightActivate', success: true }, 'e'.repeat(240), pc.id)
    const result = resolveCoreCardAction([pc], null, 3, request)
    const restored = JSON.parse(JSON.stringify(result.pcs)) as PC[]
    expect(state(restored[0]).ongoing).toHaveLength(1)
    expect(resolveCoreCardAction(restored, null, 3, request).pcs).toBeUndefined()
  })
})
