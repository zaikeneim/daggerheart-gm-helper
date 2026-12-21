import { describe, expect, it } from 'vitest'
import type { CampaignTracker } from '../types.ts'
import { FRAME_PRESETS, formatTableEntries, parseTableEntries, presetFor, relationKey, resetPcTokens, rollOnTable, trackerValue } from './campaign.ts'

const tracker = (over: Partial<CampaignTracker>): CampaignTracker => ({
  id: 't',
  name: 'T',
  perPc: false,
  value: 0,
  pcValues: {},
  min: 0,
  max: null,
  sessionReset: 'none',
  note: '',
  ...over,
})

describe('strumenti di campagna', () => {
  it('tabelle: lettura e scrittura con effetti', () => {
    const entries = parseTableEntries('1-2: Arriva un mostro\n3–5: Qualcosa si muove [+2 Paura]\n12: Un buon presagio [+1 Speranza a ogni PG]\nriga senza numero')
    expect(entries).toEqual([
      { from: 1, to: 2, text: 'Arriva un mostro' },
      { from: 3, to: 5, text: 'Qualcosa si muove', fear: 2 },
      { from: 12, to: 12, text: 'Un buon presagio', hopeEach: 1 },
    ])
    expect(parseTableEntries(formatTableEntries(entries))).toEqual(entries)
  })

  it('tabelle: effetti scritti con l’app in inglese', () => {
    expect(parseTableEntries('1: A storm [+2 Fear]\n2: Good omen [+1 Hope to each PC]')).toEqual([
      { from: 1, to: 1, text: 'A storm', fear: 2 },
      { from: 2, to: 2, text: 'Good omen', hopeEach: 1 },
    ])
  })

  it('tiro sulla tabella', () => {
    const table = { id: 'x', name: 'X', die: 12, afterRest: false, note: '', entries: parseTableEntries('1-6: basso\n7-12: alto') }
    expect(rollOnTable(table, () => 0.99).entry?.text).toBe('alto')
    expect(rollOnTable(table, () => 0).roll).toBe(1)
  })

  it('tracciati con minimo e massimo', () => {
    expect(trackerValue(tracker({ value: 99, max: 100 }), 5)).toBe(100)
    expect(trackerValue(tracker({ value: 1, min: 1 }), -3)).toBe(1)
    expect(trackerValue(tracker({ value: 5 }), 10)).toBe(15)
  })

  it('segnalini per PG convertiti in Paura a inizio sessione', () => {
    const { trackers, fearGain } = resetPcTokens([
      tracker({ perPc: true, sessionReset: 'clearToFear', pcValues: { a: 2, b: 1 } }),
      tracker({ id: 'k', perPc: true, sessionReset: 'none', pcValues: { a: 3 } }),
    ])
    expect(fearGain).toBe(3)
    expect(trackers[0].pcValues).toEqual({})
    expect(trackers[1].pcValues).toEqual({ a: 3 })
  })

  it('chiave delle relazioni simmetrica', () => {
    expect(relationKey('b', 'a')).toBe(relationKey('a', 'b'))
  })

  it('preset trovati dall\'id del frame importato', () => {
    expect(presetFor('imp-frame-the-witherwild')).toBe(FRAME_PRESETS['the-witherwild'])
    expect(presetFor('frame-custom-123')).toBeUndefined()
    expect(FRAME_PRESETS['five-banners-burning'].countdowns).toHaveLength(5)
    const umbra = FRAME_PRESETS['the-age-of-umbra'].tables[0]
    // la tabella copre tutti i risultati del d12
    for (let r = 1; r <= 12; r++) expect(umbra.entries.some((e) => r >= e.from && r <= e.to)).toBe(true)
  })
})
