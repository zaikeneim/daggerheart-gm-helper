import { expect, it, vi } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { ENCHANTED_HELP, prepareCooperation, settleCooperation, type CooperativeActor, type CooperationMode } from './cooperation.ts'
import type { FearConversionChoice } from './fearConversion.ts'
import { applyPcEvent } from './effects.ts'

const pc = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, hope: 4, community: 'Affrancata', traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const actor = (id: string, hope = 2, fear = 8): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, helpValue: 4, table: { hope, fear } })
const conversion = (actorId: string, kind: FearConversionChoice['kind'] = 'freed', ownerId = actorId, confirmed = true) => ({ actorId, choice: { kind, ownerId }, confirmed })
const draft = (party: PC[], mode: CooperationMode = 'group', actors = party.slice(0, 2).map((p) => actor(p.id))) => prepareCooperation(party, { mode, actors, difficulty: 15, confirmed: true }).draft!
const spent = (p: PC, id: string) => p.resources?.find((r) => r.id === `hf:${id}`)?.current

it('Aiuto: converte il fallimento del beneficiario senza cambiare dadi, totale o successo', () => {
  const party = [pc('a'), pc('b')], d = draft(party, 'help'), rng = vi.fn(() => 0)
  const out = settleCooperation(d, party, 0, rng, { conversions: [conversion('a')] })
  expect(out.roll).toMatchObject({ hope: 2, fear: 8, total: 14, success: false, withHope: true, outcome: 'failHope' })
  expect(out.fear).toBe(0); expect(out.pcs!.map((p) => p.hope)).toEqual([5, 3])
  expect(spent(out.pcs![0], 'freeborne-hope')).toBe(0)
  expect(party[0].resources).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
})
it('Aura dell’aiutante: costo Aiuto e uso lungo si conservano sulla stessa scheda', () => {
  const party = [pc('a'), pc('b', { ancestry: 'Aetheris' })]
  const out = settleCooperation(draft(party, 'help'), party, 0, Math.random, { conversions: [conversion('a', 'blessed', 'b')], eligibleIds: ['a', 'b'] })
  expect(out.roll?.withHope).toBe(true); expect(out.pcs![1].hope).toBe(3)
  expect(spent(out.pcs![1], 'blessed-aura')).toBe(0); expect(spent(out.pcs![0], 'freeborne-hope')).toBeUndefined()
})
it('Gruppo: ogni Dualità può convertire, ma la reazione non riceve premi né paga il Lupo', () => {
  const party = ['a', 'b'].map((id) => pc(id, { hf: { transformation: 'werewolf', wolfForm: true }, classState: { vanished: true, cloaked: true } }))
  const d = draft(party), out = settleCooperation(d, party, 0, Math.random, { conversions: [conversion('a'), conversion('b')] })
  expect(out.pcs!.map((p) => p.hope)).toEqual([5, 4]); expect(out.fear).toBe(0)
  expect(out.pcs!.map((p) => p.stressMarked)).toEqual([1, 0])
  expect(out.pcs!.map((p) => p.classState?.vanished)).toEqual([true, true])
  expect(out.pcs!.map((p) => spent(p, 'freeborne-hope'))).toEqual([0, 0])
  expect(out.roll?.total).toBe(d.rolls[0].total); expect(out.roll?.success).toBe(d.rolls[0].success)
})
it('una reazione convertita non cambia il contributo di successo al leader', () => {
  const party = [pc('a'), pc('b')], d = draft(party)
  const out = settleCooperation(d, party, 0, Math.random, { conversions: [conversion('b')] })
  expect(out.roll).toEqual(d.rolls[0]); expect(out.fear).toBe(1)
  expect(spent(out.pcs![1], 'freeborne-hope')).toBe(0); expect(out.pcs![1].hope).toBe(4)
})
it('la stessa Aura non può convertire due eventi: rifiuto atomico prima della Furia', () => {
  const party = [pc('a', { hf: { wolfForm: true }, stressMarked: 5 }), pc('b'), pc('c', { ancestry: 'Aetheris' })], d = draft(party), before = structuredClone(d), rng = vi.fn()
  const out = settleCooperation(d, party, 0, rng, { conversions: [conversion('a', 'blessed', 'c'), conversion('b', 'blessed', 'c')] })
  expect(out.pcs).toBeUndefined(); expect(out.problem).toBeTruthy(); expect(rng).not.toHaveBeenCalled()
  expect(d).toEqual(before); expect(party[0].stressMarked).toBe(5)
})
it('due privilegi diversi della stessa fonte non si sovrascrivono', () => {
  const party = [pc('a'), pc('b', { ancestry: 'Aetheris' })]
  const out = settleCooperation(draft(party), party, 0, Math.random, { conversions: [conversion('a', 'blessed', 'b'), conversion('b')] })
  expect(spent(out.pcs![1], 'blessed-aura')).toBe(0); expect(spent(out.pcs![1], 'freeborne-hope')).toBe(0)
})
it('Combinato: soltanto il risultato scelto converte e assegna il proprio esito a entrambi', () => {
  const party = [pc('a'), pc('b')], d = draft(party, 'tag')
  const out = settleCooperation(d, party, 1, Math.random, { conversions: [conversion('b')] })
  expect(out.roll?.withHope).toBe(true); expect(out.pcs!.map((p) => p.hope)).toEqual([2, 5]); expect(out.fear).toBe(0)
  expect(spent(out.pcs![1], 'freeborne-hope')).toBe(0); expect(spent(out.pcs![0], 'freeborne-hope')).toBeUndefined()
  expect(out.pcs![0].resources).toContainEqual(expect.objectContaining({ id: 'core:tag-team', current: 0 }))
  expect(settleCooperation(d, party, 1, Math.random, { conversions: [conversion('a')] }).pcs).toBeUndefined()
})
it.each(['help', 'group', 'tag'] as const)('Speranza naturale e critico non consumano la scelta condizionale (%s)', (mode) => {
  for (const [hope, fear] of [[10, 2], [6, 6]]) {
    const party = [pc('a'), pc('b')], d = draft(party, mode, [actor('a', hope, fear), actor('b')])
    const out = settleCooperation(d, party, 0, Math.random, { conversions: [conversion('a')] })
    expect(out.roll).toEqual(d.rolls[0]); expect(spent(out.pcs![0], 'freeborne-hope')).toBeUndefined()
  }
})
it('lo scambio Incantato precede la conversione, senza consumare usi superflui', () => {
  const party = [pc('a'), pc('b', { classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'specialization' })]
  for (const [hope, fear, used] of [[2, 8, false], [8, 2, true]] as const) {
    const d = draft(party, 'help', [{ ...actor('a', hope, fear), spell: true }, actor('b')])
    const out = settleCooperation(d, party, 0, Math.random, { swapHelperId: 'b', conversions: [conversion('a')] })
    expect(out.roll).toMatchObject({ hope: fear, fear: hope, withHope: true, total: d.rolls[0].total })
    expect(spent(out.pcs![0], 'freeborne-hope')).toBe(used ? 0 : undefined)
    expect(out.pcs![1].resources).toContainEqual(expect.objectContaining({ id: ENCHANTED_HELP, current: 0 }))
  }
})
it('conferma mancante, fonte assente e privilegio esaurito rifiutano prima dei premi', () => {
  const party = [pc('a'), pc('b', { ancestry: 'Aetheris' }), pc('c', { ancestry: 'Aetheris' })], d = draft(party, 'help')
  for (const options of [
    { conversions: [conversion('a', 'blessed', 'b', false)] },
    { conversions: [conversion('a', 'blessed', 'c')], eligibleIds: ['a', 'b'] },
    { conversions: [conversion('b')] },
    { conversions: [conversion('a'), conversion('a')] },
    { conversions: [conversion('a', 'blessed', 'a')] },
  ]) expect(settleCooperation(d, party, 0, Math.random, options).pcs).toBeUndefined()
  const spentParty = [party[0], { ...party[1], resources: [{ id: 'hf:blessed-aura', name: 'Inventato', current: 0, max: 1, refresh: 'longRest' as const, source: 'Test' }] }]
  expect(settleCooperation(draft(spentParty), spentParty, 0, Math.random, { conversions: [conversion('a', 'blessed', 'b')] }).pcs).toBeUndefined()
})
it('esclusi dal gruppo e identificativi duplicati non prestano privilegi', () => {
  const party = [pc('a'), pc('b', { ancestry: 'Aetheris' })], d = draft(party)
  for (const eligibleIds of [['b'], ['a', 'a', 'b'], ['a', 'b', 'missing']]) expect(settleCooperation(d, party, 0, Math.random, { conversions: [conversion('a', 'blessed', 'b')], eligibleIds }).pcs).toBeUndefined()
})
it('usi ricaricati soltanto dal proprio evento e nuova conferma dopo schede cambiate', () => {
  const party = [pc('a'), pc('b')], d = draft(party), paid = settleCooperation(d, party, 0, Math.random, { conversions: [conversion('a')] }).pcs!
  expect(settleCooperation(d, paid).pcs).toBeUndefined()
  const short = paid.map((p) => applyPcEvent(p, 'shortRest'))
  expect(settleCooperation(draft(short), short, 0, Math.random, { conversions: [conversion('a')] }).pcs).toBeUndefined()
  const session = paid.map((p) => applyPcEvent(p, 'session'))
  expect(settleCooperation(draft(session), session, 0, Math.random, { conversions: [conversion('a')] }).roll?.withHope).toBe(true)
})
