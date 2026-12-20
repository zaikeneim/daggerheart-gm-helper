import { describe, expect, it } from 'vitest'
import { blankAdversary } from '../store/factories.ts'
import type { AdversaryTemplate, AdversaryType, Tier } from '../types.ts'
import { IMPROVISED_STATS } from './constants.ts'
import { adversaryFromProposal, adversaryWarnings, averageDamage, isHomebrewAdversary, median, proposeAdversary } from './adversaryBuilder.ts'

// blocchi inventati: servono solo i numeri
let n = 0
const book = (tier: Tier, type: AdversaryType, patch: Partial<AdversaryTemplate> = {}): AdversaryTemplate => ({
  ...blankAdversary(tier, type),
  id: `imp-adv-${++n}`,
  name: `Prova ${n}`,
  source: 'import',
  ...patch,
})

describe('median e averageDamage', () => {
  it('mediana dispari, pari (arrotondata) e vuota', () => {
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 2, 9])).toBe(3)
    expect(median([])).toBeUndefined()
  })
  it('danno medio dei dadi', () => {
    expect(averageDamage('2d8+3')).toBe(12)
    expect(averageDamage('1d12+4')).toBe(10.5)
    expect(averageDamage('3')).toBe(3)
    expect(averageDamage('tanto')).toBeNull()
  })
})

describe('proposeAdversary', () => {
  it('con il compendio vuoto usa la tabella del rango', () => {
    const p = proposeAdversary(2, 'Standard', [])
    expect(p.samples).toBe(0)
    expect(p.difficulty.value).toBe(IMPROVISED_STATS[2].difficulty)
    expect(p.major.value).toBe(IMPROVISED_STATS[2].major)
    expect(p.severe.value).toBe(IMPROVISED_STATS[2].severe)
    expect(p.atk.value).toBe(IMPROVISED_STATS[2].atk)
    expect(p.damage).toEqual({ value: IMPROVISED_STATS[2].damageLow, origin: 'tabella dei valori improvvisati, rango 2, fascia bassa' })
    expect(p.difficulty.origin).toMatch(/tabella/)
  })

  it('i tipi che colpiscono forte prendono la fascia alta, i Tiratori la portata Lontano', () => {
    expect(proposeAdversary(3, 'Bruiser', []).damage.value).toBe(IMPROVISED_STATS[3].damageHigh)
    expect(proposeAdversary(1, 'Ranged', []).range.value).toBe('Far')
  })

  it('con blocchi dello stesso rango e tipo usa la mediana e dice quanti sono', () => {
    const library = [
      book(2, 'Horde', { difficulty: 13, hp: 6, major: 9, severe: 18, atk: 1, damage: '2d6+3', hordePerHp: 2, hordeDamage: '2d4+1', range: 'Melee' }),
      book(2, 'Horde', { difficulty: 15, hp: 8, major: 11, severe: 22, atk: 3, damage: '2d8+4', hordePerHp: 3, hordeDamage: '1d10+2', range: 'Melee' }),
      book(2, 'Horde', { difficulty: 14, hp: 7, major: 10, severe: 20, atk: 2, damage: '2d6+5', hordePerHp: 2, hordeDamage: '2d6', range: 'Close' }),
      // altri rango o tipo, e personalizzati: non contano
      book(1, 'Horde', { difficulty: 30 }),
      book(2, 'Bruiser', { difficulty: 30 }),
      { ...book(2, 'Horde', { difficulty: 30 }), source: 'custom' as const },
    ]
    const p = proposeAdversary(2, 'Horde', library)
    expect(p.samples).toBe(3)
    expect(p.difficulty).toEqual({ value: 14, origin: 'mediana di 3 blocchi del compendio' })
    expect([p.hp.value, p.major.value, p.severe.value, p.atk.value]).toEqual([7, 10, 20, 2])
    // l'espressione mediana per danno medio è una di quelle vere
    expect(p.damage.value).toBe('2d6+5')
    expect(p.range.value).toBe('Melee')
    expect(p.hordePerHp?.value).toBe(2)
    expect(p.hordeDamage?.value).toBe('2d6')
  })

  it('i Seguaci non hanno soglie e Seguace (X) resta da completare senza blocchi', () => {
    const p = proposeAdversary(1, 'Minion', [])
    expect(p.major.value).toBeNull()
    expect(p.severe.value).toBeNull()
    expect(p.hp.value).toBe(1)
    expect(p.minionThreshold?.value).toBeUndefined()
    expect(p.minionThreshold?.origin).toMatch(/da completare/)
    expect(proposeAdversary(1, 'Minion', [book(1, 'Minion', { minionThreshold: 4 })]).minionThreshold?.value).toBe(4)
  })

  it('il blocco proposto conserva nome e ritratto, è homebrew e ai Seguaci aggiunge l’attacco di gruppo', () => {
    const base = { ...blankAdversary(1, 'Minion'), name: 'Sciame di rane', portraitKey: 'portrait:rana' }
    const a = adversaryFromProposal(base, proposeAdversary(1, 'Minion', []))
    expect(a.name).toBe('Sciame di rane')
    expect(a.portraitKey).toBe('portrait:rana')
    expect(isHomebrewAdversary(a)).toBe(true)
    expect(a.features.map((f) => f.name)).toEqual(['Attacco di gruppo'])
  })
})

describe('adversaryWarnings', () => {
  const ok = (tier: Tier, type: AdversaryType) => adversaryFromProposal({ ...blankAdversary(tier, type), name: 'Ok' }, proposeAdversary(tier, type, []))

  it('nessun avviso per un blocco proposto completo', () => {
    expect(adversaryWarnings(ok(2, 'Standard'), [])).toEqual([])
  })

  it('valori lontani dalla tabella e soglie incoerenti', () => {
    const a = { ...ok(2, 'Standard'), difficulty: 22, atk: 7, major: 30, severe: 25, damage: 'molto' }
    const fields = adversaryWarnings(a, []).map((w) => w.field)
    expect(fields).toEqual(['difficulty', 'atk', 'thresholds', 'damage'])
  })

  it('con almeno 3 blocchi confronta PF e danno con la mediana', () => {
    const library = [10, 11, 12].map((hp) => book(3, 'Bruiser', { hp, damage: '3d10+5' }))
    const a = { ...ok(3, 'Bruiser'), hp: 3, damage: '1d4' }
    const texts = adversaryWarnings(a, library).map((w) => w.text)
    expect(texts.some((t) => t.startsWith('PF 3:') && t.includes('mediana di 3 blocchi'))).toBe(true)
    expect(texts.some((t) => t.startsWith('Danno medio 3:'))).toBe(true)
  })

  it('Seguace con soglie o senza Seguace (X), Orda senza danno ridotto', () => {
    const minion = { ...ok(1, 'Minion'), major: 5, severe: 9, features: [] }
    expect(adversaryWarnings(minion, []).map((w) => w.text)).toEqual([
      'I Seguaci non hanno soglie: qualunque danno li sconfigge.',
      'Completa «Seguace (X)»: ogni X danni ne sconfiggono un altro.',
    ])
    const horde = ok(2, 'Horde')
    expect(adversaryWarnings(horde, []).map((w) => w.field)).toEqual(['type', 'type'])
    expect(adversaryWarnings({ ...horde, hordePerHp: 2, hordeDamage: '2d4+1' }, [])).toEqual([])
  })

  it('Solitario con pochi PF e caratteristiche ancora da scrivere', () => {
    const solo = { ...ok(4, 'Solo'), hp: 4, features: [{ name: 'Ruggito', kind: 'Action' as const, text: ' ' }] }
    const texts = adversaryWarnings(solo, []).map((w) => w.text)
    expect(texts).toContain('Un Solitario con 4 PF regge poco contro tutto il gruppo: il valore di partenza ne ha 8.')
    expect(texts).toContain('Caratteristiche da scrivere: Ruggito.')
  })

  it('il blocco in modifica non si confronta con sé stesso', () => {
    const library = [book(1, 'Standard'), book(1, 'Standard'), book(1, 'Standard')]
    const own = { ...library[0], difficulty: 30 }
    expect(adversaryWarnings(own, library).find((w) => w.field === 'difficulty')?.text).toMatch(/mediana di 2|tabella/)
  })
})

describe('isHomebrewAdversary', () => {
  it('solo i personalizzati segnati dal tavolo', () => {
    expect(isHomebrewAdversary({ source: 'custom', homebrew: true })).toBe(true)
    expect(isHomebrewAdversary({ source: 'custom' })).toBe(false)
    expect(isHomebrewAdversary({ source: 'import', homebrew: true })).toBe(false)
  })
})
