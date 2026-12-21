import { t } from '../i18n/i18n.ts'
/** Tempo del mondo: minuti trascorsi dal primo giorno dell'anno di riferimento, senza Date terrestre. */
export interface CalendarDefinition {
  eraName: string
  startingYear: number
  months: { name: string; days: number }[]
  weekdays: string[]
  minutesPerDay: number
  /** Ciclo facoltativo di fasi di giorni interi; riparte indipendentemente da mesi e anni. */
  phases: { name: string; days: number }[]
}

export interface CalendarDate { year: number; month: number; day: number; hour: number; minute: number }
export interface CalendarEntry {
  id: string
  title: string
  participants: string
  notes: string
  start: number
  end: number
}
export interface CampaignCalendar {
  definition: CalendarDefinition
  now: number
  entries: CalendarEntry[]
  /** Eventi composti già applicati; le attività conservano anche le ricevute più vecchie. */
  resolvedEventIds?: string[]
  /** Ultima settimana delle nazioni risolta, contata dall'origine del calendario. */
  nationWeek?: number
}

const MAX_TIME = 1_000_000_000_000
const integer = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max
const named = (n: unknown): n is string => typeof n === 'string' && n.trim().length > 0
const mod = (n: number, size: number) => ((n % size) + size) % size

export function defaultCalendarDefinition(): CalendarDefinition {
  return {
    eraName: t('Era della campagna'), startingYear: 1, minutesPerDay: 1440,
    months: Array.from({ length: 12 }, (_, i) => ({ name: t('Mese {i}', { i: i + 1 }), days: 30 })),
    weekdays: [t('Lunedì'), t('Martedì'), t('Mercoledì'), t('Giovedì'), t('Venerdì'), t('Sabato'), t('Domenica')],
    phases: [],
  }
}

export function daysPerYear(definition: CalendarDefinition): number {
  return definition.months.reduce((total, month) => total + month.days, 0)
}

/** Controlla anche i dati importati; nessuna correzione silenziosa delle date o delle attività. */
export function validateCalendarDefinition(raw: unknown): asserts raw is CalendarDefinition {
  const d = raw as CalendarDefinition | null
  if (!d || !named(d.eraName) || !integer(d.startingYear, -1_000_000_000, 1_000_000_000)) throw new Error(t('Indica il nome del sistema di riferimento e un anno iniziale intero valido.'))
  if (!integer(d.minutesPerDay, 1, 60_000)) throw new Error(t('La durata del giorno deve essere tra 1 minuto e 1000 ore, in minuti interi.'))
  if (!Array.isArray(d.months) || !integer(d.months.length, 1, 100) || d.months.some((m) => !m || !named(m.name) || !integer(m.days, 1, 100_000))) throw new Error(t('Servono da 1 a 100 mesi, ciascuno con nome e da 1 a 100000 giorni interi.'))
  if (!Array.isArray(d.weekdays) || !integer(d.weekdays.length, 1, 100) || !d.weekdays.every(named)) throw new Error(t('Servono da 1 a 100 giorni della settimana, ciascuno con un nome.'))
  if (!Array.isArray(d.phases) || d.phases.length > 100 || d.phases.some((p) => !p || !named(p.name) || !integer(p.days, 1, 100_000))) throw new Error(t('Ogni fase del ciclo deve avere nome e da 1 a 100000 giorni interi (massimo 100 fasi).'))
}

export function validateCampaignCalendar(raw: unknown): asserts raw is CampaignCalendar {
  const c = raw as CampaignCalendar | null
  if (!c) throw new Error(t('Calendario non leggibile.'))
  validateCalendarDefinition(c.definition)
  if (!integer(c.now, -MAX_TIME, MAX_TIME) || !Array.isArray(c.entries)) throw new Error(t('Data corrente o attività del calendario non valide.'))
  if (c.resolvedEventIds !== undefined && (!Array.isArray(c.resolvedEventIds) || c.resolvedEventIds.length > 200 || c.resolvedEventIds.some((id) => !named(id) || id.length > 160) || new Set(c.resolvedEventIds).size !== c.resolvedEventIds.length)) throw new Error(t('Ricevute del calendario non valide.'))
  if (c.nationWeek !== undefined && (!Number.isSafeInteger(c.nationWeek) || c.nationWeek < 0)) throw new Error(t('Settimana delle nazioni non valida.'))
  const ids = new Set<string>()
  for (const e of c.entries) {
    if (!e || !named(e.id) || ids.has(e.id) || !named(e.title) || typeof e.participants !== 'string' || typeof e.notes !== 'string' || !integer(e.start, -MAX_TIME, MAX_TIME) || !integer(e.end, -MAX_TIME, MAX_TIME) || e.end < e.start) throw new Error(t('Attività non valida: controlla titolo, inizio e fine del periodo.'))
    ids.add(e.id)
  }
}

export function calendarDate(definition: CalendarDefinition, time: number): CalendarDate {
  const day = Math.floor(time / definition.minutesPerDay)
  const yearDays = daysPerYear(definition)
  let withinYear = mod(day, yearDays)
  let month = 0
  while (withinYear >= definition.months[month].days) withinYear -= definition.months[month++].days
  const withinDay = mod(time, definition.minutesPerDay)
  return { year: definition.startingYear + Math.floor(day / yearDays), month: month + 1, day: withinYear + 1, hour: Math.floor(withinDay / 60), minute: withinDay % 60 }
}

export function calendarTime(definition: CalendarDefinition, date: CalendarDate): number {
  if (!Number.isSafeInteger(date.year) || !integer(date.month, 1, definition.months.length) || !integer(date.day, 1, definition.months[date.month - 1].days) || !integer(date.hour, 0, 999) || !integer(date.minute, 0, 59) || date.hour * 60 + date.minute >= definition.minutesPerDay) throw new Error(t('Data non valida per questo calendario: controlla anno, mese, giorno e orario.'))
  const days = (date.year - definition.startingYear) * daysPerYear(definition) + definition.months.slice(0, date.month - 1).reduce((sum, m) => sum + m.days, 0) + date.day - 1
  const time = days * definition.minutesPerDay + date.hour * 60 + date.minute
  if (!integer(time, -MAX_TIME, MAX_TIME)) throw new Error(t('Data fuori dall’intervallo supportato dal calendario.'))
  return time
}

export function calendarPhase(definition: CalendarDefinition, time: number): string | null {
  const size = definition.phases.reduce((sum, phase) => sum + phase.days, 0)
  if (!size) return null
  let day = mod(Math.floor(time / definition.minutesPerDay), size)
  for (const phase of definition.phases) {
    if (day < phase.days) return t('{name} · giorno {day} di {days}', { name: phase.name, day: day + 1, days: phase.days })
    day -= phase.days
  }
  return null
}

export function formatCalendarTime(definition: CalendarDefinition, time: number): string {
  const date = calendarDate(definition, time)
  const weekday = definition.weekdays[mod(Math.floor(time / definition.minutesPerDay), definition.weekdays.length)]
  return `${weekday}, ${date.day} ${definition.months[date.month - 1].name}, ${date.year} ${definition.eraName} · ${String(date.hour).padStart(2, '0')}:${String(date.minute).padStart(2, '0')}`
}

export function calendarEntries(entries: CalendarEntry[], query: string, from?: number, to?: number): CalendarEntry[] {
  const q = query.trim().toLocaleLowerCase('it')
  return entries.filter((entry) => (from === undefined || entry.end >= from) && (to === undefined || entry.start <= to) && (!q || [entry.title, entry.notes, entry.participants].join('\n').toLocaleLowerCase('it').includes(q)))
    .sort((a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id))
}
