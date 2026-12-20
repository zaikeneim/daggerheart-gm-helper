import { describe, expect, it, vi } from 'vitest'
import type { DomainCard, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { initializeJourneyEchoes, prepareJourneyEcho, type JourneyEchoPlan, type JourneyEchoRequest, type JourneyEchoState } from './journeyEchoes.ts'

const hero = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Viandante ${id}`, classId: 'warrior', subclass: 'Chiamata del Coraggio', coreRules: 'automatic', level: 1, proficiency: 1, hpMax: 6, stressMax: 6, hpMarked: 4, stressMarked: 3, hope: 2, experiences: [{ name: 'Esperienza originale', bonus: 2 }], ...patch })
const state = (count = 1): JourneyEchoState => ({ echoes: Array.from({ length: count }, (_, i) => ({ id: `echo-${i}`, name: `Eco inventata ${i}`, sanctuary: i ? `Santuario ${i}` : '' })) })
const plan = (patch: Partial<JourneyEchoPlan> = {}): JourneyEchoPlan => ({ picks: [{ tier: 2, id: 'hp' }, { tier: 2, id: 'stress' }], choices: { newExperience: 'Nuova Esperienza originale', traits: [], experiences: [], cards: { ids: [], defer: true } }, ...patch })
const command = (patch: Partial<JourneyEchoRequest> = {}): JourneyEchoRequest => ({ confirmed: true, name: 'Eco nuova inventata', sanctuary: 'Santuario originale', plans: { p: plan() }, ...patch })
const ids = () => { let n = 0; return vi.fn(() => `new-${n++}`) }
const card = (id = 'blade'): DomainCard => ({ id, name: `Carta inventata ${id}`, domain: 'Blade', level: 1, type: 'Ability', recallCost: 1, text: 'Testo originale.', source: 'custom' })

describe('registrazione esplicita degli Echi già posseduti', () => {
  it.each([1, 4, 10])('registra %s Echi storici senza rigiocare livelli o cambiare i PG', (count) => {
    const pcs = [hero('p', { level: count }), hero('q', { level: count })], before = structuredClone(pcs), makeId = ids()
    const out = initializeJourneyEchoes(pcs, ['p', 'q'], Array.from({ length: count }, (_, i) => `Storia ${i}`), makeId)
    expect(out.state?.echoes).toHaveLength(count); expect(out.pcs).toBeUndefined()
    expect(out.state?.echoes.every((echo) => echo.sanctuary === '')).toBe(true)
    expect(makeId).toHaveBeenCalledTimes(count); expect(pcs).toEqual(before)
  })
  it('rifiuta storia incongruente, vuota o ripetuta prima degli ID', () => {
    const makeId = ids()
    for (const names of [[], ['Uno', 'Due'], [' Uno ', 'uno'], Array(11).fill('Eco')]) expect(initializeJourneyEchoes([hero()], ['p'], names, makeId).state).toBeUndefined()
    expect(initializeJourneyEchoes([hero(), hero('q', { level: 2 })], ['p', 'q'], ['Prima'], makeId).state).toBeUndefined()
    expect(makeId).not.toHaveBeenCalled()
  })
})

describe('nuova Eco e avanzamento atomico del gruppo', () => {
  it('accetta i due slot tratti vuoti del dialogo nativo quando si scelgono PF e Stress', () => {
    const choices = { ...plan().choices, traits: [[], []] }, pc = hero()
    const out = prepareJourneyEcho(state(), [pc], ['p'], [], command({ plans: { p: plan({ choices }) } }), ids())
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0]).toMatchObject({ level: 2, hpMax: 7, stressMax: 7 })
    expect(out.pcs?.[0].markedTraits).toEqual(pc.markedTraits ?? [])
  })
  it('valida il primo slot tratti e ignora il secondo inattivo del dialogo nativo', () => {
    const choices = { ...plan().choices, traits: [['agility', 'strength'], []] } as JourneyEchoPlan['choices'], pc = hero()
    const out = prepareJourneyEcho(state(), [pc], ['p'], [], command({ plans: { p: plan({ picks: [{ tier: 2, id: 'traits' }, { tier: 2, id: 'hp' }], choices }) } }), ids())
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0].traits.agility).toBe(pc.traits.agility + 1)
    expect(out.pcs?.[0].traits.strength).toBe(pc.traits.strength + 1)
    expect(out.pcs?.[0].markedTraits).toEqual(['agility', 'strength'])
  })
  it('applica la tappa2, nuova Esperienza e Competenza più due vere scelte, senza cure', () => {
    const pcs = [hero(), hero('outside')], history = state(), request = command(), before = structuredClone([pcs, history, request]), makeId = ids()
    const out = prepareJourneyEcho(history, pcs, ['p'], [], request, makeId)
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0]).toMatchObject({ level: 2, proficiency: 2, hpMax: 7, stressMax: 7, hpMarked: 4, stressMarked: 3, hope: 2 })
    expect(out.pcs?.[0].experiences.at(-1)).toEqual({ name: 'Nuova Esperienza originale', bonus: 2 })
    expect(out.pcs?.[0].advancements?.map((a) => a.id)).toEqual(['hp', 'stress'])
    expect(out.pcs?.[0].pendingDomainChoices).toHaveLength(1)
    expect(out.pcs?.[1]).toBe(pcs[1]); expect(out.state?.echoes).toHaveLength(2)
    expect(makeId).toHaveBeenCalledTimes(1); expect([pcs, history, request]).toEqual(before)
  })
  it('l’ultimo piano invalido annulla anche acquisizioni valide precedenti senza consumare ID reali', () => {
    const pcs = [hero(), hero('q')], makeId = ids(), first = plan()
    first.choices.cards = { ids: ['blade'], defer: false }
    const out = prepareJourneyEcho(state(), pcs, ['p', 'q'], [card()], command({ plans: { p: first, q: plan({ picks: [{ tier: 2, id: 'hp' }] }) } }), makeId)
    expect(out.state).toBeUndefined(); expect(out.pcs).toBeUndefined(); expect(out.problem).toContain('Scegli ancora')
    expect(makeId).not.toHaveBeenCalled(); expect(pcs[0].domainCards).toEqual([])
  })
  it('acquisisce carta normale ed extra in riserva con capacità Rianimato1 piena, preservando usi', () => {
    const old = { id: 'held', card: card('held-definition'), inLoadout: true, exhausted: true, tokens: 3, usage: { max: 2, used: 2, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }
    const pc = hero('p', { level: 2, reanimatedLoadoutMax: 1, domainCards: [old] }), choices = plan().choices
    choices.cards = { ids: ['a', 'b'], defer: false }
    const out = prepareJourneyEcho(state(2), [pc], ['p'], [card('a'), card('b')], command({ plans: { p: plan({ picks: [{ tier: 2, id: 'domainCard' }, { tier: 2, id: 'evasion' }], choices }) } }), ids())
    expect(out.problem).toBeUndefined(); expect(out.pcs?.[0].domainCards.map((c) => c.inLoadout)).toEqual([true, false, false])
    expect(out.pcs?.[0].domainCards[0]).toBe(old)
    expect(out.pcs?.[0].domainCards.slice(1).map((c) => c.id)).toEqual(['new-0', 'new-1'])
    expect(out.state?.echoes.at(-1)?.id).toBe('new-2')
  })
  it('la multiclasse usa due scelte e riconcilia il bonus della Scuola della Guerra senza guarire', () => {
    const pc = hero('p', { level: 4 }), choices = plan().choices
    choices.multiclass = { classId: 'wizard', subclass: 'Scuola della Guerra', domain: 'Codex', spellcastTrait: 'knowledge' }
    const out = prepareJourneyEcho(state(4), [pc], ['p'], [], command({ plans: { p: plan({ picks: [{ tier: 3, id: 'multiclass' }], choices }) } }), ids())
    expect(out.problem).toBeUndefined()
    expect(out.pcs?.[0]).toMatchObject({ level: 5, proficiency: 2, multiclass: { classId: 'wizard', subclass: 'Scuola della Guerra' }, hpMax: 7, hpMarked: 4, stressMarked: 3 })
  })
  it('conserva gli indicatori permanenti e i dati del corpo quando l’identità viene aggiornata', () => {
    const pc = hero('p', { permanentDeparture: { pcId: 'p', kind: 'umbra', permanent: true }, witheringBody: { pcId: 'p', tokensAtDeath: 2, permanent: true } })
    const out = prepareJourneyEcho(state(), [pc], ['p'], [], command(), ids())
    expect(out.pcs?.[0].permanentDeparture).toBe(pc.permanentDeparture)
    expect(out.pcs?.[0].witheringBody).toBe(pc.witheringBody)
  })
  it.each([
    { confirmed: false }, { name: '' }, { sanctuary: '' }, { plans: {} }, { plans: { p: plan(), outsider: plan() } },
    { plans: { p: plan({ picks: [] }) } }, { plans: { p: plan({ picks: [{ tier: 4, id: 'proficiency' }] }) } },
    { plans: { p: plan({ choices: { newExperience: '', traits: [], experiences: [] } }) } },
  ])('richiesta non valida non consuma ID: %o', (patch) => {
    const makeId = ids(), pcs = [hero()], before = structuredClone(pcs)
    expect(prepareJourneyEcho(state(), pcs, ['p'], [], command(patch as Partial<JourneyEchoRequest>), makeId).pcs).toBeUndefined()
    expect(makeId).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
  })
  it('rifiuta carte non ammissibili, capacità invalida e tratti non scelti', () => {
    const makeId = ids(), choices = plan().choices
    choices.cards = { ids: ['missing'], defer: false }
    expect(prepareJourneyEcho(state(), [hero()], ['p'], [], command({ plans: { p: plan({ choices }) } }), makeId).pcs).toBeUndefined()
    expect(prepareJourneyEcho(state(), [hero('p', { reanimatedLoadoutMax: null as unknown as number })], ['p'], [], command(), makeId).pcs).toBeUndefined()
    expect(prepareJourneyEcho(state(), [hero()], ['p'], [], command({ plans: { p: plan({ picks: [{ tier: 2, id: 'traits' }, { tier: 2, id: 'hp' }] }) } }), makeId).pcs).toBeUndefined()
    expect(makeId).not.toHaveBeenCalled()
  })
  it('rifiuta gruppi vuoti, doppi, estranei o non sincronizzati', () => {
    const makeId = ids()
    for (const group of [[], ['p', 'p'], ['missing']]) expect(prepareJourneyEcho(state(), [hero()], group, [], command(), makeId).pcs).toBeUndefined()
    expect(prepareJourneyEcho(state(), [hero(), hero()], ['p'], [], command(), makeId).pcs).toBeUndefined()
    expect(prepareJourneyEcho(state(), [hero('p', { level: 2 })], ['p'], [], command(), makeId).pcs).toBeUndefined()
    expect(makeId).not.toHaveBeenCalled()
  })
  it('non ripremia lo stesso nome nello stesso santuario e si ferma a dieci', () => {
    const makeId = ids(), history = state(), req = command()
    history.echoes[0] = { id: 'initial', name: ' Eco nuova inventata ', sanctuary: 'Santuario originale' }
    expect(prepareJourneyEcho(history, [hero()], ['p'], [], req, makeId).problem).toContain('già registrata')
    expect(prepareJourneyEcho(state(10), [hero('p', { level: 10 })], ['p'], [], req, makeId).state).toBeUndefined()
    expect(makeId).not.toHaveBeenCalled()
  })
  it('stato malformato o con ricevute duplicate non diventa un registro vuoto', () => {
    const makeId = ids()
    for (const history of [null, { echoes: [] }, { echoes: [state().echoes[0], state().echoes[0]] }, { echoes: [{ id: '', name: 'Nome', sanctuary: '' }] }]) {
      expect(prepareJourneyEcho(history as JourneyEchoState, [hero()], ['p'], [], command(), makeId).state).toBeUndefined()
    }
    expect(makeId).not.toHaveBeenCalled()
  })
  it('ID reali mancanti o ripetuti non producono una modifica parziale', () => {
    expect(prepareJourneyEcho(state(), [hero()], ['p'], [], command(), () => '').state).toBeUndefined()
    expect(prepareJourneyEcho(state(), [hero()], ['p'], [], command(), () => 'echo-0').pcs).toBeUndefined()
  })
})
