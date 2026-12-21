import { validateCampaignCalendar, type CampaignCalendar } from './campaignCalendar.ts'
import { t } from '../i18n/i18n.ts'

export interface CalendarTimeEvent { id: string; durationMinutes: number; title: string; participants: string; notes: string }
export interface CalendarTimeResult { calendar?: CampaignCalendar; problem?: string }
export const CALENDAR_EVENT_LIMITS = { receipts: 200, id: 160, title: 160, participants: 2000, notes: 20000 } as const

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, limit: number, required = false): value is string => typeof value === 'string' && value.length <= limit && (!required || !!value.trim())
const identifier = (value: unknown): value is string => text(value, CALENDAR_EVENT_LIMITS.id, true) && value === value.trim()

/** Anche gli import passano dal controllo del calendario; un riavvolgimento non cancella il marker delle nazioni. */
function validateTimeState(calendar: CampaignCalendar): void {
  validateCampaignCalendar(calendar)
  const ids = calendar.resolvedEventIds
  if (ids !== undefined && (!Array.isArray(ids) || ids.length > CALENDAR_EVENT_LIMITS.receipts || Array.from(ids).some((id) => !identifier(id)) || new Set(ids).size !== ids.length)) throw new Error(t('Ricevute temporali non valide: usa al massimo 200 identificativi distinti.'))
  if (calendar.nationWeek !== undefined && (!Number.isSafeInteger(calendar.nationWeek) || calendar.nationWeek < 0)) throw new Error(t('L’ultima settimana delle nazioni risolta deve essere un intero non negativo.'))
}

function eventProblem(calendar: CampaignCalendar, event: CalendarTimeEvent): string | null {
  if (!object(event) || !identifier(event.id) || !text(event.title, CALENDAR_EVENT_LIMITS.title, true) || !text(event.participants, CALENDAR_EVENT_LIMITS.participants) || !text(event.notes, CALENDAR_EVENT_LIMITS.notes)) return t('Evento temporale non valido: controlla identità, titolo, partecipanti e note.')
  if (!Number.isSafeInteger(event.durationMinutes) || event.durationMinutes < 0) return t('La durata deve essere un numero intero non negativo di minuti.')
  // Le attività conservano la ricevuta anche dopo l’uscita dell’ID dalla finestra degli ultimi 200 eventi.
  if (calendar.resolvedEventIds?.includes(event.id) || calendar.entries.some((entry) => entry.id === event.id)) return t('Questo evento temporale è già stato risolto o usa l’identità di un’attività esistente.')
  return null
}

/** Avanza il solo tempo del mondo e registra il periodo in una nuova copia, oppure non produce alcun dato. */
export function advanceCalendarForEvent(calendar: CampaignCalendar, event: CalendarTimeEvent): CalendarTimeResult {
  try {
    validateTimeState(calendar)
    const problem = eventProblem(calendar, event)
    if (problem) return { problem }
    const next = structuredClone(calendar), end = calendar.now + event.durationMinutes
    if (!Number.isSafeInteger(end)) return { problem: t('La durata porta il calendario fuori dall’intervallo supportato.') }
    next.now = end
    next.entries.push({ id: event.id, title: event.title, participants: event.participants, notes: event.notes, start: calendar.now, end })
    next.resolvedEventIds = [...(calendar.resolvedEventIds ?? []), event.id].slice(-CALENDAR_EVENT_LIMITS.receipts)
    validateTimeState(next)
    return { calendar: next }
  } catch (error) { return { problem: error instanceof Error ? error.message : t('Avanzamento temporale non valido.') } }
}

/** Settimane intere dall’origine zero, secondo la settimana del mondo; nessuna ipotesi di sette giorni. */
export function nationWeeksDue(calendar: CampaignCalendar): number {
  validateTimeState(calendar)
  const minutes = calendar.definition.weekdays.length * calendar.definition.minutesPerDay
  return Math.max(0, Math.floor(calendar.now / minutes) - (calendar.nationWeek ?? 0))
}

/** Risolve un arretrato senza spostare la data; a calendario aggiornato fa trascorrere una nuova settimana. */
export function settleNationWeek(calendar: CampaignCalendar, eventId: string): CalendarTimeResult {
  try {
    const due = nationWeeksDue(calendar)
    if (calendar.now < 0) return { problem: t('Le settimane delle nazioni si risolvono dall’origine del calendario in avanti.') }
    const minutes = calendar.definition.weekdays.length * calendar.definition.minutesPerDay
    const current = Math.floor(calendar.now / minutes), previous = calendar.nationWeek ?? 0
    if (current < previous) return { problem: t('Il calendario è stato riavvolto: queste settimane delle nazioni sono già state risolte. Raggiungi la settimana già registrata prima di avanzare le fazioni.') }
    const week = previous + 1
    if (!Number.isSafeInteger(week)) return { problem: t('Numero della settimana delle nazioni fuori intervallo.') }
    const result = advanceCalendarForEvent(calendar, { id: eventId, durationMinutes: due > 0 ? 0 : minutes, title: t('Settimana delle nazioni'), participants: t('Nazioni della campagna'), notes: t('Risolta la settimana {week} delle nazioni.{due}', { week, due: due > 0 ? t(' Arretrato: data corrente conservata.') : '' }) })
    if (!result.calendar) return result
    result.calendar.nationWeek = week
    validateTimeState(result.calendar)
    return result
  } catch (error) { return { problem: error instanceof Error ? error.message : t('Settimana delle nazioni non valida.') } }
}
