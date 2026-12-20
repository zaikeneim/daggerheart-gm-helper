import { describe, expect, it } from 'vitest'
import type { CampaignTracker } from '../types.ts'
import { colossusTrackers, isSaturated, kudamatEmerges, kudamatThresholds, markHuntRest, resolveAccumulation } from './colossus.ts'

const tracker = (over: Partial<CampaignTracker> & { name: string }): CampaignTracker => ({ id: over.name, perPc: false, value: 0, pcValues: {}, min: 0, max: null, sessionReset: 'none', note: '', ...over })
const power = (value = 0) => tracker({ name: 'Potere di Kudamat', value, max: 100 })
const accumulation = (value = 1, max: number | null = 6) => tracker({ name: 'Indicatore di Accumulo', value, min: 1, max })

describe('Risveglio di Kudamat', () => {
  it('trova i tracciati creati dal modello', () => {
    const found = colossusTrackers([tracker({ name: 'Altro' }), power(), accumulation()])
    expect(found.power?.name).toBe('Potere di Kudamat')
    expect(found.accumulation?.name).toBe('Indicatore di Accumulo')
  })

  it('riposi in caccia: breve +1, lungo +2, mai oltre le caselle; nell’intermezzo niente', () => {
    expect(markHuntRest(accumulation(1), 'hunt', 'short').tracker?.value).toBe(2)
    expect(markHuntRest(accumulation(5), 'hunt', 'long').tracker?.value).toBe(6)
    expect(markHuntRest(accumulation(1), 'interlude', 'long').problem).toMatch(/caccia/)
    expect(markHuntRest(accumulation(6), 'hunt', 'short').problem).toMatch(/saturo/)
    expect(isSaturated(accumulation(6))).toBe(true)
    // senza il numero di caselle del manuale l'indicatore non si satura da solo
    expect(isSaturated(accumulation(9, null))).toBe(false)
  })

  it('tanti d12 quante caselle, il più alto al Potere, indicatore a 1', () => {
    const r = resolveAccumulation(power(40), accumulation(3), [4, 11, 7])
    expect(r).toMatchObject({ gained: 11, dice: [4, 11, 7] })
    expect(r.power?.value).toBe(51)
    expect(r.accumulation?.value).toBe(1)
    expect(resolveAccumulation(power(95), accumulation(2), [12, 3]).power?.value).toBe(100)
    expect(resolveAccumulation(power(), accumulation(3), [4, 4]).problem).toMatch(/3 risultati/)
    expect(resolveAccumulation(power(), accumulation(1), [13]).problem).toBeTruthy()
    const app = resolveAccumulation(power(), accumulation(2), undefined, () => 0.99)
    expect(app.dice).toEqual([12, 12])
  })

  it('emersione e soglie di Kudamat', () => {
    expect(kudamatEmerges(99, 8)).toBe(false)
    expect(kudamatEmerges(100, 3)).toBe(true)
    expect(kudamatEmerges(20, 9)).toBe(true)
    expect(kudamatThresholds(77)).toEqual({ major: 39, severe: 77 })
  })
})
