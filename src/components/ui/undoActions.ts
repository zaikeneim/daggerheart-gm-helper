import { redoLast, undoLast } from '../../store/undo.ts'
import { notify } from './dialogStore.ts'
import { t } from '../../i18n/i18n.ts'

/** Annulla l'ultimo passo al tavolo e dice cosa è stato annullato */
export function undoWithNotice(): void {
  const label = undoLast()
  notify(label ? t('Annullato: {label}', { label }) : t('Niente da annullare.'), { kind: 'info' })
}

export function redoWithNotice(): void {
  const label = redoLast()
  notify(label ? t('Ripetuto: {label}', { label }) : t('Nessuna azione da ripetere per lo stato attuale del tavolo.'), { kind: 'info' })
}

/** Notifica di un'azione al tavolo con il pulsante «Annulla» */
export function notifyUndoable(text: string): void {
  notify(text, { kind: 'success', action: { label: t('Annulla'), run: undoWithNotice } })
}
