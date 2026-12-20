import { describe, expect, it } from 'vitest'
import { parseFeatures, parseLooseAdversary, parseLooseEnvironment, parseTierHeader } from './looseStatBlock.ts'

// Schede inventate per i test: imitano i formati delle avventure, nessun testo pubblicato.

describe('intestazione con Tier', () => {
  it('riconosce tier e tipi composti', () => {
    expect(parseTierHeader('Tier 3 Social / Support')).toEqual({ tier: 3, words: ['social', 'support'] })
    expect(parseTierHeader('Tier 2 Social, Difficulty 14').words[0]).toBe('social')
    expect(parseTierHeader('Il ponte di corda').tier).toBeNull()
  })
})

describe('avversario su una riga, termini misti', () => {
  const body = [
    'Motivi: sorvegliare il guado, trascinare sott’acqua. Difficulty 14 | Thresholds 9/17 | HP 5 | Stress 3. ATK +2 | Artiglio di fango: Very Close | 2d8+3 physical.',
    'Presa viscida, Action: marca 1 Stress per rendere un bersaglio entro Melee Restrained.',
    'Richiamo del fiume, Reaction: quando subisce danni Severi, spendi 1 Fear per ritirarsi nell’acqua.',
  ].join('\n')

  it('estrae statistiche, attacco e capacità', () => {
    const r = parseLooseAdversary({ id: 'a1', name: 'Custode del Guado', header: 'Tier 2 Bruiser', body })
    expect(r.confidence).toBe('high')
    expect(r.missing).toEqual([])
    expect(r.template).toMatchObject({
      tier: 2,
      type: 'Bruiser',
      motives: 'sorvegliare il guado, trascinare sott’acqua',
      difficulty: 14,
      major: 9,
      severe: 17,
      hp: 5,
      stress: 3,
      atk: 2,
      attackName: 'Artiglio di fango',
      range: 'Very Close',
      damage: '2d8+3',
      damageType: 'phy',
      source: 'custom',
    })
    expect(r.template.features.map((f) => [f.name, f.kind])).toEqual([
      ['Presa viscida', 'Action'],
      ['Richiamo del fiume', 'Reaction'],
    ])
    expect(r.template.features[1].fearCost).toBe(1)
  })
})

describe('avversario a righe (stile quickstart)', () => {
  const body = [
    'Sling: Far - 1d6+2 phy',
    'ATK: +1',
    'Difficulty: 12',
    'Thresholds: 5/10',
    'HP: 3',
    'Stress: 2',
    'FEATURES',
    'Scatter - Reaction: When hit, the Pebble Imp moves anywhere within Close range.',
    'Pebble Imp #1',
    'HP: O O O Stress: O O',
  ].join('\n')

  it('ignora le caselle di tracciamento e le copie numerate', () => {
    const r = parseLooseAdversary({ id: 'a2', name: 'Pebble Imp', header: 'Tier 1 Ranged', body })
    expect(r.template).toMatchObject({ type: 'Ranged', attackName: 'Sling', range: 'Far', damage: '1d6+2', hp: 3, stress: 2, atk: 1 })
    expect(r.template.features).toHaveLength(1)
    expect(r.template.features[0].text).not.toMatch(/Pebble Imp #1|O O O/)
  })
})

describe('casi limite', () => {
  it('Seguace senza soglie', () => {
    const r = parseLooseAdversary({
      id: 'a3',
      name: 'Lucciola Maligna',
      header: 'Tier 1 Minion',
      body: 'Difficulty 11 | Thresholds — | HP 1 | Stress 1. ATK -1 | Morso di luce: Close | 3 magic.\nMinion (5), Passive: sconfitta da qualunque danno.',
    })
    expect(r.template).toMatchObject({ major: null, severe: null, minionThreshold: 5, damageType: 'mag', atk: -1, damage: '3' })
    expect(r.missing).toEqual([])
  })

  it('scheda incompleta → confidenza bassa con i campi mancanti', () => {
    const r = parseLooseAdversary({ id: 'a4', name: 'Ombra', header: 'Tier 2 Skulk', body: 'HP 4 | Stress 2.' })
    expect(r.confidence).toBe('low')
    expect(r.missing).toEqual(expect.arrayContaining(['Difficoltà', 'Attacco', 'Arma', 'Soglie']))
  })

  it('capacità con trattino e in italiano', () => {
    const { features } = parseFeatures('Fiuto — Passiva: sente il sangue.\nAssalto - Azione: spendete una Paura per attaccare due volte.')
    expect(features.map((f) => [f.name, f.kind, f.fearCost])).toEqual([
      ['Fiuto', 'Passive', undefined],
      ['Assalto', 'Action', 1],
    ])
  })
})

describe('ambiente', () => {
  it('impulsi e capacità', () => {
    const r = parseLooseEnvironment({
      id: 'e1',
      name: 'Mercato in tumulto',
      header: 'Tier 2 Social, Difficulty 13',
      body: 'Impulsi: spingere, gridare, cercare un colpevole. La calca, Action: spendi 1 Fear per separare due PG. Voce della folla, Passive: i testimoni mentono per paura.',
    })
    expect(r.template).toMatchObject({ type: 'Social', tier: 2, difficulty: 13, impulses: 'spingere, gridare, cercare un colpevole' })
    expect(r.template.features.map((f) => f.name)).toEqual(['La calca', 'Voce della folla'])
    expect(r.confidence).toBe('high')
  })
})
