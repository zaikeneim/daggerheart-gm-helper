import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, Countdown, PC } from '../types.ts'
import { resolveCurse, type CurseRequest } from './andaluriaCurses.ts'
import { lycanthropyCountdown } from './lycanthropy.ts'

/** Vampiro, lupo mannaro e PG inventati; solo i titoli delle caratteristiche vengono dal manuale. */
const armor = { id: 'arm', name: 'Armatura inventata', source: 'custom' as const, tier: 1 as const, baseScore: 3, baseMajor: 6, baseSevere: 12, feature: '' }
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Eroe inventato', coreRules: 'manual', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 1, armor, armorMarked: 0, effects: [], ...patch })
const fight = (feature: string, tier = 2): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: [{ id: 'e', label: 'Nobile inventato', template: { ...blankAdversary(), tier: tier as 1, hp: 8, stress: 4, difficulty: 14, major: 8, severe: 15, features: [{ name: feature, kind: 'Action', text: 'Testo inventato.' }] }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] })
const curse = (patch: Partial<CurseRequest> & Pick<CurseRequest, 'kind'>): CurseRequest => ({ id: 'k1', enemyId: 'e', pcId: 'p', confirmed: true, consent: false, hit: true, useArmor: false, ...patch })

describe('Maledizione del Vampiro', () => {
  it('colpo mancato: nessuna Paura e nessuna conseguenza', () => {
    expect(resolveCurse([hero()], fight('Maledizione del Vampiro'), [], 3, curse({ kind: 'vampire', hit: false })).problem).toContain('fallito')
  })
  it('il d6 uguale a un dado del danno: tutto lo Stress e trasformazione; altrimenti solo il danno', () => {
    const turned = resolveCurse([hero()], fight('Maledizione del Vampiro'), [], 3, curse({ kind: 'vampire', values: [4, 2], d6: 2 }))
    expect(turned.fearDelta).toBe(-1)
    expect(turned.pcs?.[0]).toMatchObject({ stressMarked: 6, hf: { transformation: 'vampire' } })
    const plain = resolveCurse([hero()], fight('Maledizione del Vampiro'), [], 3, curse({ kind: 'vampire', values: [4, 2], d6: 5 }))
    expect(plain.pcs?.[0].hf?.transformation ?? null).toBeNull(); expect(plain.pcs?.[0].hpMarked).toBe(1)
  })
  it('consenso esplicito: successo automatico e trasformazione senza d6', () => {
    const done = resolveCurse([hero()], fight('Maledizione del Vampiro'), [], 3, curse({ kind: 'vampire', consent: true, hit: false, values: [1, 1] }))
    expect(done.pcs?.[0]).toMatchObject({ stressMarked: 6, hf: { transformation: 'vampire' } })
  })
})

describe('Maledizione del Lupo', () => {
  it('danno Maggiore: avvia il conto della licantropia; danno ridotto dall’Armatura sotto Maggiore: nessun conto', () => {
    const major = resolveCurse([hero()], fight('Maledizione del Lupo'), [], 3, curse({ kind: 'wolf', values: [5, 4] }))
    expect(major.pcs?.[0].hpMarked).toBe(2); expect(major.countdowns?.[0]).toMatchObject({ current: 6, lycanthropyOwnerId: 'p' })
    const reduced = resolveCurse([hero()], fight('Maledizione del Lupo'), [], 3, curse({ kind: 'wolf', values: [5, 4], useArmor: true }))
    expect(reduced.pcs?.[0]).toMatchObject({ hpMarked: 1, armorMarked: 1 }); expect(reduced.countdowns).toBeUndefined()
  })
  it('conto già attivo: nessun secondo conto; consenso: conto anche con danno minimo', () => {
    const existing: Countdown = { ...lycanthropyCountdown(hero()), id: 'old', triggeredTimes: 0 }
    const again = resolveCurse([hero()], fight('Maledizione del Lupo'), [existing], 3, curse({ kind: 'wolf', values: [10, 10] }))
    expect(again.countdowns).toBeUndefined(); expect(again.note).toContain('già attivo')
    const consent = resolveCurse([hero()], fight('Maledizione del Lupo'), [], 3, curse({ kind: 'wolf', consent: true, hit: false, values: [1, 1] }))
    expect(consent.countdowns).toHaveLength(1)
  })
  it('senza Paura, senza conferma o con dadi non validi non cambia nulla', () => {
    expect(resolveCurse([hero()], fight('Maledizione del Lupo'), [], 0, curse({ kind: 'wolf' })).problem).toContain('Paura')
    expect(resolveCurse([hero()], fight('Maledizione del Lupo'), [], 3, curse({ kind: 'wolf', confirmed: false })).pcs).toBeUndefined()
    expect(resolveCurse([hero()], fight('Maledizione del Lupo'), [], 3, curse({ kind: 'wolf', values: [21, 1] })).pcs).toBeUndefined()
    expect(resolveCurse([hero()], fight('Maledizione del Vampiro'), [], 3, curse({ kind: 'wolf' })).pcs).toBeUndefined()
  })
})
