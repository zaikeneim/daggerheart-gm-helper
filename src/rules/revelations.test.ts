import { expect, it, vi } from 'vitest'
import type { Campaign } from '../types.ts'
import { emptyCampaign } from './campaign.ts'
import { revelationsAvailable, revelationsProblem, resolveRevelations, type RevelationsRequest, type RevelationsState } from './revelations.ts'

const campaign = (revelations?: RevelationsState): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Modello inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }, ...(revelations ? { revelations } : {}) })
const reading = (): RevelationsState => ({ version: 1, revision: 1, dice: [3, 3, 1, 6, 2], assignments: null, outcomes: ['', '', '', '', ''], reason: '' })
const assign = (patch: Partial<Extract<RevelationsRequest, { mode: 'assign' }>> = {}): RevelationsRequest => ({ mode: 'assign', confirmed: true, assignments: [2, 4, 1, 0, 3], outcomes: ['Segreto inventato', 'Alleato inventato', 'Oggetto inventato', 'Arma inventata', 'Luogo inventato'], ...patch })

it.each(['reign-of-the-weredragon', 'imp-frame-il-regno-del-drago-mannaro', 'imp~hope-fear~frame-il-regno-del-drago-mannaro'])('riconosce il modello per ID canonico o italiano: %s', (id) => {
  const c = campaign(); c.frame!.id = id
  expect(revelationsAvailable(c)).toBe(true)
})
it('il solo nome non attiva il modulo; senza modello o conferma nessun dado', () => {
  const rng = vi.fn(() => 0), c = campaign(); c.frame!.id = 'homebrew-invented'; c.frame!.name = 'Il Regno del Drago Mannaro'
  expect(resolveRevelations(c, { mode: 'roll', confirmed: true }, rng).problem).toBeTruthy()
  expect(resolveRevelations(campaign(), { mode: 'roll', confirmed: false }, rng).problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
})
it('cinque dadi esatti e risultati conservati senza assegnazioni implicite o mutazioni', () => {
  const rng = vi.fn(() => 0.99), c = campaign(), before = structuredClone(c)
  const result = resolveRevelations(c, { mode: 'roll', confirmed: true }, rng)
  expect(result.state).toEqual({ ...reading(), dice: [6, 6, 6, 6, 6] })
  expect(rng).toHaveBeenCalledTimes(5)
  expect(c).toEqual(before)
})
it.each([[], [1, 2, 3, 4], [1, 2, 3, 4, 5, 6], [0, 2, 3, 4, 5], [7, 2, 3, 4, 5], [1.5, 2, 3, 4, 5], [NaN, 2, 3, 4, 5]].map((table) => ({ table })))('dadi fisici non validi rifiutati prima del RNG: $table', ({ table }) => {
  const rng = vi.fn(() => 0)
  expect(resolveRevelations(campaign(), { mode: 'roll', confirmed: true, table }, rng).problem).toContain('cinque d6')
  expect(rng).not.toHaveBeenCalled()
})
it('due 3 sono dadi diversi: tutti i dadi usati una volta anche nella stessa riga', () => {
  const c = campaign(reading()), before = structuredClone(c), rng = vi.fn(() => 0)
  const result = resolveRevelations(c, assign(), rng)
  expect(result.state).toMatchObject({ revision: 2, dice: [3, 3, 1, 6, 2], assignments: [2, 4, 1, 0, 3] })
  expect(result.state!.assignments!.map((i) => result.state!.dice[i])).toEqual([1, 2, 3, 3, 6])
  expect(revelationsProblem(result.state)).toBeNull()
  expect(rng).not.toHaveBeenCalled(); expect(c).toEqual(before)
})
it.each([[0, 0, 1, 2, 3], [-1, 1, 2, 3, 4], [0, 1, 2, 3, 5], [0, 1, 2, 3], [0, 1, 2, 3, 4.5]].map((assignments) => ({ assignments })))('assegnazioni incomplete o con dado ripetuto respinte: $assignments', ({ assignments }) => {
  expect(resolveRevelations(campaign(reading()), assign({ assignments })).problem).toContain('ciascuno')
})
it('esiti completi e brevi, senza inventare quelli del manuale', () => {
  expect(resolveRevelations(campaign(reading()), assign({ outcomes: ['a', 'b', 'c', '', 'e'] })).problem).toContain('ogni colonna')
  expect(resolveRevelations(campaign(reading()), assign({ outcomes: Array(5).fill('x'.repeat(1001)) })).problem).toContain('1000')
  expect(resolveRevelations(campaign(), assign()).problem).toContain('prima')
})
it('rettifica con motivo senza altri dadi, stessa assegnazione non viene registrata due volte', () => {
  const state = resolveRevelations(campaign(reading()), assign()).state!, c = campaign(state), rng = vi.fn(() => 0)
  expect(resolveRevelations(c, assign({ outcomes: ['Altro segreto', ...state.outcomes.slice(1)] })).problem).toContain('motivazione')
  expect(resolveRevelations(c, assign({ reason: 'Correzione del tavolo' })).problem).toContain('già conservati')
  const corrected = resolveRevelations(c, assign({ outcomes: ['Altro segreto', ...state.outcomes.slice(1)], reason: 'Elemento creato dai giocatori' }), rng)
  expect(corrected.state).toMatchObject({ revision: 3, reason: 'Elemento creato dai giocatori', dice: state.dice })
  expect(rng).not.toHaveBeenCalled()
})
it('una nuova lettura richiede un motivo e sostituisce esplicitamente assegnazioni ed esiti', () => {
  const state = resolveRevelations(campaign(reading()), assign()).state!, c = campaign(state), rng = vi.fn(() => 0)
  expect(resolveRevelations(c, { mode: 'roll', confirmed: true }, rng).problem).toContain('sostituisce')
  expect(rng).not.toHaveBeenCalled()
  const result = resolveRevelations(c, { mode: 'roll', confirmed: true, reason: 'Nuova sessione zero', table: [1, 1, 1, 1, 1] }, rng)
  expect(result.state).toEqual({ ...reading(), revision: 3, dice: [1, 1, 1, 1, 1], reason: 'Nuova sessione zero' })
})
it.each([null, {}, { ...reading(), version: 2 }, { ...reading(), assignments: [0, 0, 0, 0, 0] }, { ...reading(), dice: [8, 1, 2, 3, 4] }, { ...reading(), outcomes: ['privato', '', '', '', ''] }, { ...reading(), reason: null }])('stato importato incoerente non viene normalizzato o sovrascritto: %j', (value) => {
  expect(revelationsProblem(value)).toBeTruthy()
  const rng = vi.fn(() => 0), c = { ...campaign(), revelations: value } as Campaign
  expect(resolveRevelations(c, { mode: 'roll', confirmed: true, reason: 'Non cancellare' }, rng).problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
})
