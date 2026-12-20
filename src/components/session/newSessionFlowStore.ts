import { create } from 'zustand'
import { notify } from '../ui/dialogStore.ts'
import { useStore } from '../../store/useStore.ts'
import { historyCommandProblem, historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { currentSessionEvents, draftRecapFromLog } from '../../rules/sessionLog.ts'
import { feedbackRecorded } from '../../rules/starsWishes.ts'

/**
 * Avvio di una nuova sessione, uguale da ogni punto dell'app (Sessione, Dati, Command Palette):
 * promemoria facoltativo per archiviare la sessione che si chiude, poi Stelle e desideri, poi `newSession()`.
 * Ogni passo ricontrolla che campagna e sessione non siano cambiate nel frattempo.
 */

interface ArchivePrompt {
  campaignId: string
  session: number
  gmNotes: string
  logDraft: string
  stage: 'prompt' | 'archive'
}

interface FeedbackPrompt {
  campaignId: string
  session: number
  collecting: boolean
}

export const useNewSessionFlow = create<{ archive: ArchivePrompt | null; feedback: FeedbackPrompt | null }>(() => ({ archive: null, feedback: null }))

const set = useNewSessionFlow.setState
const CHANGED = 'La campagna o la sessione è cambiata. La nuova sessione non è stata avviata.'

function beginSession() {
  if (historyCommandProblem(historyCommandStamp('sessione'), 'sessione')) {
    notify('Impossibile avviare la sessione con il salvataggio corrente. Ricarica la pagina e riprova.', { kind: 'warning' })
    return
  }
  useStore.getState().newSession()
}

/** Propone stelle e desideri della sessione che si chiude, se non ancora raccolti; poi avanza. */
function feedbackThenNewSession() {
  const state = useStore.getState()
  if (state.settings.starsWishesBeforeNewSession === false || feedbackRecorded(state.campaign.history ?? [], state.session)) {
    set({ feedback: null })
    beginSession()
    return
  }
  set({ feedback: { campaignId: state.activeCampaignId, session: state.session, collecting: false } })
}

export function advanceAfterFeedback(prompt: FeedbackPrompt) {
  const state = useStore.getState()
  set({ feedback: null })
  if (state.activeCampaignId !== prompt.campaignId || state.session !== prompt.session) return void notify(CHANGED, { kind: 'warning' })
  beginSession()
}

export function continueSession(prompt: ArchivePrompt, entryId?: string) {
  const state = useStore.getState()
  set({ archive: null })
  if (state.activeCampaignId !== prompt.campaignId || state.session !== prompt.session) return void notify(CHANGED, { kind: 'warning' })
  if (entryId && !state.campaign.history.some((entry) => entry.id === entryId && entry.session === prompt.session)) {
    return void notify('La voce è stata archiviata per un’altra sessione. La sessione corrente resta invariata.', { kind: 'info' })
  }
  feedbackThenNewSession()
}

/** Avvia una nuova sessione passando per i promemoria attivi nelle impostazioni della campagna. */
export function requestNewSession() {
  const state = useStore.getState()
  if (!state.settings.archiveBeforeNewSession || state.campaign.history.some((entry) => entry.session === state.session)) {
    feedbackThenNewSession()
    return
  }
  set({
    archive: {
      campaignId: state.activeCampaignId,
      session: state.session,
      gmNotes: state.notes,
      logDraft: draftRecapFromLog(currentSessionEvents(state.log)),
      stage: 'prompt',
    },
  })
}
