import { changeChase, createChase, type ChaseAction, type ChaseDraft } from '../rules/chase.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { PERSIST_KEY, uid, useStore } from './useStore.ts'

function currentProblem(): string | null {
  const s = useStore.getState()
  try {
    const saved = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'countdowns'])
    if (saved === null) {
      const owned = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).some((key) => key === PERSIST_KEY || key?.startsWith(`${PERSIST_KEY}:`))
      if (!owned && s.countdowns.length === 0) return null
      return 'Salvataggio dei conti incompleto: nessun dato esistente viene sovrascritto.'
    }
    if (JSON.stringify([s.activeCampaignId, s.countdowns]) !== JSON.stringify([saved.activeCampaignId, saved.countdowns])) return 'Campagna o conti modificati in un’altra finestra: ricarica prima di applicare.'
  } catch { return 'Impossibile verificare il salvataggio dei conti. Nessuna modifica applicata.' }
  return null
}
export function addChase(draft: ChaseDraft): { id?: string; problem?: string } {
  const problem = currentProblem()
  if (problem) return { problem }
  const s = useStore.getState(), ids = { progress: uid('cd'), consequence: uid('cd') }
  const result = createChase(s.countdowns, draft, ids)
  if (!result.countdowns) return { problem: result.problem }
  useStore.setState({ countdowns: result.countdowns }); s.addLog('note', 'Il GM prepara due conti collegati per un inseguimento.')
  return { id: ids.progress }
}
export function actOnChase(rootId: string, action: ChaseAction): string | null {
  const problem = currentProblem()
  if (problem) return problem
  const s = useStore.getState(), result = changeChase(s.countdowns, rootId, action)
  if (!result.countdowns) return result.problem ?? 'Operazione non disponibile.'
  useStore.setState({ countdowns: result.countdowns }); s.addLog('note', 'Il GM aggiorna i conti collegati di un inseguimento.')
  return null
}
export function unlinkOrphanChase(id: string): string | null {
  const problem = currentProblem()
  if (problem) return problem
  const s = useStore.getState(), orphan = s.countdowns.find((c) => c.id === id && c.chaseOwnerId)
  if (!orphan || s.countdowns.some((c) => c.id === orphan.chaseOwnerId && c.chase?.consequenceId === orphan.id)) return 'Il conto non è orfano: riapri l’inseguimento.'
  useStore.setState({ countdowns: s.countdowns.map((c) => { if (c.id !== id) return c; const { chaseOwnerId: _owner, ...rest } = c; return { ...rest, paused: true } }) })
  return null
}
