import { describe, expect, it } from 'vitest'
import type { Campaign, CampaignTracker, PC } from '../types.ts'
import { emptyCampaign, FRAME_PRESETS } from './campaign.ts'
import { resolveWitheringBody, type WitheringBodyRecord } from './witheringBody.ts'

const pc = (patch: Partial<Pick<PC, 'id' | 'name' | 'dead'>> = {}) => ({ id: 'pc', name: 'Viandante inventato', dead: true, ...patch })
const campaign = (tokens = 0): Campaign => ({ ...emptyCampaign(), frame: { id: 'the-witherwild', name: 'Campagna inventata', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'custom' }, trackers: [{ ...FRAME_PRESETS['the-witherwild'].trackers[0], id: 'withering', pcValues: { pc: tokens, other: 3 } }] })
const record = (patch: Partial<WitheringBodyRecord> = {}): WitheringBodyRecord => ({ pcId: 'pc', tokensAtDeath: 2, permanent: true, ...patch })

describe('corpo reclamato dalla Selva Avvizzente', () => {
  it('registra soltanto una morte effettiva con gettoni positivi senza cambiare PC o risorse', () => {
    const p = pc(), c = campaign(2), before = structuredClone([p, c])
    const result = resolveWitheringBody(p, c)
    expect(result.record).toEqual(record())
    expect(result.note).toContain('per sempre')
    expect([p, c]).toEqual(before)
    expect(resolveWitheringBody(pc({ dead: false }), c)).toEqual({})
    const dying = { ...pc({ dead: false }), hpMax: 6, hpMarked: 6, unconscious: true }
    expect(resolveWitheringBody(dying, c)).toEqual({})
    expect(resolveWitheringBody(p, campaign(0))).toEqual({})
  })

  it.each(['the-witherwild', 'la-selva-avvizzente', 'imp-frame-la-selva-avvizzente'])('riconosce il modello %s dall’identità, senza inferirlo dal nome', (id) => {
    const c = campaign(1)
    expect(resolveWitheringBody(pc(), { ...c, frame: { ...c.frame!, id } }).record?.tokensAtDeath).toBe(1)
    expect(resolveWitheringBody(pc(), { ...c, frame: { ...c.frame!, id: 'other', name: 'La Selva Avvizzente' } })).toEqual({})
  })

  it('un valore assente del PG vale zero, senza prendere i gettoni di altri PG', () => {
    const c = campaign()
    c.trackers[0].pcValues = { other: 10 }
    expect(resolveWitheringBody(pc(), c)).toEqual({})
  })

  it('mantiene la perdita registrata dopo azzeramenti, cambio modello o correzione dello stato vivo', () => {
    const previous = record(), c = campaign(0), before = structuredClone(previous)
    expect(resolveWitheringBody(pc(), c, previous)).toEqual({ record: previous })
    expect(resolveWitheringBody(pc(), emptyCampaign(), previous).record).toBe(previous)
    expect(resolveWitheringBody(pc({ dead: false }), emptyCampaign(), previous).record).toBe(previous)
    expect(previous).toEqual(before)
    expect(resolveWitheringBody(pc(), c, previous).note).toBeUndefined()
  })

  it('non impone un tetto al numero dei gettoni rappresentabili', () => {
    expect(resolveWitheringBody(pc(), campaign(Number.MAX_SAFE_INTEGER)).record?.tokensAtDeath).toBe(Number.MAX_SAFE_INTEGER)
  })

  it.each([null, undefined, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('non tratta un valore presente invalido come zero: %s', (tokens) => {
    const c = campaign()
    c.trackers[0].pcValues = { pc: tokens } as unknown as Record<string, number>
    const result = resolveWitheringBody(pc(), c)
    expect(result.record).toBeUndefined()
    expect(result.problem).toBeTruthy()
  })

  it('rifiuta conti mancanti, duplicati o modificati senza dichiarare salvo il corpo', () => {
    const c = campaign(2), tracker = c.trackers[0]
    for (const trackers of [[], [tracker, { ...tracker, id: 'duplicate' }], [{ ...tracker, max: 20 }], [{ ...tracker, sessionReset: 'clear' }], [{ ...tracker, pcValues: null }], [null]]) {
      const result = resolveWitheringBody(pc(), { ...c, trackers: trackers as unknown as CampaignTracker[] })
      expect(result.record).toBeUndefined()
      expect(result.problem).toBeTruthy()
    }
  })

  it.each([null, { pcId: 'other', tokensAtDeath: 2, permanent: true }, { pcId: 'pc', tokensAtDeath: 0, permanent: true }, { pcId: 'pc', tokensAtDeath: 2, permanent: false }])('rifiuta una registrazione precedente incoerente: %j', (previous) => {
    expect(resolveWitheringBody(pc(), campaign(1), previous as unknown as WitheringBodyRecord).problem).toBeTruthy()
  })

  it('rifiuta identità, stato di morte e contesto campagna non validi', () => {
    expect(resolveWitheringBody(pc({ id: '' }), campaign(1)).problem).toBeTruthy()
    expect(resolveWitheringBody(pc({ dead: null as unknown as boolean }), campaign(1)).problem).toBeTruthy()
    expect(resolveWitheringBody(null as unknown as PC, campaign(1)).problem).toBeTruthy()
    expect(resolveWitheringBody(pc(), null as unknown as Campaign).problem).toBeTruthy()
    expect(resolveWitheringBody(pc(), { ...campaign(), frame: undefined } as unknown as Campaign).problem).toBeTruthy()
    expect(resolveWitheringBody(pc(), { ...campaign(), trackers: null } as unknown as Campaign).problem).toBeTruthy()
    expect(resolveWitheringBody(pc(), emptyCampaign())).toEqual({})
  })
})
