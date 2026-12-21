import { LOG_LIMIT } from './core.ts'
import { useStore } from './useStore.ts'
import { rollCommandProblem } from './rollCommandGuard.ts'
import { useSaveStatus } from './safeStorage.ts'
import { t } from '../i18n/i18n.ts'

/** Registra una dichiarazione del GM, senza dedurre né riapplicare costi o effetti dal testo. */
export function confirmManualAbility(context: { campaignId: string; combatId?: string; actorId: string; cardId: string; eventId: string }, expected: string): { ok: true; eventId: string; note: string } | { ok: false; problem: string } {
  const fail = (problem: string) => ({ ok: false as const, problem })
  const saving = t('Salvataggio fallito. Esporta un backup prima di proseguire.')
  if (useSaveStatus.getState().failed) return fail(saving)
  const changed = rollCommandProblem(expected)
  if (changed) return fail(changed)
  const state = useStore.getState()
  if (state.activeCampaignId !== context.campaignId || state.combat?.id !== context.combatId) return fail(t('Campagna o scontro cambiati. Conserva il risultato e avvia una nuova azione nel contesto attuale.'))
  const pc = state.pcs.find((entry) => entry.id === context.actorId)
  const card = pc?.domainCards.find((entry) => entry.id === context.cardId)
  if (!pc || pc.dead || !card || !card.inLoadout || card.permanentVault || typeof context.eventId !== 'string' || !context.eventId.trim() || context.eventId.length > 200) return fail(t('Caratteristica non più disponibile.'))
  const eventId = `manual-ability:${context.eventId}`
  const previous = state.log.find((entry) => entry.id === eventId)
  if (previous) return { ok: true, eventId, note: previous.text }
  const note = t('Capacità risolta al tavolo: {ability} · {name}. Costi ed effetti confermati dal GM.', { ability: card.card.name, name: pc.name })
  try { useStore.setState({ log: [{ id: eventId, ts: Date.now(), kind: 'note' as const, text: note }, ...state.log].slice(0, LOG_LIMIT) }) }
  catch { return fail(saving) }
  if (useSaveStatus.getState().failed) return fail(saving)
  return { ok: true, eventId, note }
}
