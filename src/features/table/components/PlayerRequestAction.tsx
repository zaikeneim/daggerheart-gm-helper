import { useState } from 'react'
import type { RollRequest } from '../../../types.ts'
import { RollRequestForm } from '../../../components/RollRequestForm.tsx'
import { DicePanel } from '../../../components/DicePanel.tsx'
import { useStore } from '../../../store/useStore.ts'
import { t } from '../../../i18n/i18n.ts'
import { useTableUi } from '../actions/tableUi.ts'
import type { ActionIntent, SavedResolution } from '../actions/types.ts'

/** Pubblicazione e tiro condividono l'azione; il motore esistente applica e conclude la richiesta. */
export function PlayerRequestAction({ actionId, intent, onReceipt }: { actionId: string; intent: Extract<ActionIntent, { kind: 'player-request' }>; onReceipt: (receipt: SavedResolution) => void }) {
  const request = useStore((state) => state.playerScreen.rollRequest)
  const receipt = useTableUi((state) => state.receipt)
  const [published, setPublished] = useState<RollRequest | null>(() => request && request.id === intent.requestId ? request : null)
  const changed = !!intent.requestId && !published || !!published && request?.id !== published.id && !receipt
  return <section className="stack" aria-label={t('Richiesta ai giocatori')}>
    {changed && <p role="alert">{t('La richiesta non è più attiva o è stata sostituita. Conserva il risultato e avvia una nuova azione.')}</p>}
    <fieldset className="table-preparation" disabled={changed}>
      <RollRequestForm initialPcId={intent.pcId} readOnly={!!published || !!intent.requestId} onPublished={(next) => {
        const action = useTableUi.getState().action
        if (action?.id !== actionId) return
        setPublished(next)
        useTableUi.setState({ action: { ...action, intent: { kind: 'player-request', pcId: next.pcId ?? undefined, requestId: next.id } } })
      }} />
      {published && <DicePanel key={published.id} embedded preset={{ pcId: published.pcId ?? '', kind: published.reaction ? 'reaction' : 'action', requestId: published.id }} onClose={() => useTableUi.setState({ suspended: true })} onReceipt={onReceipt} />}
    </fieldset>
  </section>
}
