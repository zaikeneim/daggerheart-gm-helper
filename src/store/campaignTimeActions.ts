import type { Countdown } from '../types.ts'
import { settleNationWeek } from '../rules/campaignTime.ts'
import { advanceWeek } from '../rules/fiveBanners.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { withRestUndo } from './undo.ts'
import { LOG_LIMIT, uid, useStore } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

export interface NationWeekCommandResult { note?: string; completed?: Countdown[]; problem?: string }

/** Convalida obiettivi e tempo prima di pubblicarli insieme, in un solo passo annullabile. */
export function advanceNationWeek(expected: string, choices: Record<string, string | null>, eventId: string): NationWeekCommandResult {
  const stale = rollCommandProblem(expected)
  if (stale) return { problem: stale }
  if (!choices || typeof choices !== 'object' || Array.isArray(choices) || Object.values(choices).some((id) => id !== null && typeof id !== 'string')) return { problem: t('Scelte degli obiettivi non valide.') }
  if (typeof eventId !== 'string' || !eventId.trim() || eventId !== eventId.trim() || eventId.length > 160) return { problem: t('Identità della settimana non valida.') }
  const state = useStore.getState()
  try {
    const objectives = advanceWeek(state.countdowns, choices)
    if (!objectives.countdowns || !objectives.lines || !objectives.completed) return { problem: objectives.problem ?? t('Obiettivi della settimana non risolti.') }
    const time = state.campaign.calendar === undefined ? undefined : settleNationWeek(state.campaign.calendar, eventId)
    if (time && !time.calendar) return { problem: time.problem ?? t('Settimana non registrata nel calendario.') }
    const note = t('Settimana in gioco · {v}', { v: objectives.lines.join('; ') })
    const patch = {
      countdowns: objectives.countdowns,
      ...(time?.calendar ? { campaign: { ...state.campaign, calendar: time.calendar } } : {}),
      log: [{ id: uid('nation-week'), ts: Date.now(), kind: 'countdown' as const, text: note }, ...state.log].slice(0, LOG_LIMIT),
    }
    withRestUndo(() => useStore.setState(patch), useStore, ['calendar'], t('Settimana delle nazioni'))
    return { note, completed: objectives.completed }
  } catch (error) { return { problem: error instanceof Error ? error.message : t('Settimana delle nazioni non applicata.') } }
}
