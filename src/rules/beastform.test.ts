import { describe, expect, it } from 'vitest'
import type { Beastform } from '../types.ts'
import { addDamageBonus, availableForms, beastformAttack, buildActiveBeastform, choiceProblem, enterCost, isFragile, stepDie, thresholdBonus } from './beastform.ts'

// forme inventate per i test: nessun testo del manuale
const form = (patch: Partial<Beastform>): Beastform => ({
  id: 'f',
  source: 'custom',
  name: 'Forma',
  tier: 1,
  examples: '',
  trait: 'agility',
  traitBonus: 1,
  evasion: 2,
  attack: { range: 'Melee', trait: 'agility', damage: 'd6', damageType: 'phy' },
  advantages: ['saltare'],
  features: [],
  kind: 'standard',
  ...patch,
})

const frog = form({ id: 'frog', name: 'Saltatore di Palude', advantages: ['saltare', 'nuotare'], features: [{ name: 'Lingua Lunga', text: 'Afferrate un oggetto a distanza Prossima.' }, { name: 'Delicato', text: 'Con un danno Maggiore o più grave abbandonate la forma.' }] })
const boar = form({ id: 'boar', name: 'Cinghiale Testardo', tier: 2, trait: 'strength', traitBonus: 2, evasion: 1, attack: { range: 'Melee', trait: 'strength', damage: 'd8+3', damageType: 'phy' }, advantages: ['caricare', 'scavare'], features: [{ name: 'Cotenna Dura', text: 'Guadagnate bonus +2 alle soglie di danno.' }] })
const legend = form({ id: 'legend', name: 'Bestia Antica', tier: 3, kind: 'evolved', trait: null, traitBonus: 0, evasion: 0, attack: null, advantages: [], features: [] })
const mythic = form({ id: 'mythic', name: 'Bestia Primeva', tier: 4, kind: 'evolved', trait: null, traitBonus: 0, evasion: 0, attack: null, advantages: [], features: [] })
const hybrid = form({ id: 'hyb', name: 'Ibrido Strano', tier: 3, kind: 'hybrid', trait: 'strength', traitBonus: 2, evasion: 3, attack: { range: 'Melee', trait: 'strength', damage: 'd10+8', damageType: 'phy' }, advantages: [], features: [] })

describe('Forma Bestiale', () => {
  it('forme del rango del PG o inferiore', () => {
    expect(availableForms([boar, frog, legend], { level: 1 }).map((f) => f.id)).toEqual(['frog'])
    expect(availableForms([boar, frog, legend], { level: 5 }).map((f) => f.id)).toEqual(['frog', 'boar', 'legend'])
  })

  it('dadi e bonus ai danni, soglie e fragilità dai privilegi', () => {
    expect(stepDie('d6', 1)).toBe('d8')
    expect(stepDie('d12+2', 1)).toBe('d20+2')
    expect(addDamageBonus('d8+2', 6)).toBe('d8+8')
    expect(addDamageBonus('3d4', 9)).toBe('3d4+9')
    expect(thresholdBonus(boar.features)).toBe(2)
    expect(thresholdBonus([{ text: 'Subite penalità −2 alle soglie di danno.' }, { text: 'You gain a +3 bonus to your damage thresholds.' }])).toBe(1)
    expect(isFragile(frog.features)).toBe(true)
    expect(isFragile(boar.features)).toBe(false)
  })

  it('costo: 1 Stress, oppure Evoluzione (3 Speranza); l’ibrido aggiunge Stress', () => {
    expect(enterCost({ form: frog })).toEqual({ stress: 1, hope: 0 })
    expect(enterCost({ form: frog, evolution: 'presence' })).toEqual({ stress: 0, hope: 3 })
    expect(enterCost({ form: hybrid })).toEqual({ stress: 2, hope: 0 })
  })

  it('forma normale: bonus al tratto, Evasione, soglie, Evoluzione', () => {
    const a = buildActiveBeastform({ form: boar, evolution: 'instinct' }, 1)
    expect(a).toMatchObject({ name: 'Cinghiale Testardo', traitBonuses: { strength: 2, instinct: 1 }, evasion: 1, thresholds: 2, fragile: false, evolution: 'instinct' })
    const attack = beastformAttack({ proficiency: 2 }, a, { agility: 0, strength: 3, finesse: 0, instinct: 0, presence: 0, knowledge: 0 })
    expect(attack).toMatchObject({ trait: 'strength', modifier: 3, damage: '2d8+3' })
  })

  it('Bestia Leggendaria e Mitica potenziano la forma di partenza', () => {
    expect(choiceProblem({ form: legend })).toMatch(/Scegli la forma/)
    expect(choiceProblem({ form: legend, base: boar })).toMatch(/rango 1/)
    const a = buildActiveBeastform({ form: legend, base: frog })
    expect(a).toMatchObject({ name: 'Bestia Antica: Saltatore di Palude', traitBonuses: { agility: 2 }, evasion: 4, damageBonus: 6, fragile: true })
    expect(a.attack?.damage).toBe('d6')
    const m = buildActiveBeastform({ form: mythic, base: boar })
    expect(m).toMatchObject({ traitBonuses: { strength: 4 }, evasion: 4, damageBonus: 9 })
    expect(m.attack?.damage).toBe('d10+3')
    expect(beastformAttack({ proficiency: 3 }, m, { agility: 0, strength: 1, finesse: 0, instinct: 0, presence: 0, knowledge: 0 })?.damage).toBe('3d10+12')
  })

  it('Ibrido: forme, vantaggi e privilegi scelti', () => {
    expect(choiceProblem({ form: hybrid, parts: [frog] })).toMatch(/2 forme/)
    const choice = { form: hybrid, parts: [frog, boar], advantages: ['saltare', 'nuotare', 'caricare', 'scavare'], features: ['Lingua Lunga', 'Cotenna Dura'] }
    expect(choiceProblem(choice)).toBeNull()
    const a = buildActiveBeastform(choice)
    expect(a).toMatchObject({ name: 'Ibrido Strano (Saltatore di Palude + Cinghiale Testardo)', traitBonuses: { strength: 2 }, evasion: 3, thresholds: 2, fragile: false })
    expect(a.formIds).toEqual(['hyb', 'frog', 'boar'])
  })
})
