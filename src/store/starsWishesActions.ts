import { recordSessionFeedback, setWishStatus, type FeedbackDraft, type WishStatus } from '../rules/starsWishes.ts'
import { historyCommandProblem } from './historyCommandGuard.ts'
import { uid, useStore } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

/** Stelle e desideri: una sola scrittura dello storico, dopo il controllo di campagna e salvataggio persistito. */
export function saveSessionFeedback(expected: string, session: number, stars: FeedbackDraft[], wishes: FeedbackDraft[]): { entryId?: string; problem?: string } {
  const changed = historyCommandProblem(expected)
  if (changed) return { problem: changed }
  const state = useStore.getState()
  const result = recordSessionFeedback(state.campaign.history ?? [], { session, stars, wishes }, uid, Date.now())
  if (!result.history) return { problem: result.problem }
  useStore.getState().setCampaign({ history: result.history })
  const count = stars.filter((s) => s.text.trim()).length, open = wishes.filter((w) => w.text.trim()).length
  useStore.getState().addLog('note', t('Stelle e desideri della sessione {session}: {count} stelle, {open} desideri', { session, count, open }))
  return { entryId: result.entryId }
}

export function changeWishStatus(expected: string, entryId: string, wishId: string, status: WishStatus): string | null {
  const changed = historyCommandProblem(expected)
  if (changed) return changed
  const state = useStore.getState()
  const result = setWishStatus(state.campaign.history ?? [], entryId, wishId, status, state.session, Date.now())
  if (!result.history) return result.problem ?? t('Desiderio non aggiornato.')
  useStore.getState().setCampaign({ history: result.history })
  return null
}
