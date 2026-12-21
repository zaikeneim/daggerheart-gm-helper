import type { CampaignHistoryEntry } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Stelle e desideri (Stars and Wishes, tecnica di Lu Quade): a fine sessione ognuno, GM compreso, dice prima un
 * momento che ha apprezzato e poi un desiderio per le sessioni future. I desideri restano aperti finché il GM non
 * li esaudisce o li lascia cadere, così entrano nella preparazione delle sessioni successive.
 */
export interface SessionStar {
  id: string
  /** Chi la dà: nome del giocatore o «GM»; vuoto = anonima */
  from: string
  fromPcId?: string
  /** Personaggio a cui è dedicata, se la stella premia il momento di un altro giocatore */
  toPcId?: string
  text: string
}
export type WishStatus = 'open' | 'granted' | 'dropped'
export interface SessionWish {
  id: string
  from: string
  fromPcId?: string
  text: string
  status: WishStatus
  /** Sessione in cui è stato esaudito o lasciato cadere */
  resolvedSession?: number
}
export interface SessionFeedback { stars: SessionStar[]; wishes: SessionWish[]; recordedAt: number }
export interface FeedbackDraft { from: string; fromPcId?: string; toPcId?: string; text: string }

export const FEEDBACK_LIMITS = { entries: 40, text: 600, from: 80, id: 160 } as const
export const WISH_STATUS_LABEL: Record<WishStatus, string> = { open: 'aperto', granted: 'esaudito', dropped: t('lasciato cadere') }

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const id = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= FEEDBACK_LIMITS.id
const text = (value: unknown, max: number): string | undefined => typeof value === 'string' && value.trim().length <= max ? value.trim() : undefined
const session = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 100000

function readStar(value: unknown): SessionStar | undefined {
  if (!object(value) || !id(value.id)) return undefined
  const body = text(value.text, FEEDBACK_LIMITS.text), from = text(value.from, FEEDBACK_LIMITS.from)
  if (!body || from === undefined) return undefined
  return { id: value.id, from, text: body, ...(id(value.fromPcId) ? { fromPcId: value.fromPcId } : {}), ...(id(value.toPcId) ? { toPcId: value.toPcId } : {}) }
}
function readWish(value: unknown): SessionWish | undefined {
  if (!object(value) || !id(value.id)) return undefined
  const body = text(value.text, FEEDBACK_LIMITS.text), from = text(value.from, FEEDBACK_LIMITS.from)
  if (!body || from === undefined || !['open', 'granted', 'dropped'].includes(value.status as string)) return undefined
  const status = value.status as WishStatus
  return { id: value.id, from, text: body, status, ...(id(value.fromPcId) ? { fromPcId: value.fromPcId } : {}), ...(status !== 'open' && session(value.resolvedSession) ? { resolvedSession: value.resolvedSession } : {}) }
}

/** Lettura difensiva di dati salvati o importati: le voci non valide si scartano, il resto resta. */
export function sessionFeedback(entry: Pick<CampaignHistoryEntry, 'feedback'> | null | undefined): SessionFeedback | undefined {
  const raw = entry?.feedback as unknown
  if (!object(raw)) return undefined
  const stars = Array.isArray(raw.stars) ? raw.stars.slice(0, FEEDBACK_LIMITS.entries).map(readStar).filter((s): s is SessionStar => !!s) : []
  const wishes = Array.isArray(raw.wishes) ? raw.wishes.slice(0, FEEDBACK_LIMITS.entries).map(readWish).filter((w): w is SessionWish => !!w) : []
  if (!stars.length && !wishes.length) return undefined
  return { stars, wishes, recordedAt: Number.isSafeInteger(raw.recordedAt) ? raw.recordedAt as number : 0 }
}

/** Voce dello storico di riferimento per una sessione: la più recente con quel numero. */
export function sessionEntry(history: CampaignHistoryEntry[], number: number): CampaignHistoryEntry | undefined {
  return [...history].filter((h) => h.session === number).sort((a, b) => b.createdAt - a.createdAt)[0]
}

export const feedbackRecorded = (history: CampaignHistoryEntry[], number: number): boolean => history.some((h) => h.session === number && !!sessionFeedback(h))

function drafts(list: FeedbackDraft[], label: string): { items?: FeedbackDraft[]; problem?: string } {
  if (!Array.isArray(list) || list.length > FEEDBACK_LIMITS.entries) return { problem: t('Troppe voci fra {label}.', { label }) }
  const items: FeedbackDraft[] = []
  for (const entry of list) {
    if (!object(entry)) return { problem: t('Voce non valida fra {label}.', { label }) }
    const body = text(entry.text, FEEDBACK_LIMITS.text), from = text(entry.from, FEEDBACK_LIMITS.from)
    if (body === undefined || from === undefined) return { problem: t('Testo troppo lungo fra {label} (massimo {text} caratteri, nome {from}).', { label, text: FEEDBACK_LIMITS.text, from: FEEDBACK_LIMITS.from }) }
    if (!body) continue
    items.push({ from, text: body, ...(id(entry.fromPcId) ? { fromPcId: entry.fromPcId } : {}), ...(id(entry.toPcId) ? { toPcId: entry.toPcId } : {}) })
  }
  return { items }
}

/**
 * Registra stelle e desideri della sessione. Se la sessione non è ancora nello storico crea la voce. Rieseguito sulla
 * stessa sessione sostituisce le stelle e aggiorna i desideri dello stesso autore, conservando quelli già esauditi.
 */
export function recordSessionFeedback(history: CampaignHistoryEntry[], input: { session: number; stars: FeedbackDraft[]; wishes: FeedbackDraft[] }, makeId: (prefix: string) => string, now: number): { history?: CampaignHistoryEntry[]; entryId?: string; problem?: string } {
  if (!session(input.session) || input.session < 1) return { problem: t('Numero di sessione non valido.') }
  const stars = drafts(input.stars, t('le stelle')), wishes = drafts(input.wishes, t('i desideri'))
  if (!stars.items || !wishes.items) return { problem: stars.problem ?? wishes.problem }
  if (!stars.items.length && !wishes.items.length) return { problem: t('Scrivi almeno una stella o un desiderio.') }
  const existing = sessionEntry(history, input.session), previous = sessionFeedback(existing)
  const resolved = (previous?.wishes ?? []).filter((w) => w.status !== 'open')
  const feedback: SessionFeedback = {
    stars: stars.items.map((s) => ({ id: makeId('star'), ...s })),
    wishes: [...resolved, ...wishes.items.filter((w) => !resolved.some((r) => r.text === w.text && r.from === w.from)).map((w) => ({ id: makeId('wish'), from: w.from, text: w.text, status: 'open' as const, ...(w.fromPcId ? { fromPcId: w.fromPcId } : {}) }))],
    recordedAt: now,
  }
  if (existing) return { entryId: existing.id, history: history.map((h) => h.id === existing.id ? { ...h, feedback, updatedAt: now } : h) }
  const entry: CampaignHistoryEntry = { id: makeId('hist'), session: input.session, title: t('Sessione {session}', { session: input.session }), playerRecap: '', gmNotes: '', createdAt: now, updatedAt: now, feedback }
  return { entryId: entry.id, history: [...history, entry] }
}

export interface OpenWish { entryId: string; session: number; wish: SessionWish }
/** Desideri di tutte le sessioni, dal più vecchio: l'elenco da rileggere quando si prepara la prossima. */
export function campaignWishes(history: CampaignHistoryEntry[], status: WishStatus | 'all' = 'open'): OpenWish[] {
  return [...history].sort((a, b) => a.session - b.session || a.createdAt - b.createdAt)
    .flatMap((h) => (sessionFeedback(h)?.wishes ?? []).filter((w) => status === 'all' || w.status === status).map((wish) => ({ entryId: h.id, session: h.session, wish })))
}

export function setWishStatus(history: CampaignHistoryEntry[], entryId: string, wishId: string, status: WishStatus, currentSession: number, now: number): { history?: CampaignHistoryEntry[]; problem?: string } {
  if (!['open', 'granted', 'dropped'].includes(status) || !session(currentSession)) return { problem: t('Stato del desiderio non valido.') }
  const entry = history.find((h) => h.id === entryId), feedback = sessionFeedback(entry)
  if (!entry || !feedback?.wishes.some((w) => w.id === wishId)) return { problem: t('Desiderio non più presente nello storico.') }
  const wishes = feedback.wishes.map((w) => {
    if (w.id !== wishId) return w
    const next: SessionWish = { ...w, status }
    if (status === 'open') delete next.resolvedSession
    else next.resolvedSession = currentSession
    return next
  })
  return { history: history.map((h) => h.id === entryId ? { ...h, feedback: { ...feedback, wishes }, updatedAt: now } : h) }
}
