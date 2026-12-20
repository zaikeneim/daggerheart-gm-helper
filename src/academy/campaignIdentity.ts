import { isPersistKey, readLayered } from '../store/layeredStorage.ts'
import { useSaveStatus } from '../store/safeStorage.ts'
import { PERSIST_KEY, useStore, type State } from '../store/useStore.ts'

/** Un’identità della campagna deve sopravvivere prima di usarla come chiave nell’archivio Academy. */
export function requireAcademyCampaign(id: string): void {
  const read = () => readLayered<Pick<State, 'activeCampaignId'>>(localStorage, PERSIST_KEY)
  let saved = read()
  if (!saved && useStore.getState().activeCampaignId === id) {
    const partial = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).some((key) => isPersistKey(key, PERSIST_KEY))
    if (partial) throw Error('Salvataggio della campagna incompleto. Nessun dato esistente è stato sovrascritto.')
    // Al primo avvio, nessuna azione della campagna ha ancora scritto lo stato.
    useStore.setState((state) => state)
    saved = read()
  }
  if (useSaveStatus.getState().failed || useStore.getState().activeCampaignId !== id || saved?.state.activeCampaignId !== id) {
    throw Error('Campagna non salvata o cambiata in un’altra finestra. Ricarica prima di modificare le regole.')
  }
}
