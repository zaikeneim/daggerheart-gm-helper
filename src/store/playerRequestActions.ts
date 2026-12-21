import type { RollRequest } from '../types.ts'
import { TRAITS } from '../rules/constants.ts'
import { pcsInPlay } from '../rules/party.ts'
import { t } from '../i18n/i18n.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { useSaveStatus } from './safeStorage.ts'
import { PERSIST_KEY, uid, useStore } from './useStore.ts'

export type PlayerRequestDraft = Pick<RollRequest, 'pcId' | 'trait' | 'reason' | 'advantage' | 'difficulty' | 'showDifficulty' | 'reaction'>
export interface PlayerRequestContext { campaignId: string; requestId: string | null }

/** La richiesta è pubblicazione esplicita: anche il destinatario e la richiesta precedente devono essere attuali. */
function requestProblem(context: PlayerRequestContext): string | null {
  const state = useStore.getState()
  if (state.activeCampaignId !== context.campaignId || (state.playerScreen.rollRequest?.id ?? null) !== context.requestId) return t('Richiesta o campagna cambiate. Riapri la richiesta prima di pubblicare.')
  if (useSaveStatus.getState().failed) return t('Salvataggio fallito. Esporta un backup prima di proseguire.')
  const fields = ['activeCampaignId', 'pcs', 'campaign', 'playerScreen'] as const
  try {
    const saved = readPersistedFields(PERSIST_KEY, fields)
    if (!saved || JSON.stringify(fields.map((field) => saved[field])) !== JSON.stringify(fields.map((field) => state[field]))) return t('Richiesta o gruppo modificati in un’altra finestra. Ricarica prima di pubblicare.')
  } catch { return t('Salvataggio non leggibile: richiesta non modificata.') }
  return null
}

export function publishPlayerRequest(draft: PlayerRequestDraft, context: PlayerRequestContext): { request?: RollRequest; problem?: string } {
  const problem = requestProblem(context)
  if (problem) return { problem }
  const state = useStore.getState()
  const party = pcsInPlay(state.pcs, state.campaign).filter((pc) => !pc.dead)
  const pc = party.find((pc) => pc.id === draft.pcId)
  if (!party.length || draft.pcId !== null && !pc) return { problem: t('Destinatario non più disponibile nel gruppo in gioco.') }
  if (draft.trait !== null && !TRAITS.some((trait) => trait.key === draft.trait) || !['none', 'advantage', 'disadvantage'].includes(draft.advantage) || draft.difficulty !== null && (!Number.isSafeInteger(draft.difficulty) || draft.difficulty < 1 || draft.difficulty > 40) || typeof draft.reason !== 'string' || draft.reason.length > 2000 || typeof draft.showDifficulty !== 'boolean' || typeof draft.reaction !== 'boolean') return { problem: t('Verifica tratto, Difficoltà e dati della richiesta.') }
  const prepared = { ...draft, reason: draft.reason.trim(), pcName: pc?.name ?? null }
  const previous = state.playerScreen.rollRequest
  // Ripetere la conferma non deve azzerare i membri del gruppo che hanno già tirato.
  if (previous && (Object.keys(prepared) as (keyof typeof prepared)[]).every((key) => previous[key] === prepared[key])) return { request: previous }
  const request: RollRequest = { ...prepared, id: uid('req'), rolled: [], ts: Date.now() }
  state.setPlayerScreen({ rollRequest: request })
  return useSaveStatus.getState().failed ? { problem: t('Salvataggio fallito. Esporta un backup prima di proseguire.') } : { request }
}

export function withdrawPlayerRequest(context: PlayerRequestContext): string | null {
  const problem = requestProblem(context)
  if (problem) return problem
  useStore.getState().setPlayerScreen({ rollRequest: null })
  return useSaveStatus.getState().failed ? t('Salvataggio fallito. Esporta un backup prima di proseguire.') : null
}
