/** Solo riferimenti e promemoria originali: nessuna copia di schede importate. */
export type GmReference =
  | { kind: 'scene'; adventureId: string; sceneId: string }
  | { kind: 'environment'; environmentId: string; adventureId?: string }
  | { kind: 'countdown'; countdownId: string }
  | { kind: 'card'; pcId: string; cardId: string }
  | { kind: 'reminder'; title: string; text: string }
export type GmPin = GmReference & { id: string }
export interface GmDesk { columns: 2 | 3; pins: GmPin[] }
export const MAX_GM_PINS = 4
export const emptyGmDesk = (): GmDesk => ({ columns: 2, pins: [] })
export function referenceKey(ref: GmReference): string {
  switch (ref.kind) {
    case 'scene': return JSON.stringify([ref.kind, ref.adventureId, ref.sceneId])
    case 'environment': return JSON.stringify([ref.kind, ref.environmentId])
    case 'countdown': return JSON.stringify([ref.kind, ref.countdownId])
    case 'card': return JSON.stringify([ref.kind, ref.pcId, ref.cardId])
    case 'reminder': return JSON.stringify([ref.kind, ref.title.trim(), ref.text.trim()])
  }
}
export function validGmReference(ref: GmReference): boolean {
  const text = (s: unknown) => typeof s === 'string' && !!s.trim()
  if (!ref || typeof ref !== 'object') return false
  switch (ref.kind) {
    case 'scene': return text(ref.adventureId) && text(ref.sceneId)
    case 'environment': return text(ref.environmentId) && (ref.adventureId === undefined || text(ref.adventureId))
    case 'countdown': return text(ref.countdownId)
    case 'card': return text(ref.pcId) && text(ref.cardId)
    case 'reminder': return text(ref.title) && text(ref.text) && ref.title.length <= 120 && ref.text.length <= 4000
    default: return false
  }
}
export function validGmDesk(desk: GmDesk): boolean {
  return !!desk && [2, 3].includes(desk.columns) && Array.isArray(desk.pins) && desk.pins.length <= MAX_GM_PINS && desk.pins.every((p) => validGmReference(p) && typeof p.id === 'string' && !!p.id.trim()) && new Set(desk.pins.map((p) => p.id)).size === desk.pins.length && new Set(desk.pins.map(referenceKey)).size === desk.pins.length
}
export type GmDeskAction = { kind: 'add'; pin: GmPin } | { kind: 'remove' | 'up' | 'down'; id: string } | { kind: 'columns'; columns: 2 | 3 }
export function changeGmDesk(desk: GmDesk | undefined, action: GmDeskAction): { desk?: GmDesk; problem?: string } {
  const current = desk ?? emptyGmDesk()
  if (!validGmDesk(current)) return { problem: 'Configurazione dei riferimenti non valida: ripristina una copia valida prima di modificarla.' }
  if (action.kind === 'columns') return [2, 3].includes(action.columns) ? { desk: { ...current, columns: action.columns } } : { problem: 'Scegli due o tre colonne.' }
  if (action.kind === 'add') {
    if (current.pins.length >= MAX_GM_PINS) return { problem: 'Al massimo quattro riferimenti: libera un pannello prima di aggiungerne un altro.' }
    if (!validGmReference(action.pin) || !action.pin.id || current.pins.some((p) => p.id === action.pin.id || referenceKey(p) === referenceKey(action.pin))) return { problem: 'Riferimento non valido o già fissato.' }
    return { desk: { ...current, pins: [...current.pins, action.pin] } }
  }
  const i = current.pins.findIndex((p) => p.id === action.id)
  if (i < 0) return { problem: 'Il pannello non è più presente.' }
  if (action.kind === 'remove') return { desk: { ...current, pins: current.pins.filter((p) => p.id !== action.id) } }
  const to = i + (action.kind === 'up' ? -1 : 1)
  if (to < 0 || to >= current.pins.length) return { problem: 'Il pannello è già al bordo della disposizione.' }
  const pins = [...current.pins]; [pins[i], pins[to]] = [pins[to], pins[i]]
  return { desk: { ...current, pins } }
}
