import { journeyEncountersAvailable, prepareJourneyEncounter, settleJourneyEncounter, type JourneyEncounterConfirmation, type JourneyEncounterDraft, type JourneyEncounterRequest } from '../rules/journeyEncounters.ts'
import type { Rng } from '../rules/dice.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { withRestUndo } from './undo.ts'
import { advanceCalendarForEvent } from '../rules/campaignTime.ts'
import { t } from '../i18n/i18n.ts'

export function prepareJourneyEncounterCommand(expected: string, request: JourneyEncounterRequest, rng: Rng = Math.random): { draft?: JourneyEncounterDraft; problem?: string } {
  const problem = rollCommandProblem(expected)
  if (problem) return { problem }
  if (!journeyEncountersAvailable(useStore.getState().campaign)) return { problem: t('Il controllo degli incontri richiede il modello Cammino verso l’Orizzonte.') }
  return prepareJourneyEncounter(request, rng)
}

export function applyJourneyEncounter(expected: string, draft: JourneyEncounterDraft, request: JourneyEncounterConfirmation & { calendar?: { eventId: string; days: number } }): { note?: string; problem?: string } {
  const problem = rollCommandProblem(expected)
  if (problem) return { problem }
  const state = useStore.getState()
  if (!journeyEncountersAvailable(state.campaign)) return { problem: t('Il modello di campagna non ammette questo controllo degli incontri.') }
  const result = settleJourneyEncounter(draft, state.fear, request)
  if (result.fear === undefined || !result.note) return { problem: result.problem }
  let calendar = state.campaign.calendar
  if (request.calendar !== undefined) {
    if (!calendar || !request.calendar || !Number.isSafeInteger(request.calendar.days) || request.calendar.days < 0) return { problem: t('Conferma una durata intera non negativa e un calendario disponibile.') }
    const time = advanceCalendarForEvent(calendar, { id: request.calendar.eventId, durationMinutes: request.calendar.days * calendar.definition.minutesPerDay, title: t('Esagono di viaggio'), participants: state.pcs.filter((p) => !p.dead).map((p) => p.name).join(', '), notes: result.note })
    if (!time.calendar) return { problem: time.problem }
    calendar = time.calendar
  }
  withRestUndo(() => useStore.setState({ fear: result.fear!, ...(request.calendar ? { campaign: { ...state.campaign, calendar } } : {}), log: [{ id: uid('journey-encounter'), ts: Date.now(), kind: 'note' as const, text: result.note!, data: { fear: result.fear! - state.fear } }, ...state.log].slice(0, LOG_LIMIT) }), useStore, ['calendar'], t('Esagono di viaggio'))
  return { note: result.note }
}
