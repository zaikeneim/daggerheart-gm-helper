import { describe, expect, it, vi } from 'vitest'
import { prepareJourneyWater, type JourneyWaterMode, type JourneyWaterRequest } from './journeyWater.ts'

const request = (patch: Partial<JourneyWaterRequest> = {}): JourneyWaterRequest => ({ mode: 'river-downstream', terrain: 3, confirmed: true, boatConfirmed: true, navigableConfirmed: true, shipConfirmed: false, ...patch })

describe('traversata fluviale', () => {
  it.each([1, 2, 3, 4])('seguire la corrente riduce terreno e giorni di uno dal valore base %s', (terrain) => {
    const rng = vi.fn(), command = Object.freeze(request({ terrain })), before = structuredClone(command)
    const out = prepareJourneyWater(command, rng)
    expect(out.problem).toBeUndefined()
    expect(out.draft).toMatchObject({ mode: 'river-downstream', terrain: terrain - 1, days: terrain - 1 })
    expect(out.draft?.weather).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(command).toEqual(before)
  })

  it('preserva lo zero senza inventare un minimo di un giorno e lo esplicita nella nota', () => {
    const out = prepareJourneyWater(request({ terrain: 1 }))
    expect(out.draft).toMatchObject({ terrain: 0, days: 0 })
    expect(out.draft?.note).toContain('zero')
  })

  it.each([1, 2, 3, 4])('risalire la corrente conserva il terreno %s e aggiunge un giorno', (terrain) => {
    const rng = vi.fn(), out = prepareJourneyWater(request({ mode: 'river-upstream', terrain }), rng)
    expect(out.draft).toMatchObject({ mode: 'river-upstream', terrain, days: terrain + 1 })
    expect(out.draft?.weather).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })

  it.each(['river-downstream', 'river-upstream'] as JourneyWaterMode[])('barca e navigabilità sono entrambe necessarie per %s; la nave non le sostituisce', (mode) => {
    const rng = vi.fn()
    for (const patch of [{ boatConfirmed: false }, { navigableConfirmed: false }, { boatConfirmed: false, navigableConfirmed: false }]) {
      expect(prepareJourneyWater(request({ mode, shipConfirmed: true, ...patch }), rng).draft).toBeUndefined()
    }
    expect(rng).not.toHaveBeenCalled()
  })

  it('un risultato meteorologico non viene riutilizzato o tirato sui fiumi', () => {
    const rng = vi.fn()
    for (const mode of ['river-downstream', 'river-upstream'] as const) expect(prepareJourneyWater(request({ mode, weatherValue: 2 }), rng).problem).toContain('soltanto')
    expect(rng).not.toHaveBeenCalled()
  })
})

describe('traversata oceanica', () => {
  it.each([1, 2, 3, 4])('il d4 fisico %s determina i giorni, senza un altro tiro o modifiche al terreno', (weatherValue) => {
    const rng = vi.fn(), command = Object.freeze(request({ mode: 'ocean', shipConfirmed: true, boatConfirmed: false, navigableConfirmed: false, terrain: 4, weatherValue })), before = structuredClone(command)
    const out = prepareJourneyWater(command, rng)
    expect(out.draft).toMatchObject({ mode: 'ocean', terrain: 4, days: weatherValue, weather: weatherValue })
    expect(Object.keys(out.draft!).sort()).toEqual(['days', 'mode', 'note', 'terrain', 'weather'])
    expect(rng).not.toHaveBeenCalled(); expect(command).toEqual(before)
  })

  it.each([[0, 1], [0.25, 2], [0.5, 3], [0.999999, 4]])('il valore RNG %s produce un solo d4 pari a %s', (sample, weather) => {
    const rng = vi.fn(() => sample)
    expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true, terrain: 2 }), rng).draft).toMatchObject({ terrain: 2, days: weather, weather })
    expect(rng).toHaveBeenCalledTimes(1)
  })

  it('barca e fiume navigabile non sostituiscono il passaggio su una nave', () => {
    const rng = vi.fn()
    expect(prepareJourneyWater(request({ mode: 'ocean' }), rng).problem).toContain('nave')
    expect(rng).not.toHaveBeenCalled()
  })

  it('le bozze sono indipendenti e non registrano costi o un calendario', () => {
    const command = request({ mode: 'ocean', shipConfirmed: true, weatherValue: 2 }), first = prepareJourneyWater(command).draft!, second = prepareJourneyWater(command).draft!
    expect(first).toEqual(second); expect(first).not.toBe(second)
    first.days = 4
    expect(second.days).toBe(2); expect(command.weatherValue).toBe(2)
  })
})

describe('preflight prima di qualsiasi dado', () => {
  it.each([undefined, null, [], {}, { mode: 'land' }])('rifiuta richieste incomplete o non valide %j', (command) => {
    const rng = vi.fn()
    expect(prepareJourneyWater(command as unknown as JourneyWaterRequest, rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([null, 0, 5, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '2'])('rifiuta il terreno non valido %s anche prima di un tiro oceanico', (terrain) => {
    const rng = vi.fn(), command = request({ mode: 'ocean', shipConfirmed: true, terrain: terrain as number }), before = structuredClone(command)
    expect(prepareJourneyWater(command, rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(command).toEqual(before)
  })

  it.each(['confirmed', 'boatConfirmed', 'navigableConfirmed', 'shipConfirmed'] as const)('rifiuta una conferma %s non booleana prima di ogni tiro', (field) => {
    const rng = vi.fn()
    for (const value of [null, undefined, 'true', 1]) {
      expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true, [field]: value } as unknown as Partial<JourneyWaterRequest>), rng).draft).toBeUndefined()
    }
    expect(rng).not.toHaveBeenCalled()
  })

  it('conferma generale mancante non prepara nemmeno la traversata con meteo noto', () => {
    const rng = vi.fn()
    for (const weatherValue of [undefined, 3]) expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true, confirmed: false, weatherValue }), rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([null, 0, 5, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '2'])('non sostituisce il meteo fisico non valido %s con un tiro automatico', (weatherValue) => {
    const rng = vi.fn()
    expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true, weatherValue: weatherValue as number }), rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([NaN, Infinity, -0.1, 1, '0.5'])('non emette bozze con risultati RNG non validi %s', (sample) => {
    const rng = vi.fn(() => sample as number)
    expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true }), rng).draft).toBeUndefined()
    expect(rng).toHaveBeenCalledTimes(1)
  })

  it('rifiuta un generatore indisponibile senza emettere una bozza parziale', () => {
    expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true }), null as unknown as () => number).draft).toBeUndefined()
    expect(prepareJourneyWater(request({ mode: 'ocean', shipConfirmed: true }), () => { throw new Error('Dado di prova indisponibile') }).draft).toBeUndefined()
  })
})
