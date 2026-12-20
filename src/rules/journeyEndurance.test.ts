import { describe, expect, it, vi } from 'vitest'
import { enduranceHex } from './hopeFear.ts'
import { resolveEnduranceTravel } from './journeyEndurance.ts'
import { newPc } from '../store/core.ts'
import { newCompanion } from './companion.ts'
import { emptyCampaign } from './campaign.ts'
import { conditionsOf } from './effects.ts'
import type { Campaign, CampaignTracker, PC } from '../types.ts'

describe('Resistenza: Dado Speranza scelto e valori fisici', () => {
  it('usa il d20 scelto, non un d12 implicito', () => {
    const result = enduranceHex({ a: 6 }, ['a'], () => 0.65, { a: { sides: 20 } })
    expect(result.rolls.a).toBe(14)
    expect(result.values.a).toBe(5)
  })
  it('conserva il dado fisico senza tirare nuovamente', () => {
    const rng = vi.fn(() => 0)
    const result = enduranceHex({ a: 6 }, ['a'], rng, { a: { sides: 12, value: 10 } })
    expect(result.rolls.a).toBe(10)
    expect(result.stress).toEqual([])
    expect(rng).not.toHaveBeenCalled()
  })
  it('rifiuta tutto prima del RNG se un dado fisico è fuori facce', () => {
    const rng = vi.fn(() => 0)
    const result = enduranceHex({ a: 6, b: 6 }, ['a', 'b'], rng, { b: { sides: 12, value: 13 } })
    expect(result.problem).toBeTruthy()
    expect(result.rolls).toEqual({})
    expect(rng).not.toHaveBeenCalled()
  })
})

const pc = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Eroe inventato ${id}`, ...patch })
const tracker = (values: Record<string, number> = {}): CampaignTracker => ({ id: 'e', name: 'Viaggio originale', perPc: true, rule: 'endurance', value: 0, pcValues: values, min: 0, max: 6, note: '', sessionReset: 'none' })
const campaign: Campaign = { ...emptyCampaign(), adventures: [{ adventureId: 'adv', title: 'Prova originale', status: 'active', pcIds: ['a', 'b'], currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }] }
const request = (dice = { a: { sides: 12 as 12 | 20, value: 10 } }) => ({ confirmed: true, dice })
describe('conseguenze della Resistenza sul gruppo effettivo', () => {
  it('il d20 è facoltativo e richiede stadio e PF effettivi', () => {
    const a = pc('a', { classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'specialization', hpMarked: 4 }), rng = vi.fn()
    expect(resolveEnduranceTravel([a], campaign, tracker(), request({ a: { sides: 20, value: 17 } }), 'event', rng).tracker?.pcValues.a).toBe(5)
    for (const changed of [{ ...a, hpMarked: 3 }, { ...a, subclassStage: 'foundation' as const }]) expect(resolveEnduranceTravel([changed], campaign, tracker(), request({ a: { sides: 20, value: 17 } }), 'event', rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('non tocca PG fuori gruppo o esauriti e conserva le cause indipendenti', () => {
    const a = pc('a', { conditions: ['vulnerable'] }), b = pc('b'), outside = pc('outside')
    const r = resolveEnduranceTravel([a, b, outside], campaign, tracker({ a: 1, b: 0, outside: 4 }), request(), 'event')
    expect(r.tracker?.pcValues).toEqual({ a: 0, b: 0, outside: 4 })
    expect(r.pcs?.[1]).toBe(b); expect(r.pcs?.[2]).toBe(outside)
    expect(r.pcs?.[0].conditions).toEqual(['vulnerable'])
    expect(r.pcs?.[0].effects?.find((e) => e.id === 'journey-endurance')?.expires).toBe('shortRest')
    expect(conditionsOf(r.pcs![0])).toContain('vulnerable')
  })
  it('Stress pieno trabocca in un PF, termina la forma e rende disponibile Legame', () => {
    const a = pc('a', { classId: 'ranger', subclass: 'Ferale', hpMarked: 5, stressMarked: 7, stressMax: 7, companion: { ...newCompanion(), upgrades: ['bonded'] } })
    const r = resolveEnduranceTravel([a], campaign, tracker(), request({ a: { sides: 12, value: 1 } }), 'event')
    expect(r.pcs?.[0]).toMatchObject({ hpMarked: 6, stressMarked: 7, beastform: null, classState: { companionBond: { id: 'endurance:event:a', used: false } } })
    expect(r.notes?.join(' ')).toContain('ultimo PF')
  })
  it('l’ultimo Stress in Lupo provoca Furia ma il dado Speranza non assegna premi', () => {
    const a = pc('a', { stressMarked: 6, stressMax: 7, hope: 2, hf: { transformation: 'werewolf', wolfForm: true } })
    const r = resolveEnduranceTravel([a], campaign, tracker(), request({ a: { sides: 12, value: 1 } }), 'event', () => 0)
    expect(r.pcs?.[0]).toMatchObject({ stressMarked: 7, hope: 2, hf: { wolfForm: false } })
    expect(r.notes?.join(' ')).toContain('Furia Ululante')
    // Un risultato alto riduce solo il conto: non è un tiro azione con Speranza.
    expect(resolveEnduranceTravel([a], campaign, tracker(), request(), 'other').pcs?.[0]).toEqual(a)
  })
  it('un valore corrotto o un risultato mancante blocca l’intero gruppo prima dei dadi', () => {
    const rng = vi.fn()
    for (const values of [{ a: -1 }, { a: 7 }, { a: 1.5 }]) expect(resolveEnduranceTravel([pc('a'), pc('b')], campaign, tracker(values), request(), 'event', rng).pcs).toBeUndefined()
    expect(resolveEnduranceTravel([pc('a'), pc('b')], campaign, tracker(), request(), 'event', rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
})
