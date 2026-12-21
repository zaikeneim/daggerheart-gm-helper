import { deleteBlob, putBlob } from '../storage/blobStore.ts'
import { requestPersistOnce } from '../storage/storageInfo.ts'
import { uid, useStore } from './useStore.ts'
import { t } from '../i18n/i18n.ts'

/** Immagine caricata come mappa della campagna attiva */
export async function setCampaignMapImage(image: Blob): Promise<void> {
  const key = `map:custom-${uid('m')}`
  await putBlob(key, image)
  void requestPersistOnce()
  // la vecchia mappa caricata a mano non serve più; quelle dei frame restano per altre campagne
  const previous = useStore.getState().campaign.mapKey
  if (previous?.startsWith('map:custom-')) await deleteBlob(previous).catch(() => undefined)
  useStore.getState().setCampaign({ mapKey: key })
}

/** Immagine da mostrare ai giocatori: prende il posto della precedente */
export async function setHandoutImage(image: Blob): Promise<void> {
  const key = `handout:${uid('img')}`
  await putBlob(key, image)
  void requestPersistOnce()
  const previous = useStore.getState().playerScreen.handoutKey
  if (previous) await deleteBlob(previous).catch(() => undefined)
  useStore.getState().setPlayerScreen({ handoutKey: key, image: 'handout' })
}

/** Il ritratto resta in IndexedDB; la scheda conserva soltanto la sua chiave. */
export async function savePortraitImage(image: Blob): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(image.type)) throw new Error(t('Usa un’immagine JPG, PNG, WebP o GIF.'))
  if (image.size > 15 * 1024 * 1024) throw new Error(t('L’immagine supera 15 MB. Riducila prima di caricarla.'))
  const key = `portrait:${uid('img')}`
  await putBlob(key, image)
  void requestPersistOnce()
  return key
}
