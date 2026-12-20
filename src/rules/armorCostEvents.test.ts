import { describe, expect, it } from 'vitest'
import type { Armor, PC, PcEvent, PcResource } from '../types.ts'
import { newPc } from '../store/core.ts'
import { newCompanion } from './companion.ts'
import { applyArmorCostEvent, clearArmorCostEvents, SHINING_PENDING } from './armorCostEvents.ts'
import { NAUSEA } from './terraIds.ts'

const armor = (feature: string): Armor => ({ id: 'a', name: 'Armatura inventata', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 4, feature, source: 'custom' })
const hero = (feature: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', armor: armor(feature), armorMarked: 2, hope: 3, scars: 0, resources: [], ...patch })
const resource = (id = 'altra', patch: Partial<PcResource> = {}): PcResource => ({ id, name: 'Risorsa inventata', source: 'Fonte inventata', max: 1, current: 1, refresh: 'manual', ...patch })

describe('Divina dopo una spesa di Armatura', () => {
  it('guadagna Speranza per ogni casella effettiva, conservando gli altri dati', () => {
    const before = hero('Divina'), after = { ...before, armorMarked: 4, stressMarked: 3 }
    const result = applyArmorCostEvent(before, after, { armorSlotsMarked: 2 })
    expect(result.pc).toEqual({ ...after, hope: 5 })
    expect(result.pc?.resources).toBe(after.resources)
    expect(after.hope).toBe(3)
  })

  it('rispetta il limite ridotto dalle Cicatrici e conserva l’identità quando già piena', () => {
    const before = hero('Divine', { hope: 3, scars: 2 }), after = { ...before, armorMarked: 4 }
    expect(applyArmorCostEvent(before, after, { armorSlotsMarked: 2 }).pc?.hope).toBe(4)
    const full = { ...after, hope: 4 }
    expect(applyArmorCostEvent(before, full, { armorSlotsMarked: 2 }).pc).toBe(full)
    const scarred = hero('Divina', { hope: 0, scars: 8 }), marked = { ...scarred, armorMarked: 3 }
    expect(applyArmorCostEvent(scarred, marked, { armorSlotsMarked: 1 }).pc).toBe(marked)
  })

  it('include Luce nell’Oscurità soltanto per il compagno del Ranger Ferale', () => {
    const before = hero('Divina', { hope: 5, classId: 'ranger', subclass: 'Ferale', companion: { ...newCompanion(), upgrades: ['light'] } })
    expect(applyArmorCostEvent(before, { ...before, armorMarked: 4 }, { armorSlotsMarked: 2 }).pc?.hope).toBe(7)
    const other = { ...before, subclass: 'Apripista' }
    expect(applyArmorCostEvent(other, { ...other, armorMarked: 4 }, { armorSlotsMarked: 2 }).pc?.hope).toBe(6)
  })

  it('Nauseato conserva il costo Armatura e gli effetti, senza guadagnare Speranza né rifiutare il costo', () => {
    const effects: NonNullable<PC['effects']> = [
      { id: `${NAUSEA}terranamante`, name: 'Nauseato', source: 'Veleno del Terranamante', expires: 'manual', conditions: [] },
      { id: 'altra-fonte', name: 'Altro effetto', source: 'Manuale', expires: 'scene', conditions: ['hidden'] },
    ]
    const before = hero('Divina', { effects }), after = { ...before, armorMarked: 4 }
    const result = applyArmorCostEvent(before, after, { armorSlotsMarked: 2 })
    expect(result.problem).toBeUndefined()
    expect(result.pc).toBe(after)
    expect(result.pc?.armorMarked).toBe(4)
    expect(result.pc?.hope).toBe(3)
    expect(result.pc?.effects).toBe(effects)
    expect(before.armorMarked).toBe(2)
    const note = { ...before, effects: [{ ...effects[0], id: 'annotazione-omonima' }] }
    expect(applyArmorCostEvent(note, { ...note, armorMarked: 4 }, { armorSlotsMarked: 2 }).pc?.hope).toBe(5)
  })

  it('non ricava un evento dal delta né valida riserve estranee a un evento nullo', () => {
    const before = hero('Divina'), after = { ...before, armorMarked: 3, hope: Number.NaN }
    expect(applyArmorCostEvent(before, after, {}).pc).toBe(after)
    expect(applyArmorCostEvent(before, after, { armorSlotsMarked: 0, hopeSpent: Number.NaN }).pc).toBe(after)
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 0.5])('rifiuta quantità e riserve pertinenti non valide: %s', (bad) => {
    const before = hero('Divina'), after = { ...before, armorMarked: 3 }
    for (const [first, next, event] of [
      [before, after, { armorSlotsMarked: bad }],
      [before, { ...after, hope: bad }, { armorSlotsMarked: 1 }],
      [before, { ...after, scars: bad }, { armorSlotsMarked: 1 }],
      [{ ...before, armorMarked: bad }, after, { armorSlotsMarked: 1 }],
    ] as const) {
      const savedBefore = structuredClone(first), savedAfter = structuredClone(next)
      expect(applyArmorCostEvent(first, next, event).problem).toBeTruthy()
      expect(first).toEqual(savedBefore); expect(next).toEqual(savedAfter)
    }
  })

  it('rifiuta caselle non segnate e Speranza già oltre il massimo', () => {
    const before = hero('Divina'), after = { ...before, armorMarked: 3 }
    expect(applyArmorCostEvent(before, after, { armorSlotsMarked: 2 }).problem).toBeTruthy()
    expect(applyArmorCostEvent(before, { ...after, hope: 7 }, { armorSlotsMarked: 1 }).problem).toBeTruthy()
  })
})

describe('Risplendente come scelta facoltativa', () => {
  it('offre la riparazione senza applicarla, pagare altra Speranza o consumare l’uso della scena', () => {
    const use = resource('hf-equipment:shining', { refresh: 'scene' })
    const before = hero('Risplendente', { resources: [use] }), after = { ...before, hope: 1 }
    const result = applyArmorCostEvent(before, after, { hopeSpent: 2 })
    expect(result.pc).toMatchObject({ hope: 1, armorMarked: 2, resources: [use, { id: SHINING_PENDING, max: 1, current: 1, refresh: 'manual', source: before.armor!.name }] })
    expect(result.pc?.resources?.[0]).toBe(use)
    expect(before.resources).toEqual([use])
  })

  it('offre un’unica scelta anche con altre spese, riattivando una risorsa in attesa esaurita', () => {
    const before = hero('Resplendent'), after = { ...before, hope: 2 }
    const first = applyArmorCostEvent(before, after, { hopeSpent: 1 }).pc!
    const second = { ...first, hope: 1 }
    expect(applyArmorCostEvent(first, second, { hopeSpent: 1 }).pc).toBe(second)
    const dormant = { ...before, resources: [resource(SHINING_PENDING, { current: 0 })] }
    const restored = applyArmorCostEvent(dormant, { ...dormant, hope: 2 }, { hopeSpent: 1 }).pc!
    expect(restored.resources).toHaveLength(1)
    expect(restored.resources?.[0].current).toBe(1)
  })

  it('non concede una scelta dopo l’uso della scena o senza caselle già segnate', () => {
    const before = hero('Risplendente', { resources: [resource('hf-equipment:shining', { refresh: 'scene', current: 0 })] }), after = { ...before, hope: 2 }
    expect(applyArmorCostEvent(before, after, { hopeSpent: 1 }).pc).toBe(after)
    const intact = hero('Risplendente', { armorMarked: 0 }), markedNow = { ...intact, hope: 2, armorMarked: 1 }
    expect(applyArmorCostEvent(intact, markedNow, { hopeSpent: 1 }).pc).toBe(markedNow)
  })

  it('richiede un evento di spesa e conserva campi estranei senza normalizzarli', () => {
    const before = hero('Risplendente'), after = { ...before, hope: 2, stressMax: Number.NaN }
    expect(applyArmorCostEvent(before, after, {}).pc).toBe(after)
    expect(applyArmorCostEvent(before, after, { hopeSpent: 0, armorSlotsMarked: Number.NaN }).pc).toBe(after)
    expect(applyArmorCostEvent(before, after, { hopeSpent: 1 }).pc?.stressMax).toBeNaN()
    expect(applyArmorCostEvent(before, before, { hopeSpent: 1 }).problem).toBeTruthy()
  })

  it('rifiuta risorse corrotte, duplicate e ricevute della scena incoerenti senza mutare i dati', () => {
    const invalid = [
      null as never, [null] as never, [resource('x'), resource('x')],
      [resource('x', { current: Number.NaN })],
      [resource('hf-equipment:shining', { refresh: 'manual' })],
      [resource('hf-equipment:shining', { refresh: 'scene', max: 2 })],
      [resource(SHINING_PENDING, { refresh: 'scene' })],
    ]
    for (const resources of invalid) {
      const before = hero('Risplendente', { resources }), after = { ...before, hope: 2 }, saved = structuredClone(after)
      expect(applyArmorCostEvent(before, after, { hopeSpent: 1 }).problem).toBeTruthy()
      expect(after).toEqual(saved)
    }
  })

  it('rispetta le cento risorse senza impedire il riuso di una scelta già presente', () => {
    const resources = Array.from({ length: 100 }, (_, i) => resource(`r${i}`))
    const before = hero('Risplendente', { resources }), after = { ...before, hope: 2 }
    expect(applyArmorCostEvent(before, after, { hopeSpent: 1 }).problem).toBeTruthy()
    const pending = { ...after, resources: [...resources.slice(1), resource(SHINING_PENDING)] }
    expect(applyArmorCostEvent(before, pending, { hopeSpent: 1 }).pc).toBe(pending)
  })
})

it('le altre armature non reagiscono e conservano l’identità anche con dati estranei non validi', () => {
  for (const feature of ['Foderata', 'Altro: Divina', '']) {
    const before = hero(feature), after = { ...before, hope: Number.NaN, resources: null as never }
    expect(applyArmorCostEvent(before, after, { hopeSpent: Number.NaN, armorSlotsMarked: Number.NaN }).pc).toBe(after)
  }
})

describe('scadenza della scelta Risplendente', () => {
  it.each(['scene', 'shortRest', 'longRest'] as const)('rimuove soltanto la scelta su %s', (event) => {
    const other = resource(), use = resource('hf-equipment:shining', { current: 0, refresh: 'scene' })
    const before = hero('Risplendente', { resources: [other, resource(SHINING_PENDING), use] })
    const result = clearArmorCostEvents(before, event)
    expect(result.resources).toEqual([other, use])
    expect(result.resources?.[0]).toBe(other)
    expect(before.resources).toHaveLength(3)
  })

  it.each(['session', 'action', 'attack', 'hit', 'rollFear'] satisfies PcEvent[])('conserva la scelta su %s', (event) => {
    const before = hero('Risplendente', { resources: [resource(SHINING_PENDING)] })
    expect(clearArmorCostEvents(before, event)).toBe(before)
  })

  it('senza scelta conserva identità e risorse assenti', () => {
    const before = hero('Risplendente', { resources: [resource()] }), absent = { ...before, resources: undefined }
    expect(clearArmorCostEvents(before, 'scene')).toBe(before)
    expect(clearArmorCostEvents(absent, 'longRest')).toBe(absent)
  })
})
