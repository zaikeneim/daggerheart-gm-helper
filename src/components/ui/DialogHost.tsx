import { useEffect, useId, useRef, useState } from 'react'
import { dismissNotice, settleDialog, useDialogs, type PendingDialog } from './dialogStore.ts'
import { isTopLayer, useDialogLayer } from './layers.ts'
import { Icon } from './Icon.tsx'
import { t } from '../../i18n/i18n.ts'

/** Esc annulla il dialogo solo se è la finestra in cima */
function useEscapeToCancel(layer: string) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopLayer(layer)) settleDialog(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [layer])
}

function ConfirmBox({ dialog }: { dialog: Extract<PendingDialog, { kind: 'confirm' }> }) {
  const ref = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const okRef = useRef<HTMLButtonElement>(null)
  const layer = useDialogLayer(ref)
  const titleId = useId()
  const messageId = useId()
  useEscapeToCancel(layer)
  useEffect(() => {
    ;(dialog.danger ? cancelRef : okRef).current?.focus()
  }, [dialog.danger])
  return (
    <div className="modal-backdrop top">
      <div ref={ref} className="modal narrow" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={dialog.message ? messageId : undefined} tabIndex={-1}>
        <h3 id={titleId}>{dialog.title}</h3>
        {dialog.message && (
          <p id={messageId} style={{ margin: 0, whiteSpace: 'pre-line' }}>
            {dialog.message}
          </p>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button ref={cancelRef} className="ghost" onClick={() => settleDialog(false)}>
            {dialog.cancelLabel ?? t('Annulla')}
          </button>
          <button ref={okRef} className={dialog.danger ? 'danger' : 'primary'} onClick={() => settleDialog(true)}>
            {dialog.confirmLabel ?? t('Conferma')}
          </button>
        </div>
      </div>
    </div>
  )
}

function PromptBox({ dialog }: { dialog: Extract<PendingDialog, { kind: 'prompt' }> }) {
  const ref = useRef<HTMLDivElement>(null)
  const layer = useDialogLayer(ref)
  const titleId = useId()
  const [value, setValue] = useState(dialog.defaultValue ?? '')
  useEscapeToCancel(layer)
  return (
    <div className="modal-backdrop top">
      <form
        ref={ref as React.RefObject<HTMLFormElement & HTMLDivElement>}
        className="modal narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) settleDialog(value.trim())
        }}
      >
        <h3 id={titleId}>{dialog.title}</h3>
        <label className="field">
          <span>{dialog.label}</span>
          <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="ghost" onClick={() => settleDialog(null)}>
            {t('Annulla')}
          </button>
          <button type="submit" className="primary" disabled={!value.trim()}>
            {dialog.confirmLabel ?? t('OK')}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Dialoghi e notifiche dell'app: va montato una volta, in fondo all'interfaccia */
export function DialogHost() {
  const pending = useDialogs((s) => s.pending)
  const notices = useDialogs((s) => s.notices)
  return (
    <>
      {pending?.kind === 'confirm' && <ConfirmBox dialog={pending} />}
      {pending?.kind === 'prompt' && <PromptBox dialog={pending} />}
      <div className="notices" aria-live="polite">
        {notices.map((n) => (
          <div key={n.id} className={`notice ${n.kind}`} role={n.kind === 'error' ? 'alert' : 'status'}>
            <span>{n.text}</span>
            {n.action && (
              <button
                className="small"
                onClick={() => {
                  n.action!.run()
                  dismissNotice(n.id)
                }}
              >
                {n.action.label}
              </button>
            )}
            <button className="small ghost" onClick={() => dismissNotice(n.id)} aria-label={t('Chiudi la notifica')}>
              <Icon name="close" />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
