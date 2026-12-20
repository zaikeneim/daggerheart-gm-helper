import type { PC, PcDomainCard } from '../types.ts'
import { coreIdentityPatch } from './coreBonuses.ts'
import { hfOf } from './hopeFear.ts'
import { effectiveLoadoutMax, MAX_LOADOUT, loadoutCount, loadoutExempt } from './loadoutCapacity.ts'
import { t } from '../i18n/i18n.ts'
export { effectiveLoadoutMax } from './loadoutCapacity.ts'

export type ReanimatedLoadoutPc = PC & { reanimatedLoadoutMax?: number }
export interface ReanimatedLoadoutResult { pc?: ReanimatedLoadoutPc; problem?: string; note?: string }
export interface ReanimatedRebirthRequest {
  confirmed: boolean
  consent: boolean
  awakeConfirmed: boolean
  bodyAvailableConfirmed: boolean
  /** Identità della carta posseduta; stringa vuota quando la dotazione è vuota. */
  keptCardId: string
}

function cardsProblem(pc: ReanimatedLoadoutPc, max: number): string | undefined {
  if (!Array.isArray(pc.domainCards)) return t('Carte dominio non valide: nessuna modifica alla dotazione.')
  const ids = new Set<string>(), definitions = new Set<string>()
  for (const entry of pc.domainCards) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || typeof entry.id !== 'string' || !entry.id.trim() || !entry.card || typeof entry.card !== 'object' || Array.isArray(entry.card) || typeof entry.card.id !== 'string' || !entry.card.id.trim()) return t('Identità delle carte dominio non valida.')
    if (ids.has(entry.id) || definitions.has(entry.card.id)) return t('Carte dominio duplicate: correggi le identità prima della rinascita o del riposo.')
    ids.add(entry.id); definitions.add(entry.card.id)
    if (typeof entry.inLoadout !== 'boolean' || entry.permanentVault !== undefined && typeof entry.permanentVault !== 'boolean' || entry.permanentVault && entry.inLoadout) return t('Dotazione o ritiro permanente di una carta non validi.')
    if (typeof entry.exhausted !== 'boolean' || !Number.isSafeInteger(entry.tokens) || entry.tokens < 0) return t('Gettoni o stato d’uso di una carta non validi.')
  }
  if (loadoutCount(pc.domainCards) > max) return t('La dotazione supera il massimo registrato: correggila prima di proseguire.')
}

function ownerProblem(pc: ReanimatedLoadoutPc): string | undefined {
  if (!pc || typeof pc !== 'object' || Array.isArray(pc) || typeof pc.id !== 'string' || !pc.id.trim() || typeof pc.dead !== 'boolean' || typeof pc.unconscious !== 'boolean') return t('Identità o stato del PG non validi.')
  if (pc.hf !== undefined && (!pc.hf || typeof pc.hf !== 'object' || Array.isArray(pc.hf))) return t('Dati della trasformazione non validi.')
  if (pc.permanentDeparture !== undefined) return t('Il PG ha un’uscita permanente registrata: non può rientrare con questa rinascita.')
}

/** HF p. 159: applicare soltanto al risveglio concordato dopo una morte effettiva. */
export function prepareReanimatedRebirth(pc: ReanimatedLoadoutPc, request: ReanimatedRebirthRequest): ReanimatedLoadoutResult {
  const owner = ownerProblem(pc), capacity = effectiveLoadoutMax(pc)
  if (owner || capacity.problem) return { problem: owner ?? capacity.problem }
  if (!pc.dead) return { problem: t('La rinascita in Rianimato richiede una morte effettiva.') }
  if (pc.witheringBody !== undefined) return { problem: t('Il corpo originale è stato reclamato per sempre dalla Selva: questa rinascita non lo può recuperare.') }
  if (!request || typeof request !== 'object' || Array.isArray(request) || request.confirmed !== true || request.consent !== true || request.awakeConfirmed !== true || request.bodyAvailableConfirmed !== true) return { problem: t('Conferma il consenso del giocatore, il risveglio concordato e un corpo disponibile prima della rinascita.') }
  const invalidCards = cardsProblem(pc, capacity.max!)
  if (invalidCards) return { problem: invalidCards }
  const active = pc.domainCards.filter((entry) => entry.inLoadout && !loadoutExempt(entry))
  if (typeof request.keptCardId !== 'string' || (active.length ? !active.some((entry) => entry.id === request.keptCardId && !entry.permanentVault) : request.keptCardId !== '')) return { problem: t('Scegli una carta già in dotazione da conservare; le carte ritirate o in riserva non sono selezionabili.') }
  const hf = { ...hfOf(pc), transformation: 'reanimated' as const, wolfForm: false }
  let identity: Partial<PC>
  try { identity = coreIdentityPatch(pc, { hf }) }
  catch { return { problem: t('Identità del PG non valida: correggi i dati prima della rinascita.') } }
  if (identity.hf?.transformation !== 'reanimated') return { problem: t('La trasformazione richiede prima la riconciliazione dei massimi del PG.') }
  const domainCards: PcDomainCard[] = pc.domainCards.map((entry) => entry.inLoadout && !loadoutExempt(entry) && entry.id !== request.keptCardId ? { ...entry, inLoadout: false } : entry)
  return {
    pc: { ...pc, ...identity, dead: false, unconscious: false, reanimatedLoadoutMax: 1, domainCards },
    note: t('{name}: risveglio in Rianimato concordato, dotazione massima 1; le altre carte restano in riserva. PF, Stress e usi delle carte invariati.', { name: pc.name }),
  }
}

/** Una mossa di Interludio per ogni punto recuperato, durante qualsiasi riposo. */
export function restoreReanimatedLoadout(pc: ReanimatedLoadoutPc, moves: number): ReanimatedLoadoutResult {
  const owner = ownerProblem(pc), capacity = effectiveLoadoutMax(pc)
  if (owner || capacity.problem) return { problem: owner ?? capacity.problem }
  if (pc.dead || pc.hf?.transformation !== 'reanimated') return { problem: t('Solo un Rianimato vivo può recuperare la dotazione durante un riposo.') }
  if (!Number.isSafeInteger(moves) || moves < 1) return { problem: t('Il numero di mosse di Interludio deve essere un intero positivo.') }
  const invalidCards = cardsProblem(pc, capacity.max!)
  if (invalidCards) return { problem: invalidCards }
  const recorded = pc.reanimatedLoadoutMax ?? MAX_LOADOUT
  if (recorded === MAX_LOADOUT) return { problem: t('La dotazione massima normale di cinque è già ripristinata.') }
  const max = recorded + Math.min(moves, MAX_LOADOUT - recorded)
  return { pc: { ...pc, reanimatedLoadoutMax: max }, note: t('{name}: dotazione massima da {recorded} a {max} con {max2} mosse di Interludio; carte e risorse invariate.', { name: pc.name, recorded, max, max2: max - recorded }) }
}
