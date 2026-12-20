import type { Campaign, PC } from '../types.ts'
import { hopeMax } from '../store/core.ts'
import { umbraCorruptionOutcome } from './umbraCorruption.ts'

export interface UmbraDepartureRecord { pcId: string; kind: 'umbra'; permanent: true }
export interface UmbraDepartureResult { departure?: UmbraDepartureRecord; note?: string; problem?: string }

/** Conserva l'uscita dalla compagnia senza registrare una morte o distruggere la scheda. */
export function resolveUmbraDeparture(pc: PC, campaign: Campaign, previous?: UmbraDepartureRecord): UmbraDepartureResult {
  if (!pc || typeof pc !== 'object' || Array.isArray(pc) || typeof pc.id !== 'string' || !pc.id.trim()) return { problem: 'Identità del PG non valida: verifica l’uscita verso l’Umbra.' }
  if (previous !== undefined) {
    if (!previous || typeof previous !== 'object' || Array.isArray(previous) || previous.pcId !== pc.id || previous.kind !== 'umbra' || previous.permanent !== true) return { problem: 'L’uscita permanente registrata è incoerente: correggi i dati senza cancellarla.' }
    return { departure: previous }
  }
  if (typeof pc.dead !== 'boolean' || !Number.isSafeInteger(pc.scars) || pc.scars < 0 || pc.scars > 6 || !Number.isSafeInteger(pc.hope) || pc.hope < 0) return { problem: 'Cicatrici, Speranza o stato di morte non validi: verifica il PG prima dell’uscita.' }
  if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign) || campaign.frame === undefined || campaign.frame !== null && (typeof campaign.frame !== 'object' || Array.isArray(campaign.frame) || typeof campaign.frame.id !== 'string' || !campaign.frame.id.trim())) return { problem: 'Modello della campagna non valido: verifica la corruzione dell’Umbra.' }
  if (typeof pc.classId !== 'string' || !pc.classId.trim() || typeof pc.subclass !== 'string' || pc.multiclass !== undefined && (!pc.multiclass || typeof pc.multiclass !== 'object' || Array.isArray(pc.multiclass) || typeof pc.multiclass.classId !== 'string' || typeof pc.multiclass.subclass !== 'string')) return { problem: 'Classi del PG non valide: verifica il massimo di Speranza prima dell’uscita.' }
  if (pc.companion !== undefined && pc.companion !== null && (typeof pc.companion !== 'object' || Array.isArray(pc.companion) || !Array.isArray(pc.companion.upgrades) || pc.companion.upgrades.some((upgrade) => typeof upgrade !== 'string'))) return { problem: 'Compagno non valido: verifica la casella aggiuntiva di Speranza prima dell’uscita.' }
  if (!Number.isSafeInteger(hopeMax(pc))) return { problem: 'Massimo di Speranza non valido: verifica il PG prima dell’uscita.' }
  const note = umbraCorruptionOutcome(pc, campaign)
  return note ? { departure: { pcId: pc.id, kind: 'umbra', permanent: true }, note } : {}
}
