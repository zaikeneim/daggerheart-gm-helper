import { create } from 'zustand'
import { type State, useStore } from './useStore.ts'

/**
 * «Annulla» al tavolo: prima di ogni modifica fatta con pulsanti e caselle si conserva lo stato
 * del tavolo (PG, Paura, scontro, conti alla rovescia). Le azioni dello store non cambiano: le
 * osserva un registratore. Non si salva, e si svuota al cambio di campagna o a un ripristino.
 */

export type TableSnapshot = Pick<State, 'pcs' | 'fear' | 'combat' | 'countdowns'> & Partial<Pick<State, 'lastRoll'>>
type RestCampaign = Pick<State['campaign'], 'trackers' | 'motherboard' | 'feast' | 'npcs' | 'domainRituals' | 'rituals' | 'revelations' | 'weredragon' | 'journeyEchoes' | 'locations' | 'calendar'>
const REST_FIELDS: (keyof RestCampaign)[] = ['trackers', 'motherboard', 'feast', 'npcs', 'calendar']

export interface UndoStep {
  /** Cosa si annulla: l'ultima voce del diario scritta con la modifica */
  label: string
  before: TableSnapshot
  at: number
  /** Cosa ha toccato: campi e PG cambiati (due clic sulla stessa traccia hanno la stessa firma) */
  sig: string
  trackers?: { before: State['campaign']['trackers']; after: State['campaign']['trackers'] }
  rest?: { before: RestCampaign; after: RestCampaign; fields: (keyof RestCampaign)[] }
}

export const UNDO_LIMIT = 20
/** Clic ripetuti sulla stessa cosa (tre caselle di PF di fila) entro questo tempo sono un passo solo */
export const UNDO_MERGE_MS = 1000
/** Modifiche della stessa azione (un riposo tocca PG, scontro e Paura) arrivano nello stesso istante */
export const UNDO_BURST_MS = 100

function signature(s: TableSnapshot, prev: TableSnapshot): string {
  const parts: string[] = []
  if (s.pcs !== prev.pcs) {
    parts.push(s.pcs.length !== prev.pcs.length ? `pcs${s.pcs.length - prev.pcs.length}` : `pcs:${s.pcs.filter((p, i) => p !== prev.pcs[i]).map((p) => p.id).join(',')}`)
  }
  if (s.fear !== prev.fear) parts.push('fear')
  if (s.combat !== prev.combat) parts.push('combat')
  if (s.countdowns !== prev.countdowns) parts.push('countdowns')
  return parts.join('|')
}

/** Aggiungere/rimuovere un PG è un'azione distinta da modificare le sue tracce subito dopo. */
function changesPcMembership(sig: string): boolean {
  return /(?:^|\|)pcs-?\d+(?:\||$)/.test(sig)
}

export const useUndo = create<{ steps: UndoStep[] }>(() => ({ steps: [] }))

interface RedoStep {
  step: UndoStep
  after: TableSnapshot
}

let undone: RedoStep[] = []
let undoHead: UndoStep[] | undefined
let redoStore: typeof useStore | undefined
let redoContext = ''

function undoContext(state: State): string {
  return JSON.stringify([state.activeCampaignId, state.session])
}

let restoring = false
let captureTrackers = false
const GENERIC = 'ultima modifica al tavolo'

/** Pubblicazione atomica esplicita di danno e tracciati, annullabile anche con Invio da un campo. */
export function withTrackerUndo(action: () => void): void {
  const previous = captureTrackers
  captureTrackers = true
  try { action() } finally { captureTrackers = previous }
}

/** Una conferma di riposo è un passo solo, inclusi i moduli di campagna che modifica. */
export function withRestUndo(action: () => void, store: typeof useStore = useStore, captureFields: (keyof RestCampaign)[] = REST_FIELDS, label = 'Riposo', captureLastRoll = false): void {
  const before = store.getState(), previous = restoring
  restoring = true
  try { action() } finally {
    restoring = previous
    const after = store.getState()
    const fields = captureFields.filter((key) => before.campaign[key] !== after.campaign[key])
    if (!previous && before.activeCampaignId === after.activeCampaignId && before.campaignIndex === after.campaignIndex && (signature(after, before) || fields.length)) {
      const steps = useUndo.getState().steps
      useUndo.setState({ steps: [...steps.slice(-(UNDO_LIMIT - 1)), { label: after.log[0] !== before.log[0] ? after.log[0]?.text ?? label : label, before: { pcs: before.pcs, fear: before.fear, combat: before.combat, countdowns: before.countdowns, ...(captureLastRoll ? { lastRoll: before.lastRoll } : {}) }, at: Date.now(), sig: label === 'Riposo' ? 'rest' : label, rest: { before: before.campaign, after: after.campaign, fields } }] })
    }
  }
}

/** Costi, dadi salvati e fase del rituale si annullano insieme (anche la rimozione dei dati della versione 1.1). */
export function withRitualUndo(action: () => void, store: typeof useStore = useStore): void {
  withRestUndo(action, store, ['domainRituals', 'rituals'], 'Rituale', true)
}

/** Mentre si scrive in un campo le modifiche non si registrano: lì vale l'annulla del browser */
function typing(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
  return el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range'].includes((el as HTMLInputElement).type)
}

export function startUndoRecorder(store: typeof useStore = useStore, now: () => number = Date.now, isTyping: () => boolean = typing): () => void {
  return store.subscribe((s, prev) => {
    if (s.activeCampaignId !== prev.activeCampaignId || s.campaignIndex !== prev.campaignIndex) {
      useUndo.setState({ steps: [] })
      return
    }
    if (restoring) return
    const logged = s.log[0] && s.log[0] !== prev.log[0] ? s.log[0].text : null
    const steps = useUndo.getState().steps
    const last = steps.at(-1)
    const t = now()
    const trackers = captureTrackers && s.campaign.trackers !== prev.campaign.trackers ? { before: prev.campaign.trackers, after: s.campaign.trackers } : undefined
    const weredragon = s.campaign.weredragon !== prev.campaign.weredragon
    if (!trackers && !weredragon && s.pcs === prev.pcs && s.fear === prev.fear && s.combat === prev.combat && s.countdowns === prev.countdowns) {
      // le azioni scrivono il diario subito dopo la modifica: la voce dà il nome al passo
      if (logged && last && last.label === GENERIC && t - last.at < UNDO_MERGE_MS) useUndo.setState({ steps: [...steps.slice(0, -1), { ...last, label: logged }] })
      return
    }
    if (!captureTrackers && !weredragon && isTyping()) return
    const label = logged ?? GENERIC
    const sig = signature(s, prev) + (weredragon ? '|weredragon-scene' : '')
    // stessa azione, o lo stesso clic ripetuto: un passo solo; «Nuovo PG» seguito da un PF segnato restano due
    const sameBurst = t - (last?.at ?? 0) < UNDO_BURST_MS && last !== undefined && !changesPcMembership(last.sig) && !changesPcMembership(sig)
    // Fine scontro chiama Fine scena prima di rimuovere lo scontro: conserva un solo prima/poi.
    const completesWeredragonScene = sameBurst && !!last?.sig.endsWith('|weredragon-scene')
    if (last && !last.trackers && (!last.rest || completesWeredragonScene) && !captureTrackers && !weredragon && (sameBurst || (t - last.at < UNDO_MERGE_MS && last.sig === sig))) {
      useUndo.setState({ steps: [...steps.slice(0, -1), { ...last, label: label === GENERIC ? last.label : label, at: t }] })
      return
    }
    const before: TableSnapshot = { pcs: prev.pcs, fear: prev.fear, combat: prev.combat, countdowns: prev.countdowns }
    useUndo.setState({ steps: [...steps.slice(-(UNDO_LIMIT - 1)), { label, before, at: t, sig, ...(trackers ? { trackers } : {}), ...(weredragon ? { rest: { before: prev.campaign, after: s.campaign, fields: ['weredragon'] as (keyof RestCampaign)[] } } : {}) }] })
  })
}

/** Riporta il tavolo a prima dell'ultimo passo; restituisce cosa è stato annullato */
export function undoLast(store: typeof useStore = useStore): string | null {
  const steps = useUndo.getState().steps
  const last = steps.at(-1)
  if (!last) return null
  const current = store.getState()
  if (last.trackers && current.campaign.trackers !== last.trackers.after) return null
  if (last.rest?.fields.some((key) => current.campaign[key] !== last.rest!.after[key])) return null
  const context = undoContext(current)
  if (undoHead !== steps || redoStore !== store || redoContext !== context) undone = []
  restoring = true
  try {
    const campaignPatch = { ...(last.trackers ? { trackers: last.trackers.before } : {}), ...Object.fromEntries(last.rest?.fields.map((key) => [key, last.rest!.before[key]]) ?? []) }
    store.setState({ ...last.before, ...(last.trackers || last.rest?.fields.length ? { campaign: { ...store.getState().campaign, ...campaignPatch } } : {}) })
    store.getState().addLog('note', `Annullato: ${last.label}`)
  } finally {
    restoring = false
  }
  const after: TableSnapshot = {
    pcs: current.pcs, fear: current.fear, combat: current.combat, countdowns: current.countdowns,
    ...('lastRoll' in last.before ? { lastRoll: current.lastRoll } : {}),
  }
  undone.push({ step: last, after })
  redoStore = store
  redoContext = context
  undoHead = steps.slice(0, -1)
  useUndo.setState({ steps: undoHead })
  return last.label
}

/** Ripete soltanto se il tavolo corrisponde ancora allo stato ripristinato da Annulla. */
export function redoLast(store: typeof useStore = useStore): string | null {
  const pending = undone.at(-1)
  const current = store.getState()
  if (!pending || redoStore !== store || undoHead !== useUndo.getState().steps || redoContext !== undoContext(current)) return null
  const { step, after } = pending
  const fields = Object.keys(step.before) as (keyof TableSnapshot)[]
  if (fields.some((key) => current[key] !== step.before[key])) return null
  if (step.trackers && current.campaign.trackers !== step.trackers.before) return null
  if (step.rest?.fields.some((key) => current.campaign[key] !== step.rest!.before[key])) return null

  restoring = true
  try {
    const campaignPatch = {
      ...(step.trackers ? { trackers: step.trackers.after } : {}),
      ...Object.fromEntries(step.rest?.fields.map((key) => [key, step.rest!.after[key]]) ?? []),
    }
    store.setState({ ...after, ...(Object.keys(campaignPatch).length ? { campaign: { ...current.campaign, ...campaignPatch } } : {}) })
    store.getState().addLog('note', `Ripetuto: ${step.label}`)
  } finally {
    restoring = false
  }
  undone.pop()
  undoHead = [...undoHead, step]
  useUndo.setState({ steps: undoHead })
  return step.label
}
