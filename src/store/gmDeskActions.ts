import { changeGmDesk, type GmDeskAction } from '../rules/gmDesk.ts'
import { findScene } from '../rules/adventure.ts'
import { loadAdventure } from '../storage/adventureStore.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { PERSIST_KEY, useStore } from './useStore.ts'

function deskStamp() {
  const s = useStore.getState()
  return JSON.stringify([s.activeCampaignId, s.campaign])
}
export function savedProblem(): string | null {
  try {
    const s = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'campaign'])
    if (!s) {
      const owned = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).some((key) => key === PERSIST_KEY || key?.startsWith(`${PERSIST_KEY}:`))
      return owned ? 'Salvataggio incompleto: nessuna preparazione sovrascritta.' : null
    }
    return deskStamp() === JSON.stringify([s.activeCampaignId, s.campaign]) ? null : 'Campagna modificata in un’altra finestra: ricarica prima di salvare i riferimenti.'
  } catch { return 'Impossibile verificare il salvataggio. Nessuna modifica applicata.' }
}
/** Controlla i riferimenti prima di salvare; nessuna proiezione o cambio di scena. */
export async function actOnGmDesk(action: GmDeskAction): Promise<string | null> {
  const problem = savedProblem()
  if (problem) return problem
  const s = useStore.getState(), stamp = deskStamp()
  const result = changeGmDesk(s.campaign.gmDesk, action)
  if (!result.desk) return result.problem ?? 'Disposizione non disponibile.'
  if (action.kind === 'add') {
    const p = action.pin
    if (p.kind === 'countdown' && !s.countdowns.some((c) => c.id === p.countdownId)) return 'Conto non disponibile.'
    if (p.kind === 'card' && !s.pcs.find((pc) => pc.id === p.pcId)?.domainCards.some((c) => c.id === p.cardId)) return 'Carta del PG non disponibile.'
    if (p.kind === 'scene' || p.kind === 'environment') {
      let doc = null
      if (p.adventureId) {
        if (!s.campaign.adventures?.some((a) => a.adventureId === p.adventureId)) return 'Avventura non collegata alla campagna.'
        try { doc = await loadAdventure(p.adventureId) } catch { return 'Documento non leggibile: nessun riferimento aggiunto.' }
      }
      if (p.kind === 'scene' && (!doc || !findScene(doc, p.sceneId))) return 'Scena non disponibile nel documento locale.'
      if (p.kind === 'environment' && !s.environments.some((e) => e.id === p.environmentId) && !doc?.bestiary?.environments.some((e) => e.id === p.environmentId)) return 'Ambiente non disponibile.'
    }
  }
  if (stamp !== deskStamp()) return 'Campagna cambiata durante la verifica: riapri i riferimenti.'
  const changed = savedProblem()
  if (changed) return changed
  useStore.setState({ campaign: { ...s.campaign, gmDesk: result.desk } })
  return null
}
