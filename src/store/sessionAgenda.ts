import { historyCommandProblem, historyCommandStamp } from './historyCommandGuard.ts'
import { useStore } from './useStore.ts'

export function agendaDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null
}

export const agendaStamp = () => historyCommandStamp('agenda')

/** Un solo aggiornamento della campagna dopo il controllo della bozza e del salvataggio. */
export function saveNextSessionDate(expected: string, value: string | null): string | null {
  if (value !== null && !agendaDate(value)) return 'Scegli una data valida.'
  const changed = historyCommandProblem(expected, 'agenda')
  if (changed) return changed
  useStore.getState().setCampaign({ nextSessionDate: value ?? undefined })
  return null
}
