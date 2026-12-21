import { useStore } from '../../../store/useStore.ts'
import { t } from '../../../i18n/i18n.ts'
import type { SavedResolution } from '../actions/types.ts'

export function EnvironmentReceipt({ receipt }: { receipt: SavedResolution }) {
  const present = useStore((state) => state.log.some((entry) => entry.id === receipt.eventId))
  return <div className="stack tight"><p role="status">{present ? receipt.outcome : t('Evento ambientale non più presente nel diario. Verifica Annulla e lo stato attuale prima di iniziare una nuova mossa.')}</p><small>{t('Ricevuta dell’evento. Annulla e Ripristina modificano le risorse, non questa ricevuta.')}</small></div>
}
