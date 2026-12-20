import { describe, expect, it } from 'vitest'
import type { Countdown } from '../types.ts'
import { advanceWeek, completingThisWeek, nationsInPlay, newObjective, objectiveKind, objectiveProblem } from './fiveBanners.ts'

// nazioni e obiettivi inventati
let n = 0
const cd = (name: string, start: number, current = start, over: Partial<Countdown> = {}): Countdown => ({ id: `c${++n}`, name, start, current, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0, ...over })

describe('Cinque Stendardi: obiettivi delle nazioni', () => {
  it('principale da 10, secondario da 4 a 6, il resto è del GM', () => {
    expect(objectiveKind(cd('Corvia: obiettivo maggiore', 10))).toBe('main')
    expect(objectiveKind(cd('Corvia: strade', 5))).toBe('secondary')
    expect(objectiveKind(cd('Corvia: altro', 3))).toBe('other')
  })

  it('limiti: un principale e due secondari in corso per nazione', () => {
    const list = [cd('Corvia: obiettivo maggiore', 10, 7), cd('Corvia: strade', 4, 2), cd('Corvia: porto', 6, 6), cd('Marea: fari', 5, 0)]
    expect(objectiveProblem('Corvia', 'main', 10, 'Nuova capitale', list)).toMatch(/già un obiettivo principale/)
    expect(objectiveProblem('Corvia', 'secondary', 5, 'Mercati', list)).toMatch(/già 2/)
    expect(objectiveProblem('Corvia', 'secondary', 7, 'Mercati', list)).toMatch(/da 4 a 6/)
    // un conto completato non occupa il posto
    expect(objectiveProblem('Marea', 'secondary', 4, 'Nuovi fari', list)).toBeNull()
    expect(newObjective('Marea', 'secondary', 4, 'Nuovi fari')).toMatchObject({ name: 'Marea: obiettivo secondario — Nuovi fari', start: 4, current: 4 })
  })

  it('nazioni in gioco: solo le fazioni con obiettivi', () => {
    const factions = [{ id: 'f1', name: 'Corvia', note: '' }, { id: 'f2', name: 'Senzaconti', note: '' }]
    expect(nationsInPlay(factions, [cd('Corvia: strade', 4)]).map((f) => f.name)).toEqual(['Corvia'])
  })

  it('settimana: un conto per nazione avanza di uno, i completati scattano', () => {
    const a = cd('Corvia: strade', 4, 1, { trigger: 'Corvia collega i villaggi' })
    const b = cd('Marea: obiettivo maggiore', 10, 8)
    const c = cd('Marea: fari', 5, 5)
    const r = advanceWeek([a, b, c], { Corvia: a.id, Marea: b.id })
    expect(r.countdowns?.map((x) => x.current)).toEqual([0, 7, 5])
    expect(r.completed?.map((x) => x.name)).toEqual(['Corvia: strade'])
    expect(r.lines?.[0]).toContain('SCATTATO: Corvia collega i villaggi')
    expect(advanceWeek([a, b, c], { Corvia: b.id }).problem).toMatch(/non è un suo obiettivo/)
    expect(advanceWeek([{ ...a, current: 0 }], { Corvia: a.id }).problem).toMatch(/completato/)
    expect(advanceWeek([a], { Corvia: null }).problem).toBeTruthy()
    expect(completingThisWeek([a, b], { Corvia: a.id, Marea: b.id })).toBe(1)
  })
})
