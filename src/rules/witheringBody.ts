import type { Campaign, PC } from '../types.ts'
import { witheringAvailable, witheringTracker } from './withering.ts'
import { t } from '../i18n/i18n.ts'

export interface WitheringBodyRecord {
  pcId: string
  tokensAtDeath: number
  permanent: true
}
export interface WitheringBodyResult { record?: WitheringBodyRecord; note?: string; problem?: string }

/** Registra il corpo perso alla morte, senza confonderla con l'ultimo PF o l'incoscienza.
 * Il chiamante conserva il record insieme alla morte usando i gettoni del momento della morte.
 */
export function resolveWitheringBody(pc: Pick<PC, 'id' | 'name' | 'dead'>, campaign: Campaign, previous?: WitheringBodyRecord): WitheringBodyResult {
  if (!pc || typeof pc !== 'object' || Array.isArray(pc) || typeof pc.id !== 'string' || !pc.id.trim() || typeof pc.dead !== 'boolean') return { problem: t('Identità o stato di morte del PG non validi: verifica il corpo prima di registrarlo.') }
  if (previous !== undefined) {
    if (!previous || typeof previous !== 'object' || Array.isArray(previous) || previous.pcId !== pc.id || previous.permanent !== true || !Number.isSafeInteger(previous.tokensAtDeath) || previous.tokensAtDeath < 1) return { problem: t('La registrazione del corpo reclamato è incoerente: correggi i dati senza cancellarne la perdita.') }
    return { record: previous }
  }
  if (!pc.dead) return {}
  if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign) || campaign.frame === undefined || campaign.frame !== null && (typeof campaign.frame !== 'object' || Array.isArray(campaign.frame) || typeof campaign.frame.id !== 'string' || !campaign.frame.id.trim())) return { problem: t('Modello della campagna non valido: verifica se la Selva ha reclamato il corpo.') }
  if (!witheringAvailable(campaign)) return {}
  if (!Array.isArray(campaign.trackers) || campaign.trackers.some((t) => !t || typeof t !== 'object' || Array.isArray(t))) return { problem: t('Tracciati della campagna non validi: verifica i gettoni al momento della morte.') }
  const found = witheringTracker(campaign)
  if (!found.tracker) return { problem: found.problem }
  const values = found.tracker.pcValues, tokens = Object.hasOwn(values, pc.id) ? values[pc.id] : 0
  if (!Number.isSafeInteger(tokens) || tokens < 0) return { problem: t('Gettoni Avvizzimento al momento della morte non validi: non è possibile determinare la perdita del corpo.') }
  if (tokens === 0) return {}
  const record: WitheringBodyRecord = { pcId: pc.id, tokensAtDeath: tokens, permanent: true }
  const name = typeof pc.name === 'string' && pc.name.trim() ? pc.name : 'Il PG'
  return { record, note: t('{name}: corpo reclamato per sempre dalla Selva Avvizzente; {tokens} gettoni presenti al momento della morte.', { name, tokens }) }
}
