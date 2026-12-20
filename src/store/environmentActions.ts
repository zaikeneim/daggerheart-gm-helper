import type { EnvironmentTemplate } from '../types.ts'
import { resolveEnvironmentAction, type EnvironmentActionRequest } from '../rules/environmentAction.ts'
import { uid, useStore } from './useStore.ts'
import { LOG_LIMIT, PERSIST_KEY } from './core.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { withRestUndo } from './undo.ts'
import { loadAdventure } from '../storage/adventureStore.ts'

export function environmentCommandStamp(): string {
  const state = useStore.getState()
  return JSON.stringify({ table: rollCommandStamp(), catalogs: JSON.stringify([state.environments, state.adversaries]) })
}

function environmentCommandProblem(expected: string): string | null {
  const changed = 'Ambiente o cataloghi modificati in un’altra finestra. Riapri la mossa: nessun costo applicato.'
  if (environmentCommandStamp() !== expected) return changed
  let table: string, catalogs: string
  try {
    ;({ table, catalogs } = JSON.parse(expected))
    const saved = JSON.parse(readPersistedRaw(PERSIST_KEY)).state
    if (JSON.stringify([saved.environments, saved.adversaries]) !== catalogs) return changed
  } catch { return 'Salvataggio non leggibile: nessun costo applicato.' }
  const stale = rollCommandProblem(table)
  return stale
}

export async function applyEnvironmentAction(request: EnvironmentActionRequest, expected: string, provided?: EnvironmentTemplate): Promise<string | null> {
  const stale = environmentCommandProblem(expected)
  if (stale) return stale
  if (provided) {
    const state = useStore.getState(), catalog = state.environments.find((entry) => entry.id === provided.id)
    if (catalog && JSON.stringify(catalog) !== JSON.stringify(provided)) return 'La scheda ambientale mostrata è cambiata. Riapri la mossa.'
    if (!catalog) {
      const ids = [...new Set([...(state.campaign.adventures ?? []).map((a) => a.adventureId), ...(state.adventureLibrary ?? []).map((a) => a.id)])]
      try {
        const documents = await Promise.all(ids.map(loadAdventure))
        const sources = documents.flatMap((doc) => doc?.bestiary?.environments.filter((entry) => entry.id === provided.id) ?? [])
        if (!sources.length || sources.some((entry) => JSON.stringify(entry) !== JSON.stringify(provided))) return 'La fonte dell’ambiente è cambiata o non è salvata. Riapri l’avventura prima di pagare la mossa.'
      } catch { return 'Fonte dell’ambiente non leggibile: nessun costo applicato.' }
      const changed = environmentCommandProblem(expected)
      if (changed) return changed
    }
  }
  const state = useStore.getState()
  const environments = provided ? [...state.environments.filter((e) => e.id !== provided.id), provided] : state.environments
  const result = resolveEnvironmentAction({ ...state, environments }, request)
  if (!result.patch) return result.problem ?? 'Mossa ambientale non applicata.'
  withRestUndo(() => useStore.setState({ ...result.patch, log: [
    { id: uid('log'), ts: Date.now(), kind: 'note' as const, text: result.notes!.join(' ') }, ...state.log,
  ].slice(0, LOG_LIMIT) }), useStore, [], 'Mossa ambientale')
  return null
}
