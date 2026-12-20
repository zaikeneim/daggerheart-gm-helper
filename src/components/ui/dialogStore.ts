import { create } from 'zustand'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Azione distruttiva: pulsante rosso e focus iniziale su «Annulla» */
  danger?: boolean
}

export interface PromptOptions {
  title: string
  label: string
  defaultValue?: string
  confirmLabel?: string
}

export type NoticeKind = 'success' | 'info' | 'warning' | 'error'

export interface Notice {
  id: number
  kind: NoticeKind
  text: string
  action?: { label: string; run: () => void }
}

export type PendingDialog =
  | ({ kind: 'confirm'; resolve: (ok: boolean) => void } & ConfirmOptions)
  | ({ kind: 'prompt'; resolve: (value: string | null) => void } & PromptOptions)

interface DialogState {
  pending: PendingDialog | null
  notices: Notice[]
}

/** Dialoghi e notifiche dell'app, al posto di confirm(), alert() e prompt() del browser */
export const useDialogs = create<DialogState>(() => ({ pending: null, notices: [] }))

/** Chiude il dialogo aperto con il valore scelto (false o null = annullato) */
export function settleDialog(value: boolean | string | null): void {
  const pending = useDialogs.getState().pending
  if (!pending) return
  useDialogs.setState({ pending: null })
  if (pending.kind === 'confirm') pending.resolve(value === true)
  else pending.resolve(typeof value === 'string' ? value : null)
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  // un solo dialogo alla volta: quello precedente vale come annullato
  settleDialog(null)
  return new Promise((resolve) => useDialogs.setState({ pending: { kind: 'confirm', resolve, ...options } }))
}

export function promptDialog(options: PromptOptions): Promise<string | null> {
  settleDialog(null)
  return new Promise((resolve) => useDialogs.setState({ pending: { kind: 'prompt', resolve, ...options } }))
}

const DURATION: Record<NoticeKind, number> = { success: 4000, info: 5000, warning: 7000, error: 9000 }
/** Notifiche visibili insieme: le più vecchie lasciano il posto */
const MAX_NOTICES = 4
let nextId = 1

export function notify(text: string, options: { kind?: NoticeKind; action?: Notice['action']; duration?: number } = {}): number {
  const id = nextId++
  const kind = options.kind ?? 'info'
  useDialogs.setState((s) => ({ notices: [...s.notices.slice(-(MAX_NOTICES - 1)), { id, kind, text, action: options.action }] }))
  const duration = options.duration ?? DURATION[kind]
  if (duration > 0) setTimeout(() => dismissNotice(id), duration)
  return id
}

export function dismissNotice(id: number): void {
  useDialogs.setState((s) => ({ notices: s.notices.filter((n) => n.id !== id) }))
}
