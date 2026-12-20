import { expect, it, vi } from 'vitest'
import { prepareJourneyEncounter, settleJourneyEncounter, type JourneyEncounterDraft, type JourneyEncounterRequest } from './journeyEncounters.ts'
import type { JourneyWaterRequest } from './journeyWater.ts'

const confirmation = { confirmed: true, force: false, forceConfirmed: false }

it.each([4, 6, 8] as const)('tira un dado d%s per ciascun punto del terreno, soltanto dopo conferma', (sides) => {
  const rng = vi.fn(() => 0.5)
  const result = prepareJourneyEncounter({ terrain: 4, sides, confirmed: true }, rng)
  expect(result.draft).toEqual({ terrain: 4, sides, dice: Array(4).fill(sides / 2 + 1) })
  expect(rng).toHaveBeenCalledTimes(4)
})

it.each([4, 6, 8] as const)('il terreno 0 in discesa non tira d%s e non genera incontri spontanei', (sides) => {
  const rng = vi.fn()
  for (const values of [undefined, []]) {
    const result = prepareJourneyEncounter({ terrain: 0, sides, values, confirmed: true }, rng)
    expect(result.draft).toEqual({ terrain: 0, sides, dice: [] })
    const settled = settleJourneyEncounter(result.draft!, 2, confirmation)
    expect(settled).toMatchObject({ fear: 2, encounter: false })
    expect(settled.note).toContain('0 giorni')
  }
  expect(rng).not.toHaveBeenCalled()
})

it('il GM può forzare un incontro sul terreno 0 soltanto confermando e pagando 1 Paura', () => {
  const draft = { terrain: 0, sides: 6 as const, dice: [] }
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, force: true, forceConfirmed: true })).toMatchObject({ fear: 1, encounter: true })
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, force: true }).problem).toContain('separatamente')
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, confirmed: false, force: true, forceConfirmed: true }).fear).toBeUndefined()
  expect(settleJourneyEncounter(draft, 0, { ...confirmation, force: true, forceConfirmed: true }).fear).toBeUndefined()
  expect(draft).toEqual({ terrain: 0, sides: 6, dice: [] })
})

it('risultati fisici integri non vengono ritirati e più 1 producono un solo incontro gratuito', () => {
  const rng = vi.fn(), values = [1, 1, 6]
  const draft = prepareJourneyEncounter({ terrain: 3, sides: 6, values, confirmed: true }, rng).draft!
  const before = structuredClone(draft), result = settleJourneyEncounter(draft, 0, confirmation)
  expect(result).toMatchObject({ fear: 0, encounter: true })
  expect(draft).toEqual(before); expect(values).toEqual([1, 1, 6]); expect(rng).not.toHaveBeenCalled()
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, force: true, forceConfirmed: true }).fear).toBeUndefined()
})

it('un controllo senza 1 non cambia la Paura; il GM può forzarlo pagando un solo punto', () => {
  const draft = { terrain: 2, sides: 8 as const, dice: [2, 8] }
  const result = settleJourneyEncounter(draft, 2, confirmation)
  expect(result).toMatchObject({ fear: 2, encounter: false })
  expect(result.note).toContain('terra: 2 giorni')
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, force: true, forceConfirmed: true })).toMatchObject({ fear: 1, encounter: true })
})

it('conferma mancante, terreno, facce o risultati errati bloccano prima di ogni dado', () => {
  const rng = vi.fn(), valid = { terrain: 2, sides: 6 as const, confirmed: true }
  for (const request of [
    { ...valid, confirmed: false }, { ...valid, terrain: -1 }, { ...valid, terrain: 5 }, { ...valid, terrain: 1.5 },
    { ...valid, terrain: 0, values: [1] },
    { ...valid, values: [1] }, { ...valid, values: [1, 7] }, { ...valid, values: [0, 2] }, { ...valid, values: [2, NaN] }, { ...valid, values: [2, 2.5] },
  ]) expect(prepareJourneyEncounter(request, rng).draft).toBeUndefined()
  expect(prepareJourneyEncounter({ ...valid, sides: 12 as 6 }, rng).draft).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('rifiuta costi senza conferma distinta o Paura disponibile e riserve corrotte senza cambiare il risultato', () => {
  const draft = { terrain: 1, sides: 6 as const, dice: [2] }, before = structuredClone(draft)
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, confirmed: false }).fear).toBeUndefined()
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, force: true }).problem).toContain('separatamente')
  expect(settleJourneyEncounter(draft, 0, { ...confirmation, force: true, forceConfirmed: true }).fear).toBeUndefined()
  for (const fear of [-1, 13, NaN, 1.5]) expect(settleJourneyEncounter(draft, fear, confirmation).fear).toBeUndefined()
  expect(draft).toEqual(before)
})

const river = (patch: Partial<JourneyWaterRequest> = {}): JourneyWaterRequest => ({ mode: 'river-downstream', terrain: 3, confirmed: true, boatConfirmed: true, navigableConfirmed: true, shipConfirmed: false, ...patch })
const ocean = (patch: Partial<JourneyWaterRequest> = {}): JourneyWaterRequest => river({ mode: 'ocean', terrain: 2, boatConfirmed: false, navigableConfirmed: false, shipConfirmed: true, ...patch })

it.each([1, 2, 3, 4])('fiume a valle: terreno base %s determina i dadi effettivi e i giorni, anche zero', (terrain) => {
  const rng = vi.fn(() => 0.5), request = { terrain: terrain - 1, sides: 6 as const, confirmed: true, water: Object.freeze(river({ terrain })) }
  const before = structuredClone(request), draft = prepareJourneyEncounter(request, rng).draft!
  expect(draft).toMatchObject({ terrain: terrain - 1, dice: Array(terrain - 1).fill(4), water: { mode: 'river-downstream', terrain: terrain - 1, days: terrain - 1 } })
  expect(rng).toHaveBeenCalledTimes(terrain - 1)
  const result = settleJourneyEncounter(draft, 2, confirmation)
  expect(result).toMatchObject({ fear: 2, encounter: false })
  expect(result.note).toContain('seguendo la corrente'); expect(result.note).toContain(`${terrain - 1} giorni`)
  expect(request).toEqual(before)
})

it('risalire il fiume aggiunge un giorno senza aggiungere dadi incontro', () => {
  const rng = vi.fn(() => 0.5)
  const draft = prepareJourneyEncounter({ terrain: 3, sides: 8, confirmed: true, water: river({ mode: 'river-upstream' }) }, rng).draft!
  expect(draft).toMatchObject({ terrain: 3, dice: [5, 5, 5], water: { mode: 'river-upstream', terrain: 3, days: 4 } })
  expect(rng).toHaveBeenCalledTimes(3)
  expect(settleJourneyEncounter(draft, 2, confirmation).note).toContain('risalendo la corrente')
})

it('sull’oceano tira prima un solo d4 meteo, poi esattamente i dadi incontro del terreno', () => {
  const rng = vi.fn().mockReturnValueOnce(0.75).mockReturnValueOnce(0).mockReturnValueOnce(0.999)
  const draft = prepareJourneyEncounter({ terrain: 2, sides: 6, confirmed: true, water: ocean() }, rng).draft!
  expect(draft).toMatchObject({ terrain: 2, dice: [1, 6], water: { mode: 'ocean', terrain: 2, days: 4, weather: 4 } })
  expect(rng).toHaveBeenCalledTimes(3)
  const result = settleJourneyEncounter(draft, 2, confirmation)
  expect(result).toMatchObject({ fear: 2, encounter: true })
  expect(result.note).toContain('d4 meteorologico 4'); expect(result.note).toContain('4 giorni')
})

it.each([1, 2, 3, 4])('meteo oceanico e incontri fisici conservano il risultato %s senza RNG', (weatherValue) => {
  const rng = vi.fn(), values = Object.freeze([2, 3])
  const draft = prepareJourneyEncounter({ terrain: 2, sides: 4, values: [...values], confirmed: true, water: ocean({ weatherValue }) }, rng).draft!
  expect(draft).toMatchObject({ dice: [2, 3], water: { mode: 'ocean', terrain: 2, days: weatherValue, weather: weatherValue } })
  expect(settleJourneyEncounter(draft, 2, { ...confirmation, force: true, forceConfirmed: true })).toMatchObject({ fear: 1, encounter: true })
  expect(values).toEqual([2, 3]); expect(rng).not.toHaveBeenCalled()
})

it('entrambi i presupposti e la corrispondenza dei terreni sono verificati prima di qualunque RNG', () => {
  const rng = vi.fn(() => 0.5), valid: JourneyEncounterRequest = { terrain: 2, sides: 6, confirmed: true, water: ocean() }
  const requests: JourneyEncounterRequest[] = [
    { ...valid, confirmed: false }, { ...valid, terrain: -1 }, { ...valid, terrain: 5 }, { ...valid, terrain: 1.5 },
    { ...valid, sides: 12 as 6 }, { ...valid, values: [2] }, { ...valid, values: [2, 7] },
    { ...valid, terrain: 3 }, { ...valid, water: ocean({ terrain: 3 }) },
    { ...valid, water: ocean({ confirmed: false }) }, { ...valid, water: ocean({ shipConfirmed: false }) },
    { ...valid, water: ocean({ weatherValue: 0 }) }, { ...valid, water: ocean({ weatherValue: 5 }) },
    { ...valid, water: river({ boatConfirmed: false }) }, { ...valid, water: river({ navigableConfirmed: false }) },
    { ...valid, water: river({ weatherValue: 2 }) }, { ...valid, water: river({ terrain: 2 }) },
    { ...valid, water: null as unknown as JourneyWaterRequest },
    { ...valid, water: ocean({ mode: 'land' as JourneyWaterRequest['mode'] }) },
    { ...valid, terrain: 0, water: ocean({ terrain: 0 }) },
  ]
  for (const request of requests) expect(prepareJourneyEncounter(request, rng).draft).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})

it('ricevute alterate di fiume e oceano sono rifiutate senza meteo nuovo, costi o mutazioni', () => {
  const riverDraft = prepareJourneyEncounter({ terrain: 2, sides: 6, values: [2, 3], confirmed: true, water: river() }).draft!
  const oceanDraft = prepareJourneyEncounter({ terrain: 2, sides: 6, values: [2, 3], confirmed: true, water: ocean({ weatherValue: 4 }) }).draft!
  const drafts: JourneyEncounterDraft[] = [
    { ...riverDraft, water: { ...riverDraft.water!, terrain: 3 } },
    { ...riverDraft, water: { ...riverDraft.water!, days: 3 } },
    { ...riverDraft, water: { ...riverDraft.water!, weather: 2 } },
    { ...riverDraft, water: { ...riverDraft.water!, mode: 'ocean' } },
    { ...riverDraft, water: { ...riverDraft.water!, mode: 'land' as JourneyWaterRequest['mode'] } },
    { ...riverDraft, water: null as unknown as NonNullable<JourneyEncounterDraft['water']> },
    { ...oceanDraft, water: { ...oceanDraft.water!, weather: undefined } },
    { ...oceanDraft, water: { ...oceanDraft.water!, weather: 0 } },
    { ...oceanDraft, water: { ...oceanDraft.water!, weather: 5 } },
    { ...oceanDraft, water: { ...oceanDraft.water!, weather: 2 } },
    { ...oceanDraft, water: { ...oceanDraft.water!, days: 3 } },
    { ...oceanDraft, water: { ...oceanDraft.water!, days: NaN } },
  ]
  const random = vi.spyOn(Math, 'random'), before = structuredClone(drafts)
  try {
    for (const draft of drafts) {
      const result = settleJourneyEncounter(draft, 2, { ...confirmation, force: true, forceConfirmed: true })
      expect(result.problem).toBeTruthy(); expect(result.fear).toBeUndefined(); expect(result.note).toBeUndefined()
    }
    expect(settleJourneyEncounter(oceanDraft, 2, confirmation)).toMatchObject({ fear: 2, encounter: false })
    expect(random).not.toHaveBeenCalled(); expect(drafts).toEqual(before)
  } finally { random.mockRestore() }
})

it('la nota del journal ricostruisce i fatti idrici senza usare testo alterato nella ricevuta', () => {
  const draft = prepareJourneyEncounter({ terrain: 0, sides: 6, confirmed: true, water: river({ terrain: 1 }) }).draft!
  draft.water!.note = 'Testo estraneo alla traversata'
  const result = settleJourneyEncounter(draft, 2, { ...confirmation, force: true, forceConfirmed: true })
  expect(result).toMatchObject({ fear: 1, encounter: true })
  expect(result.note).toContain('seguendo la corrente'); expect(result.note).toContain('0 giorni')
  expect(result.note).not.toContain('Testo estraneo')
})
