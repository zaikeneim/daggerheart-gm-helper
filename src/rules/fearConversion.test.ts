import { expect, it, vi } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { consumeFearConversion, fearConversionOptions, fearConversionProblem } from './fearConversion.ts'
import { applyPcEvent } from './effects.ts'
import { heritageOf } from './heritage.ts'
import { rollDuality } from './dice.ts'
import { finishTacticRoll, NO_TACTICS } from './tacticRoll.ts'
import { applyRollResources } from './rollResources.ts'

const actor = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'a', name: 'Personaggio inventato', community: 'Affrancata', hope: 2, ...patch })
const owner = (patch: Partial<PC> = {}): PC => actor({ id: 'b', name: 'Alleato inventato', ancestry: 'Aetheris', community: 'Privilegiata', ...patch })
const freed = { kind: 'freed', ownerId: 'a' } as const
const blessed = { kind: 'blessed', ownerId: 'b' } as const
const consume = (party: PC[], choice = freed as { kind: 'freed' | 'blessed'; ownerId: string }, used = true) => consumeFearConversion(party, party, 'a', choice, true, used)

it('Affrancata e alias concessi solo alla comunità ufficiale', () => {
  expect(fearConversionOptions([actor({ community: 'Freeborne' })], 'a').map((o) => o.choice)).toEqual([freed])
  const p = actor(), h = heritageOf(p); h.community.mode = 'custom'
  expect(fearConversionOptions([{ ...p, heritage: h }], 'a')).toEqual([])
})
it('Aura richiede il primo privilegio del retaggio misto, non soltanto il nome', () => {
  const p = owner(), h = heritageOf(p)
  h.ancestry = { ...h.ancestry, mode: 'mixed', ancestries: ['Umano', 'Aetheris'], firstFrom: 'Umano', secondFrom: 'Aetheris' }
  expect(fearConversionOptions([actor(), { ...p, heritage: h }], 'a').map((o) => o.choice)).toEqual([freed])
  h.ancestry.firstFrom = 'Aetheris'; h.ancestry.secondFrom = 'Umano'
  expect(fearConversionOptions([actor(), { ...p, heritage: h }], 'a').map((o) => o.choice)).toContainEqual(blessed)
  h.ancestry.mode = 'custom'
  expect(fearConversionOptions([actor(), { ...p, heritage: h }], 'a').map((o) => o.choice)).not.toContainEqual(blessed)
})
it('niente Aura su sé, da assenti o fonti incapaci; anche l’attore deve poter agire', () => {
  expect(fearConversionOptions([owner({ id: 'a' })], 'a')).toEqual([])
  for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }]) {
    expect(fearConversionOptions([actor(), owner(patch)], 'a').map((o) => o.choice)).not.toContainEqual(blessed)
    expect(fearConversionOptions([actor(patch), owner()], 'a')).toEqual([])
  }
  expect(fearConversionProblem([actor()], 'a', blessed, true)).toBeTruthy()
})
it('conferma obbligatoria e scelta nulla senza attivazioni implicite', () => {
  const party = [actor(), owner()]
  expect(fearConversionProblem(party, 'a', freed, false)).toBeTruthy()
  expect(fearConversionProblem(party, 'a', null, false)).toBeNull()
  expect(consumeFearConversion(party, party, 'a', blessed, false, true).pcs).toBeUndefined()
  expect(party.every((p) => !p.resources)).toBe(true)
})
it('solo la fonte scelta spende l’uso: nessun costo o recupero sulle altre schede', () => {
  const party = [actor(), owner(), owner({ id: 'c' })], absent = actor({ id: 'absent', hope: 5 })
  const full = [...party, absent]
  const out = consumeFearConversion(full, party, 'a', blessed, true, true).pcs!
  expect(out[0]).toBe(party[0]); expect(out[2]).toBe(party[2]); expect(out[3]).toBe(absent)
  expect(out[1]).toMatchObject({ hope: 2, stressMarked: 0, resources: [{ id: 'hf:blessed-aura', current: 0, max: 1, refresh: 'longRest' }] })
  expect(consumeFearConversion(out, out.slice(0, 3), 'a', blessed, true, true).pcs).toBeUndefined()
})
it('Senza Vincoli si ricarica per sessione, non al riposo o al cambio scena', () => {
  const spent = consume([actor()]).pcs![0]
  expect(spent.resources?.[0]).toMatchObject({ id: 'hf:freeborne-hope', current: 0, refresh: 'session' })
  for (const event of ['shortRest', 'longRest', 'scene'] as const) expect(consume([applyPcEvent(spent, event)]).pcs).toBeUndefined()
  expect(consume([applyPcEvent(spent, 'session')]).pcs).toBeDefined()
})
it('Aura si ricarica al lungo, non al breve o alla nuova sessione', () => {
  const party = consume([actor(), owner()], blessed).pcs!
  for (const event of ['shortRest', 'session', 'scene'] as const) expect(consume([party[0], applyPcEvent(party[1], event)], blessed).pcs).toBeUndefined()
  expect(consume([party[0], applyPcEvent(party[1], 'longRest')], blessed).pcs).toBeDefined()
})
it('Speranza naturale o critico non consumano la scelta condizionale', () => {
  for (const [hope, fear] of [[11, 1], [6, 6]]) {
    const party = [actor(), owner()]
    const roll = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, table: { hope, fear } })
    const final = finishTacticRoll(party[0], NO_TACTICS, null, roll, 'r', false, undefined, true)
    expect(final.hopeConverted).toBe(false)
    expect(consume(party, blessed, final.hopeConverted).pcs).toBe(party)
  }
})
it('la reazione può convertire ma non assegna premi ordinari né costo del Lupo', () => {
  const p = actor({ hf: { transformation: 'werewolf', wolfForm: true } })
  const roll = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 1, fear: 9 } })
  const final = finishTacticRoll(p, NO_TACTICS, null, roll, 'r', true, undefined, true)
  const actions = { markPc: vi.fn(), changeFear: vi.fn() }
  applyRollResources(p, final.roll, true, actions)
  expect(actions.markPc).not.toHaveBeenCalled(); expect(actions.changeFear).not.toHaveBeenCalled()
  expect(consume([p], freed, final.hopeConverted).pcs?.[0].resources?.[0].current).toBe(0)
})
it('l’azione convertita assegna un premio e il costo del Lupo, senza Paura', () => {
  const p = actor({ hf: { transformation: 'werewolf', wolfForm: true } })
  const roll = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 1, fear: 9 } })
  const final = finishTacticRoll(p, NO_TACTICS, null, roll, 'r', false, undefined, true)
  const actions = { markPc: vi.fn(), changeFear: vi.fn() }
  applyRollResources(p, final.roll, false, actions)
  expect(actions.markPc.mock.calls).toEqual([['a', 'hope', 1, 'tiro con Speranza'], ['a', 'stress', 1, 'Forma di Lupo: tiro con Speranza']])
  expect(actions.changeFear).not.toHaveBeenCalled()
})
it('una riserva duplicata o malformata non concede un altro utilizzo', () => {
  const spent = consume([actor()]).pcs![0], r = spent.resources![0]
  for (const resources of [[{ ...r, current: NaN }], [{ ...r, current: 2 }], [{ ...r, current: 1, max: 2 }], [{ ...r, current: 1 }, { ...r, current: 1 }]]) expect(consume([{ ...spent, resources }]).pcs).toBeUndefined()
})
