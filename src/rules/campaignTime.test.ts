import { describe, expect, it } from 'vitest'
import { defaultCalendarDefinition, type CampaignCalendar } from './campaignCalendar.ts'
import { advanceCalendarForEvent, CALENDAR_EVENT_LIMITS, nationWeeksDue, settleNationWeek, type CalendarTimeEvent } from './campaignTime.ts'

const calendar = (now = 0): CampaignCalendar => ({ definition: { ...defaultCalendarDefinition(), startingYear: 0, minutesPerDay: 90, weekdays: ['Alba', 'Ramo', 'Foglia', 'Notte'], months: [{ name: 'Seme', days: 3 }, { name: 'Fronda', days: 2 }] }, now, entries: [{ id: 'past', title: 'Un evento passato', participants: 'Gruppo', notes: 'Fatto già stabilito', start: -100, end: -90 }] })
const event = (id = 'travel'): CalendarTimeEvent => ({ id, durationMinutes: 270, title: 'Viaggio al santuario', participants: 'Gruppo', notes: 'Attraversano la foresta.' })

describe('tempo del mondo per eventi confermati', () => {
  it('registra un periodo attraversando giorni e anni propri del mondo senza mutare gli input', () => {
    const current = calendar(400), before = structuredClone(current), request = event()
    const result = advanceCalendarForEvent(current, request)
    expect(result.problem).toBeUndefined()
    expect(result.calendar!.now).toBe(670)
    expect(result.calendar!.entries).toEqual([...before.entries, { id: 'travel', title: request.title, participants: request.participants, notes: request.notes, start: 400, end: 670 }])
    expect(result.calendar!.resolvedEventIds).toEqual(['travel'])
    expect(current).toEqual(before)
    result.calendar!.definition.months[0].name = 'Modifica locale'
    result.calendar!.entries[0].notes = 'Un altro testo'
    expect(current).toEqual(before)
  })

  it('ammette durata zero e date precedenti all’origine, con una sola ricevuta', () => {
    const result = advanceCalendarForEvent(calendar(-120), { ...event(), durationMinutes: 0 })
    expect(result.calendar!.now).toBe(-120)
    expect(result.calendar!.entries.at(-1)).toMatchObject({ start: -120, end: -120 })
    expect(advanceCalendarForEvent(result.calendar!, event()).calendar).toBeUndefined()
    expect(advanceCalendarForEvent(calendar(-120), event('cross-origin')).calendar!.now).toBe(150)
  })

  it('conserva marker e attività e rifiuta collisioni con ricevute o attività preesistenti', () => {
    const current = { ...calendar(), nationWeek: 8, resolvedEventIds: ['already'] }
    expect(advanceCalendarForEvent(current, event('already')).calendar).toBeUndefined()
    expect(advanceCalendarForEvent(current, event('past')).calendar).toBeUndefined()
    expect(advanceCalendarForEvent(current, event()).calendar?.nationWeek).toBe(8)
  })

  it('limita le ricevute recenti a 200 senza permettere replay degli eventi più vecchi', () => {
    let current = calendar()
    for (let i = 0; i <= CALENDAR_EVENT_LIMITS.receipts; i++) current = advanceCalendarForEvent(current, { ...event(`e-${i}`), durationMinutes: 0 }).calendar!
    expect(current.resolvedEventIds).toHaveLength(200)
    expect(current.resolvedEventIds).not.toContain('e-0')
    expect(current.entries).toHaveLength(202)
    expect(advanceCalendarForEvent(current, event('e-0')).calendar).toBeUndefined()
  })

  it.each([
    { id: '' }, { id: ' padded ' }, { id: 'i'.repeat(161) }, { title: ' ' }, { title: 't'.repeat(161) },
    { durationMinutes: -1 }, { durationMinutes: 0.5 }, { durationMinutes: Infinity }, { durationMinutes: NaN }, { durationMinutes: Number.MAX_SAFE_INTEGER + 1 },
    { participants: null }, { participants: 'p'.repeat(2001) }, { notes: false }, { notes: 'n'.repeat(20001) },
  ])('rifiuta eventi non validi senza avanzamenti o periodi parziali: %j', (patch) => {
    const current = calendar(), before = structuredClone(current)
    const result = advanceCalendarForEvent(current, { ...event(), ...patch } as CalendarTimeEvent)
    expect(result.calendar).toBeUndefined()
    expect(result.problem).toBeTruthy()
    expect(current).toEqual(before)
  })

  it('rifiuta overflow numerici e superamento del limite del calendario', () => {
    const current = calendar(1_000_000_000_000)
    expect(advanceCalendarForEvent(current, { ...event(), durationMinutes: 1 }).calendar).toBeUndefined()
    expect(advanceCalendarForEvent(current, { ...event(), durationMinutes: Number.MAX_SAFE_INTEGER }).calendar).toBeUndefined()
    expect(current.entries).toHaveLength(1)
  })
})

describe('settimana delle nazioni collegata al calendario', () => {
  it('usa quattro giorni di 90 minuti, con origine zero anche quando l’anno iniziale è zero', () => {
    expect(nationWeeksDue(calendar(359))).toBe(0)
    expect(nationWeeksDue(calendar(360))).toBe(1)
    expect(nationWeeksDue(calendar(740))).toBe(2)
    expect(nationWeeksDue(calendar(-1))).toBe(0)
    expect(nationWeeksDue({ ...calendar(740), nationWeek: 1 })).toBe(1)
  })

  it('risolve settimane arretrate una alla volta senza spostare il tempo', () => {
    const current = calendar(740), before = structuredClone(current)
    const first = settleNationWeek(current, 'week-1').calendar!
    expect(first.now).toBe(740)
    expect(first.nationWeek).toBe(1)
    expect(first.entries.at(-1)).toMatchObject({ id: 'week-1', start: 740, end: 740 })
    expect(nationWeeksDue(first)).toBe(1)
    const second = settleNationWeek(first, 'week-2').calendar!
    expect(second.now).toBe(740)
    expect(second.nationWeek).toBe(2)
    expect(nationWeeksDue(second)).toBe(0)
    expect(current).toEqual(before)
    expect(settleNationWeek(second, 'week-1').calendar).toBeUndefined()
  })

  it('se non ci sono arretrati avanza un’intera settimana e la risolve una sola volta', () => {
    const first = settleNationWeek(calendar(20), 'week-next').calendar!
    expect(first.now).toBe(380)
    expect(first.nationWeek).toBe(1)
    expect(first.entries.at(-1)).toMatchObject({ start: 20, end: 380 })
    expect(nationWeeksDue(first)).toBe(0)
    expect(settleNationWeek(first, 'week-next').calendar).toBeUndefined()
    const second = settleNationWeek(first, 'week-after').calendar!
    expect(second.now).toBe(740)
    expect(second.nationWeek).toBe(2)
  })

  it('un riavvolgimento conserva il marker e blocca conseguenze delle fazioni già risolte', () => {
    const rewound = { ...calendar(20), nationWeek: 2 }
    expect(nationWeeksDue(rewound)).toBe(0)
    expect(settleNationWeek(rewound, 'replayed-week').problem).toContain('riavvolto')
    expect(rewound.nationWeek).toBe(2)
    const caughtUp = advanceCalendarForEvent(rewound, { ...event('later'), durationMinutes: 720 }).calendar!
    expect(caughtUp.nationWeek).toBe(2)
    expect(nationWeeksDue(caughtUp)).toBe(0)
    expect(settleNationWeek(caughtUp, 'new-week').calendar).toMatchObject({ now: 1100, nationWeek: 3 })
  })

  it('rifiuta settimane prima dell’origine o senza identità e non modifica il calendario', () => {
    expect(settleNationWeek(calendar(-1), 'week').calendar).toBeUndefined()
    expect(settleNationWeek(calendar(), '').calendar).toBeUndefined()
    expect(settleNationWeek(calendar(), 'past').calendar).toBeUndefined()
  })

  it.each([
    null, {}, { ...calendar(), now: Infinity }, { ...calendar(), now: -1_000_000_000_001 },
    { ...calendar(), definition: { ...calendar().definition, weekdays: [] } },
    { ...calendar(), definition: { ...calendar().definition, minutesPerDay: 0 } },
    { ...calendar(), resolvedEventIds: ['duplicate', 'duplicate'] }, { ...calendar(), resolvedEventIds: [''] },
    { ...calendar(), resolvedEventIds: Array.from({ length: 201 }, (_, i) => `e${i}`) },
    { ...calendar(), resolvedEventIds: new Array(2) }, { ...calendar(), resolvedEventIds: {} },
    { ...calendar(), nationWeek: -1 }, { ...calendar(), nationWeek: 0.5 }, { ...calendar(), nationWeek: Infinity },
    { ...calendar(), nationWeek: Number.MAX_SAFE_INTEGER + 1 },
  ])('rifiuta stato importato non valido: %j', (raw) => {
    const malformed = raw as CampaignCalendar
    expect(() => nationWeeksDue(malformed)).toThrow()
    expect(advanceCalendarForEvent(malformed, event()).calendar).toBeUndefined()
    expect(settleNationWeek(malformed, 'week').calendar).toBeUndefined()
  })
})
