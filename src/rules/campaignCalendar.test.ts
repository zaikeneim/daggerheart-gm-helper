import { describe, expect, it } from 'vitest'
import { calendarDate, calendarEntries, calendarPhase, calendarTime, defaultCalendarDefinition, formatCalendarTime, validateCampaignCalendar, type CalendarDefinition, type CalendarEntry } from './campaignCalendar.ts'

const definition: CalendarDefinition = {
  eraName: 'Era delle Cascate', startingYear: 420, minutesPerDay: 90,
  months: [{ name: 'Seme', days: 3 }, { name: 'Fronda', days: 2 }],
  weekdays: ['Alba', 'Ramo', 'Foglia', 'Notte'], phases: [{ name: 'Luce', days: 7 }, { name: 'Buio', days: 7 }],
}

describe('calendario del mondo', () => {
  it('attraversa mesi diseguali, anni e giorni di 90 minuti senza usare il calendario terrestre', () => {
    expect(calendarDate(definition, 269)).toEqual({ year: 420, month: 1, day: 3, hour: 1, minute: 29 })
    expect(calendarDate(definition, 270)).toEqual({ year: 420, month: 2, day: 1, hour: 0, minute: 0 })
    expect(calendarDate(definition, 450)).toEqual({ year: 421, month: 1, day: 1, hour: 0, minute: 0 })
    expect(formatCalendarTime(definition, 450)).toBe('Ramo, 1 Seme, 421 Era delle Cascate · 00:00')
    expect(calendarTime(definition, { year: 421, month: 2, day: 2, hour: 1, minute: 29 })).toBe(899)
  })

  it('supporta date precedenti al riferimento, anno zero e settimane che continuano oltre l’anno', () => {
    expect(calendarDate(definition, -1)).toEqual({ year: 419, month: 2, day: 2, hour: 1, minute: 29 })
    expect(formatCalendarTime(definition, -90)).toBe('Notte, 2 Fronda, 419 Era delle Cascate · 00:00')
    const d = { ...definition, startingYear: 0 }
    expect(calendarDate(d, -450).year).toBe(-1)
    for (const time of [-1_000_000_000_000, -451, -450, -91, -90, -1, 0, 1, 89, 90, 449, 450, 1_000_000_000_000]) expect(calendarTime(d, calendarDate(d, time))).toBe(time)
  })

  it('ripete sette giorni di luce e sette di buio, indipendentemente dall’anno e dalla settimana', () => {
    expect(calendarPhase(definition, 0)).toBe('Luce · giorno 1 di 7')
    expect(calendarPhase(definition, 7 * 90 - 1)).toBe('Luce · giorno 7 di 7')
    expect(calendarPhase(definition, 7 * 90)).toBe('Buio · giorno 1 di 7')
    expect(calendarPhase(definition, 14 * 90 - 1)).toBe('Buio · giorno 7 di 7')
    expect(calendarPhase(definition, 14 * 90)).toBe('Luce · giorno 1 di 7')
    expect(calendarPhase(definition, -1)).toBe('Buio · giorno 7 di 7')
    expect(calendarPhase(defaultCalendarDefinition(), 0)).toBeNull()
  })

  it.each([
    { year: 420, month: 0, day: 1, hour: 0, minute: 0 },
    { year: 420, month: 3, day: 1, hour: 0, minute: 0 },
    { year: 420, month: 2, day: 3, hour: 0, minute: 0 },
    { year: 420, month: 1, day: 1, hour: 1, minute: 30 },
    { year: 420, month: 1, day: 1, hour: 0, minute: 60 },
    { year: 420.5, month: 1, day: 1, hour: 0, minute: 0 },
    { year: Number.NaN, month: 1, day: 1, hour: 0, minute: 0 },
    { year: Number.MAX_SAFE_INTEGER, month: 1, day: 1, hour: 0, minute: 0 },
  ])('rifiuta date inesistenti o fuori intervallo: %j', (date) => expect(() => calendarTime(definition, date)).toThrow())

  it.each([
    null, {}, { definition, now: Infinity, entries: [] },
    { definition: { ...definition, months: [] }, now: 0, entries: [] },
    { definition: { ...definition, weekdays: [''] }, now: 0, entries: [] },
    { definition: { ...definition, phases: [{ name: 'Buio', days: 0 }] }, now: 0, entries: [] },
    { definition: { ...definition, minutesPerDay: 1.5 }, now: 0, entries: [] },
    { definition, now: 0, entries: [{ id: 'a', title: 'Viaggio', start: 10, end: 9, participants: '', notes: '' }] },
  ])('rifiuta dati malformati senza normalizzarli: %j', (raw) => expect(() => validateCampaignCalendar(raw)).toThrow())

  it('filtra per sovrapposizione inclusiva e contenuto; restituisce una copia ordinata', () => {
    const entry = (id: string, start: number, end: number): CalendarEntry => ({ id, start, end, title: 'Viaggio', participants: 'Aelar', notes: 'Verso le cascate' })
    const entries = [entry('late', 20, 30), entry('spanning', -10, 40), entry('point', 10, 10), entry('early', -30, -20)]
    expect(calendarEntries(entries, '', 10, 20).map((e) => e.id)).toEqual(['spanning', 'point', 'late'])
    expect(calendarEntries(entries, 'AELAR', 11, 19).map((e) => e.id)).toEqual(['spanning'])
    expect(calendarEntries(entries, 'cascate')).toHaveLength(4)
    expect(calendarEntries(entries, 'nessuno')).toEqual([])
    expect(entries[0].id).toBe('late')
  })
})
