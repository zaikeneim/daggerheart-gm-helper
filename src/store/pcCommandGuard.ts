import { readPersistedFields } from './layeredStorage.ts'
import { PERSIST_KEY, useStore } from './useStore.ts'

export const pcCommandStamp = () => { const s = useStore.getState(); return JSON.stringify([s.activeCampaignId, s.pcs]) }
/** Anche il salvataggio deve coincidere con la memoria: una divergenza preesistente non è una nuova base valida. */
export function pcCommandProblem(expected: string): string | null {
  const changed = 'Schede o campagna modificate: ricarica l’app e riapri il dialogo. Nessun costo applicato.'
  if (pcCommandStamp() !== expected) return changed
  try {
    const saved = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'pcs'])
    if (!saved || JSON.stringify([saved.activeCampaignId, saved.pcs]) !== expected) return changed
  } catch { return 'Salvataggio non leggibile: nessun tiro o costo applicato.' }
  return null
}
