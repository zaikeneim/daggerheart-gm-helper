import { makeMapPointer } from '../rules/mapPointer.ts'
import { readPersistedFields } from './layeredStorage.ts'
import { PERSIST_KEY, uid, useStore } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

/** Un clic non deve riportare alla luce una mappa nascosta da un'altra finestra. */
export function pointAtMap(mapKey: string | null, x: number, y: number): string | null {
  const s = useStore.getState()
  try {
    const saved = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'campaign', 'playerScreen']) as Pick<typeof s, 'activeCampaignId' | 'campaign' | 'playerScreen'> | null
    if (!saved) throw new Error('nessun salvataggio')
    const stamp = (v: NonNullable<typeof saved>) => JSON.stringify([v.activeCampaignId, v.campaign?.mapKey, v.playerScreen])
    if (stamp(s) !== stamp(saved)) return t('Mappa o proiezione modificate in un’altra finestra: ricarica prima di indicare.')
  } catch { return t('Impossibile verificare la proiezione salvata: nessun puntatore inviato.') }
  if (mapKey !== s.campaign.mapKey) return t('La mappa è cambiata: riprova dalla mappa corrente.')
  const pointer = makeMapPointer(s.playerScreen, mapKey, x, y, uid('pointer'), Date.now())
  if (!pointer) return t('Mostra prima la mappa ai giocatori, senza schermo nero o finestre a tutta pagina; usa coordinate fra 0 e 100.')
  s.setPlayerScreen({ mapPointer: pointer })
  return null
}
