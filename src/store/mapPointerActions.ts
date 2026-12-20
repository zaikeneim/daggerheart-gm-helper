import { makeMapPointer } from '../rules/mapPointer.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { PERSIST_KEY, uid, useStore } from './useStore.ts'

/** Un clic non deve riportare alla luce una mappa nascosta da un'altra finestra. */
export function pointAtMap(mapKey: string | null, x: number, y: number): string | null {
  const s = useStore.getState()
  try {
    const saved = JSON.parse(readPersistedRaw(PERSIST_KEY)).state
    const stamp = (v: typeof saved) => JSON.stringify([v.activeCampaignId, v.campaign?.mapKey, v.playerScreen])
    if (stamp(s) !== stamp(saved)) return 'Mappa o proiezione modificate in un’altra finestra: ricarica prima di indicare.'
  } catch { return 'Impossibile verificare la proiezione salvata: nessun puntatore inviato.' }
  if (mapKey !== s.campaign.mapKey) return 'La mappa è cambiata: riprova dalla mappa corrente.'
  const pointer = makeMapPointer(s.playerScreen, mapKey, x, y, uid('pointer'), Date.now())
  if (!pointer) return 'Mostra prima la mappa ai giocatori, senza schermo nero o finestre a tutta pagina; usa coordinate fra 0 e 100.'
  s.setPlayerScreen({ mapPointer: pointer })
  return null
}
