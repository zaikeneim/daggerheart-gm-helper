import { Modal } from '../common.tsx'
import { useStore } from '../../store/useStore.ts'
import { CampaignHistoryModal } from '../campaign/CampaignHistoryModal.tsx'
import { StarsWishesDialog } from '../campaign/StarsWishes.tsx'
import { advanceAfterFeedback, continueSession, useNewSessionFlow } from './newSessionFlowStore.ts'

const set = useNewSessionFlow.setState

function ContextChanged({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Sessione cambiata" onClose={onClose}>
      <p role="alert">La campagna o la sessione è cambiata. Chiudi il promemoria e riprova.</p>
      <button onClick={onClose}>Chiudi il promemoria</button>
    </Modal>
  )
}

/** Montato una volta in App, come DialogHost: mostra i passi richiesti da `requestNewSession`. */
export function NewSessionFlowHost() {
  const { archive, feedback } = useNewSessionFlow()
  const campaignId = useStore((s) => s.activeCampaignId)
  const session = useStore((s) => s.session)
  const archiveChanged = archive !== null && (archive.campaignId !== campaignId || archive.session !== session)
  const feedbackChanged = feedback !== null && (feedback.campaignId !== campaignId || feedback.session !== session)
  const closeArchive = () => set({ archive: null })
  const closeFeedback = () => set({ feedback: null })

  return (
    <>
      {archive && archiveChanged && <ContextChanged onClose={closeArchive} />}
      {archive && !archiveChanged && archive.stage === 'prompt' && (
        <Modal title="Archiviare prima della nuova sessione?" onClose={closeArchive}>
          <div className="stack">
            <p>La sessione {archive.session} non è ancora nello storico. Puoi archiviarla oppure iniziare la successiva conservando note e diario.</p>
            <div className="row">
              <button className="primary" onClick={() => {
                const state = useStore.getState()
                if (state.activeCampaignId === archive.campaignId && state.session === archive.session) set({ archive: { ...archive, stage: 'archive' } })
              }}>Archivia e continua</button>
              <button onClick={() => continueSession(archive)}>Continua senza archiviare</button>
              <button className="ghost" onClick={closeArchive}>Annulla</button>
            </div>
          </div>
        </Modal>
      )}
      {archive && !archiveChanged && archive.stage === 'archive' && (
        <CampaignHistoryModal
          initial={{ session: archive.session, title: `Sessione ${archive.session}`, playerRecap: '', gmNotes: archive.gmNotes }}
          logDraft={archive.logDraft}
          offerSnapshot
          onClose={closeArchive}
          onSaved={(entryId) => continueSession(archive, entryId)}
        />
      )}
      {feedback && feedbackChanged && <ContextChanged onClose={closeFeedback} />}
      {feedback && !feedbackChanged && !feedback.collecting && (
        <Modal title={`Stelle e desideri della sessione ${feedback.session}?`} onClose={closeFeedback}>
          <div className="stack">
            <p>Prima di chiudere la sessione, un giro di stelle (cosa vi è piaciuto) e uno di desideri (cosa vorreste nelle prossime sessioni), GM compreso.</p>
            <div className="row">
              <button className="primary" onClick={() => set({ feedback: { ...feedback, collecting: true } })}>Raccogli e continua</button>
              <button onClick={() => advanceAfterFeedback(feedback)}>Salta per questa volta</button>
              <button className="ghost" onClick={closeFeedback}>Annulla</button>
            </div>
            <small className="muted">Il promemoria si disattiva da Dati e backup, nelle impostazioni della campagna.</small>
          </div>
        </Modal>
      )}
      {feedback && !feedbackChanged && feedback.collecting && (
        <StarsWishesDialog
          session={feedback.session}
          onClose={() => set((current) => (current.feedback?.collecting ? { feedback: null } : current))}
          onSaved={() => advanceAfterFeedback(feedback)}
        />
      )}
    </>
  )
}
