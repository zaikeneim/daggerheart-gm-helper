import type { Campaign, CampaignTracker, PC, Tier, TrackerRule } from '../types.ts'
import { MAX_FEAR } from './constants.ts'
import { pcsInPlay } from './party.ts'
import { t } from '../i18n/i18n.ts'

export interface DestinyNode { id: string; tier: Tier; ordinal: number; depth: number; parent?: string }
export interface DestinyState { version: 1; marked: string[]; startedSession: number; resolvedSessions: number[] }
export interface DestinyRequest { mode: 'activate' | 'session' | 'correct'; boxes: string[]; confirmed: boolean; session?: number; flexible?: boolean; reason?: string }
export type DestinyInput = { campaign: Campaign; pcs: PC[]; session: number; fear: number }

// Sole posizioni e dipendenze funzionali della scheda italiana, senza i testi degli eventi.
const branches = [[3, 4, 2, 6], [4, 5, 2, 4], [3, 4, 3, 3, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]]
export const DESTINY_NODES: DestinyNode[] = branches.flatMap((roots, rank) => {
  const tier = (rank + 1) as Tier, nodes: DestinyNode[] = []
  const add = (id: string, depth: number, parent?: string) => nodes.push({ id, tier, ordinal: nodes.length + 1, depth, ...(parent ? { parent } : {}) })
  roots.forEach((children, root) => {
    const id = `${tier}.${root + 1}`
    add(id, 0)
    for (let child = 1; child <= children; child++) {
      const childId = `${id}.${child}`
      add(childId, 1, id)
      if (tier === 4 && root === 9) add(`${childId}.1`, 2, childId)
    }
  })
  return nodes
})
const nodeById = new Map(DESTINY_NODES.map((n) => [n.id, n]))
export const isDoomRule = (rule: TrackerRule | undefined): boolean => /^doom-[1-4]$/.test(rule ?? '')
export const destinyLabel = (n: DestinyNode) => t('Rango {tier} · Casella {ordinal}', { tier: n.tier, ordinal: n.ordinal })
export const destinyCounts = (ids: string[]) => [1, 2, 3, 4].map((tier) => ids.filter((id) => nodeById.get(id)?.tier === tier).length)

export function destinyBoxesProblem(value: unknown): string | null {
  if (!Array.isArray(value) || value.length > DESTINY_NODES.length || value.some((id) => typeof id !== 'string' || !nodeById.has(id)) || new Set(value).size !== value.length) return t('Caselle non valide o duplicate.')
  const selected = new Set(value)
  if (value.some((id) => { const parent = nodeById.get(id)!.parent; return parent && !selected.has(parent) })) return t('Segna prima la casella da cui dipende il sottoelenco.')
  return null
}
export function destinyStateProblem(value: unknown): string | null {
  if (!value || typeof value !== 'object') return t('Traccia strutturata non valida.')
  const v = value as Partial<DestinyState>
  if (v.version !== 1 || !Number.isSafeInteger(v.startedSession) || v.startedSession! < 1 || !Array.isArray(v.resolvedSessions) || v.resolvedSessions.length > 10000 || v.resolvedSessions.some((n) => !Number.isSafeInteger(n) || n < v.startedSession!) || new Set(v.resolvedSessions).size !== v.resolvedSessions.length) return t('Sessioni della Traccia non valide.')
  return destinyBoxesProblem(v.marked)
}
export function toggleDestinyBox(ids: string[], id: string, checked: boolean): string[] {
  const node = nodeById.get(id)
  if (!node) return ids
  if (checked) return node.parent && !ids.includes(node.parent) ? ids : [...new Set([...ids, id])]
  const removed = new Set([id])
  for (const n of DESTINY_NODES) if (n.parent && removed.has(n.parent)) removed.add(n.id)
  return ids.filter((key) => !removed.has(key))
}
export function destinyGroupTier(pcs: PC[], campaign: Campaign): Tier | null {
  const group = pcsInPlay(pcs, campaign)
  if (!group.length || group.some((p) => !Number.isInteger(p.level) || p.level < 1 || p.level > 10)) return null
  const level = Math.max(...group.map((p) => p.level))
  return level === 1 ? 1 : level <= 4 ? 2 : level <= 7 ? 3 : 4
}
export function nextDestinySession(state: DestinyState): number {
  const done = new Set(state.resolvedSessions)
  let next = state.startedSession
  while (done.has(next)) next++
  return next
}
export function destinyCountersProblem(campaign: Campaign, boxes?: string[], repairValues = false): string | null {
  for (const tier of [1, 2, 3, 4]) {
    const list = campaign.trackers.filter((t) => t.rule === `doom-${tier}`)
    const limit = DESTINY_NODES.filter((n) => n.tier === tier).length
    if (list.length > 1 || list.some((t) => t.perPc || !repairValues && (!Number.isSafeInteger(t.value) || t.value < 0 || t.value > limit))) return t('Contatore di Rovina {tier} non valido o duplicato: correggilo prima di collegare le caselle.', { tier })
    if (boxes && (list[0]?.value ?? 0) !== destinyCounts(boxes)[tier - 1]) return t('Rango {tier}: le caselle scelte non corrispondono al contatore esistente. Ricostruisci gli eventi già avvenuti, senza addebiti retroattivi.', { tier })
  }
  return null
}
function linkedTrackers(campaign: Campaign, boxes: string[]): CampaignTracker[] {
  const counts = destinyCounts(boxes), trackers = [...campaign.trackers]
  for (const tier of [1, 2, 3, 4]) {
    const rule = `doom-${tier}` as TrackerRule, existing = trackers.findIndex((t) => t.rule === rule)
    const patch = { value: counts[tier - 1], min: 0, max: DESTINY_NODES.filter((n) => n.tier === tier).length }
    if (existing >= 0) trackers[existing] = { ...trackers[existing], ...patch }
    else trackers.push({ id: `destiny:doom-${tier}`, name: t('Rovina {tier}', { tier }), rule, perPc: false, pcValues: {}, sessionReset: 'none', note: '', ...patch })
  }
  return trackers
}
/** Pianificazione pura: le caselle e tutti gli effetti numerici vengono confermati insieme. */
export function resolveDestiny(input: DestinyInput, request: DestinyRequest): { campaign?: Campaign; fear?: number; note?: string; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (!request.confirmed) return fail(t('Conferma il momento e la scelta del GM prima di applicare.'))
  if (!['activate', 'session', 'correct'].includes(request.mode)) return fail(t('Operazione della Traccia non valida.'))
  if (!Number.isSafeInteger(input.session) || input.session < 1 || !Number.isSafeInteger(input.fear) || input.fear < 0 || input.fear > MAX_FEAR) return fail(t('Sessione o Paura non valida: nessuna modifica.'))
  const boxesProblem = destinyBoxesProblem(request.boxes)
  if (boxesProblem) return fail(boxesProblem)
  if (new Set(input.campaign.trackers.map((t) => t.id)).size !== input.campaign.trackers.length) return fail(t('Identificativi dei tracciati duplicati.'))
  for (const tier of [1, 2, 3, 4]) if (!input.campaign.trackers.some((t) => t.rule === `doom-${tier}`) && input.campaign.trackers.some((t) => t.id === `destiny:doom-${tier}`)) return fail(t('Identificativo del tracciato già occupato.'))
  const countersProblem = destinyCountersProblem(input.campaign, undefined, request.mode === 'correct')
  if (countersProblem) return fail(countersProblem)
  const current = input.campaign.destiny
  let state: DestinyState, fearGain = 0, note: string
  if (request.mode === 'activate') {
    if (current !== undefined) return fail(t('La Traccia è già attiva: non si azzerano caselle o sessioni.'))
    const mismatch = destinyCountersProblem(input.campaign, request.boxes)
    if (mismatch) return fail(mismatch)
    state = { version: 1, marked: [...request.boxes], startedSession: input.session, resolvedSessions: [] }
    note = t('Traccia del Destino: caselle collegate ai contatori, senza ripetere effetti passati.')
  } else {
    const bad = destinyStateProblem(current)
    if (bad || !current) return fail(bad ?? t('Attiva prima la Traccia strutturata.'))
    if (current.startedSession > input.session || current.resolvedSessions.some((n) => n > input.session)) return fail(t('La Traccia contiene sessioni future: verifica il salvataggio.'))
    if (request.mode === 'correct') {
      if (!request.reason?.trim()) return fail(t('Indica il motivo della rettifica del GM.'))
      state = { ...current, marked: [...request.boxes] }
      note = t('Traccia del Destino: rettifica GM confermata; nessuna Paura restituita o riapplicata, sessioni conservate.')
    } else {
      const mismatch = destinyCountersProblem(input.campaign, current.marked)
      if (mismatch) return fail(t('Caselle e contatori non coincidono: usa una rettifica GM, senza riapplicare la Paura.'))
      const session = request.session
      if (!Number.isSafeInteger(session) || session! < current.startedSession || session! > input.session || current.resolvedSessions.includes(session!)) return fail(t('Sessione già risolta o non disponibile.'))
      if (current.resolvedSessions.length >= 10000) return fail(t('Limite tecnico delle sessioni raggiunto: nessuna modifica.'))
      if (current.marked.some((id) => !request.boxes.includes(id))) return fail(t('A fine sessione si aggiungono caselle: per rimuoverle usa una rettifica GM.'))
      const added = request.boxes.filter((id) => !current.marked.includes(id)), tier = destinyGroupTier(input.pcs, input.campaign)
      if (added.length && (!tier || added.some((id) => nodeById.get(id)!.tier > tier))) return fail(t('Scegli caselle del rango del gruppo in gioco o inferiore; verifica i livelli del gruppo.'))
      if (added.length !== 1 && (!request.flexible || !request.reason?.trim())) return fail(t('Nessuna casella o più di una richiedono una deroga di ritmo motivata dal GM.'))
      const previous = destinyCounts(current.marked)[3], addedFourth = added.filter((id) => nodeById.get(id)!.tier === 4).length
      for (let i = 0; i < addedFourth; i++) fearGain += previous + i
      state = { ...current, marked: [...request.boxes], resolvedSessions: [...current.resolvedSessions, session!].sort((a, b) => a - b) }
      note = t('Traccia del Destino: sessione {session}, {addedCount} caselle registrate{fearGain}. Prepara gli eventi per le prossime scene, senza imporli ai PG.', { session, addedCount: added.length, fearGain: fearGain ? t('; {fearGain} Paura prevista, {part} aggiunta entro il massimo', { fearGain, part: Math.min(MAX_FEAR, input.fear + fearGain) - input.fear }) : t('; nessuna Paura aggiuntiva') })
    }
  }
  return { campaign: { ...input.campaign, destiny: state, trackers: linkedTrackers(input.campaign, state.marked) }, fear: Math.min(MAX_FEAR, input.fear + fearGain), note }
}
