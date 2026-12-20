import type { PC } from '../types.ts'
import { referenceKey, validGmReference, type GmReference } from './gmDesk.ts'

export type KitReference = GmReference | { kind: 'encounter'; encounterId: string } | { kind: 'portrait'; entityType: 'pc' | 'npc' | 'adversary'; entityId: string } | { kind: 'atmosphere'; moodId: string }
export interface SceneKit { id: string; name: string; resources: KitReference[] }
export const MAX_KIT_RESOURCES = 16
export function kitReferenceKey(ref: KitReference): string {
  switch (ref.kind) {
    case 'encounter': return JSON.stringify([ref.kind, ref.encounterId])
    case 'portrait': return JSON.stringify([ref.kind, ref.entityType, ref.entityId])
    case 'atmosphere': return JSON.stringify([ref.kind, ref.moodId])
    default: return referenceKey(ref)
  }
}
export function validKitReference(ref: KitReference): boolean {
  const text = (s: unknown) => typeof s === 'string' && !!s.trim()
  if (!ref || typeof ref !== 'object') return false
  switch (ref.kind) {
    case 'encounter': return text(ref.encounterId)
    case 'portrait': return ['pc', 'npc', 'adversary'].includes(ref.entityType) && text(ref.entityId)
    case 'atmosphere': return text(ref.moodId)
    default: return validGmReference(ref)
  }
}
/** Allowlist: proprietà estranee, copie di schede e blob non entrano nel pacchetto. */
export function cleanKitReference(ref: KitReference): KitReference {
  switch (ref.kind) {
    case 'scene': return { kind: ref.kind, adventureId: ref.adventureId, sceneId: ref.sceneId }
    case 'environment': return { kind: ref.kind, environmentId: ref.environmentId, ...(ref.adventureId ? { adventureId: ref.adventureId } : {}) }
    case 'card': return { kind: ref.kind, pcId: ref.pcId, cardId: ref.cardId }
    case 'countdown': return { kind: ref.kind, countdownId: ref.countdownId }
    case 'reminder': return { kind: ref.kind, title: ref.title.trim(), text: ref.text.trim() }
    case 'encounter': return { kind: ref.kind, encounterId: ref.encounterId }
    case 'portrait': return { kind: ref.kind, entityType: ref.entityType, entityId: ref.entityId }
    case 'atmosphere': return { kind: ref.kind, moodId: ref.moodId }
  }
}
export function kitProblem(kit: SceneKit): string | null {
  if (!kit || typeof kit.id !== 'string' || !kit.id.trim() || typeof kit.name !== 'string' || !kit.name.trim() || kit.name.length > 120) return 'Scrivi un nome del pacchetto valido (massimo 120 caratteri).'
  if (!Array.isArray(kit.resources) || kit.resources.length < 1 || kit.resources.length > MAX_KIT_RESOURCES) return 'Scegli da una a sedici risorse per il pacchetto (limite tecnico).'
  if (!kit.resources.every(validKitReference)) return 'Un riferimento del pacchetto non è valido.'
  if (new Set(kit.resources.map(kitReferenceKey)).size !== kit.resources.length) return 'La stessa risorsa è ripetuta nel pacchetto.'
  return null
}
export type KitChange = { kind: 'save'; kit: SceneKit; previous?: SceneKit } | { kind: 'delete'; previous: SceneKit }
export function changeSceneKits(kits: SceneKit[] | undefined, change: KitChange): { kits?: SceneKit[]; problem?: string } {
  const current = kits ?? []
  if (!Array.isArray(current) || current.some((k) => kitProblem(k)) || new Set(current.map((k) => k.id)).size !== current.length) return { problem: 'Archivio pacchetti non valido: nessuna preparazione sovrascritta.' }
  const id = change.kind === 'save' ? change.kit.id : change.previous.id, found = current.find((k) => k.id === id)
  if (JSON.stringify(found) !== JSON.stringify(change.previous)) return { problem: 'Pacchetto modificato o rimosso: riaprilo prima di salvare.' }
  if (change.kind === 'delete') return found ? { kits: current.filter((k) => k.id !== id) } : { problem: 'Pacchetto non disponibile.' }
  const problem = kitProblem(change.kit)
  if (problem) return { problem }
  if (!found && current.length >= 40) return { problem: 'Limite tecnico di quaranta pacchetti per campagna: rimuovi una preparazione non più utile.' }
  const clean: SceneKit = { id, name: change.kit.name.trim(), resources: change.kit.resources.map(cleanKitReference) }
  return { kits: found ? current.map((k) => k.id === id ? clean : k) : [...current, clean] }
}
export interface KitPrintSection { key: string; title: string; text: string }
/** Stampa GM locale: solo carte possedute e promemoria selezionati, mai l'intero stato. */
export function kitPrintSections(kit: SceneKit, selected: string[], pcs: PC[]): { sections: KitPrintSection[]; problems: string[] } {
  const sections: KitPrintSection[] = [], problems: string[] = []
  for (const key of new Set(selected)) {
    const ref = kit.resources.find((r) => kitReferenceKey(r) === key)
    if (!ref || !['card', 'reminder'].includes(ref.kind)) { problems.push('Una selezione di stampa non è più una carta o un promemoria del pacchetto.'); continue }
    if (ref.kind === 'reminder') sections.push({ key, title: ref.title, text: ref.text })
    else if (ref.kind === 'card') {
      const pc = pcs.find((p) => p.id === ref.pcId), card = pc?.domainCards.find((d) => d.id === ref.cardId)
      if (!pc || !card) problems.push('Carta del PG non più disponibile: nessuna sostituzione automatica.')
      else if (!card.card.text.trim()) problems.push(`Nessun testo locale per la carta «${card.card.name}».`)
      else sections.push({ key, title: `${pc.name} · ${card.card.name}`, text: card.card.text })
    }
  }
  return { sections, problems }
}
