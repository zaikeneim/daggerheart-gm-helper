import type { EnvironmentTemplate } from '../types.ts'
import { resolveEnvironmentAction, type EnvironmentActionRequest } from '../rules/environmentAction.ts'
import { uid, useStore } from './useStore.ts'
import { LOG_LIMIT, PERSIST_KEY } from './core.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { withRestUndo } from './undo.ts'
import { loadAdventure } from '../storage/adventureStore.ts'
import { t } from '../i18n/i18n.ts'
import { useSaveStatus } from './safeStorage.ts'

export function environmentCommandStamp(): string {
  const state = useStore.getState()
  return JSON.stringify({ table: rollCommandStamp(), catalogs: JSON.stringify([state.environments, state.adversaries]) })
}

function environmentCommandProblem(expected: string): string | null {
  const changed = t('Ambiente o cataloghi modificati in un’altra finestra. Riapri la mossa: nessun costo applicato.')
  if (environmentCommandStamp() !== expected) return changed
  let table: string, catalogs: string
  try {
    ;({ table, catalogs } = JSON.parse(expected))
    const saved = readPersistedFields(PERSIST_KEY, ['environments', 'adversaries'])
    if (!saved || JSON.stringify([saved.environments, saved.adversaries]) !== catalogs) return changed
  } catch { return t('Salvataggio non leggibile: nessun costo applicato.') }
  const stale = rollCommandProblem(table)
  return stale
}

export async function applyEnvironmentAction(request: EnvironmentActionRequest, expected: string, provided?: EnvironmentTemplate, eventId?: string): Promise<string | null> {
  if (useSaveStatus.getState().failed) return t('Salvataggio fallito. Esporta un backup prima di proseguire.')
  if (eventId !== undefined && (typeof eventId !== 'string' || !eventId.trim() || eventId.length > 200)) return t('Collegamenti ambientali non validi.')
  const stale = environmentCommandProblem(expected)
  if (stale) return stale
  if (provided) {
    const state = useStore.getState(), catalog = state.environments.find((entry) => entry.id === provided.id)
    if (catalog && JSON.stringify(catalog) !== JSON.stringify(provided)) return t('La scheda ambientale mostrata è cambiata. Riapri la mossa.')
    if (!catalog && JSON.stringify(state.combat?.environment) !== JSON.stringify(provided)) {
      const ids = [...new Set([...(state.campaign.adventures ?? []).map((a) => a.adventureId), ...(state.adventureLibrary ?? []).map((a) => a.id)])]
      try {
        const documents = await Promise.all(ids.map(loadAdventure))
        const sources = documents.flatMap((doc) => doc?.bestiary?.environments.filter((entry) => entry.id === provided.id) ?? [])
        if (!sources.length || sources.some((entry) => JSON.stringify(entry) !== JSON.stringify(provided))) return t('La fonte dell’ambiente è cambiata o non è salvata. Riapri l’avventura prima di pagare la mossa.')
      } catch { return t('Fonte dell’ambiente non leggibile: nessun costo applicato.') }
      const changed = environmentCommandProblem(expected)
      if (changed) return changed
    }
  }
  const state = useStore.getState()
  const logId = eventId === undefined ? uid('log') : `environment:${eventId}`
  if (state.log.some((entry) => entry.id === logId)) return t('Mossa ambientale già applicata.')
  const environments = provided ? [...state.environments.filter((e) => e.id !== provided.id), provided] : state.environments
  const result = resolveEnvironmentAction({ ...state, environments }, request)
  if (!result.patch) return result.problem ?? t('Mossa ambientale non applicata.')
  withRestUndo(() => useStore.setState({ ...result.patch, log: [
    { id: logId, ts: Date.now(), kind: 'note' as const, text: result.notes!.join(' ') }, ...state.log,
  ].slice(0, LOG_LIMIT) }), useStore, [], t('Mossa ambientale'))
  if (useSaveStatus.getState().failed) return t('Salvataggio fallito. Esporta un backup prima di proseguire.')
  return null
}
