import { useEffect, useState } from 'react'
import type { PrintedCard, PrintedCardsIndex } from '../import/printedCards.ts'
import { deleteBlob, getBlob, listBlobKeys, putBlob } from './blobStore.ts'

/**
 * Carte stampabili importate: indice in "cards:index" e un'immagine per carta in "card:<codice>".
 * Sono contenuti del manuale: restano in IndexedDB su questo browser e non finiscono nel backup.
 */

export const CARDS_INDEX_KEY = 'cards:index'
export const CARD_IMAGE_PREFIX = 'card:'
const EVENT = 'printed-cards-changed'

let cache: PrintedCardsIndex | null | undefined

export function cardImageKey(code: number, imageId?: string): string {
  return `${CARD_IMAGE_PREFIX}${imageId ?? code}`
}

export async function saveCardImage(code: number, image: Blob, imageId?: string): Promise<void> {
  await putBlob(cardImageKey(code, imageId), image)
}

/** Un reimport sostituisce solo il proprio mazzo; codici MB e HF possono coincidere. */
export function mergePrintedDeck(local: PrintedCardsIndex | null, incoming: PrintedCardsIndex): PrintedCardsIndex {
  const decks = new Set(incoming.cards.map((c) => c.deck ?? 'core'))
  const oldSources = local?.sources ?? (local ? [{ deck: 'core' as const, fileName: local.fileName, importedAt: local.importedAt }] : [])
  const sources = [...oldSources.filter((s) => !decks.has(s.deck)), ...[...decks].map((deck) => ({ deck, fileName: incoming.fileName, importedAt: incoming.importedAt }))]
  return { ...incoming, fileName: [...new Set(sources.map((s) => s.fileName))].join(' · '), sources, cards: [...(local?.cards ?? []).filter((c) => !decks.has(c.deck ?? 'core')), ...incoming.cards] }
}

export async function savePrintedCardsIndex(index: PrintedCardsIndex): Promise<void> {
  const merged = mergePrintedDeck(await loadPrintedCards(), index)
  await putBlob(CARDS_INDEX_KEY, new Blob([JSON.stringify(merged)], { type: 'application/json' }))
  cache = merged
  window.dispatchEvent(new Event(EVENT))
}

export async function loadPrintedCards(): Promise<PrintedCardsIndex | null> {
  if (cache !== undefined) return cache
  try {
    const blob = await getBlob(CARDS_INDEX_KEY)
    cache = blob ? (JSON.parse(await blob.text()) as PrintedCardsIndex) : null
  } catch {
    cache = null
  }
  return cache
}

/** Cancella indice e immagini delle carte */
export async function clearPrintedCards(): Promise<void> {
  const keys = (await listBlobKeys().catch(() => [] as string[])).filter((k) => k === CARDS_INDEX_KEY || k.startsWith(CARD_IMAGE_PREFIX))
  await Promise.all(keys.map((k) => deleteBlob(k).catch(() => undefined)))
  cache = null
  window.dispatchEvent(new Event(EVENT))
}

/** Carte caricate (null finché non ci sono), aggiornate quando si importano o si cancellano */
export function usePrintedCards(): { cards: PrintedCard[]; index: PrintedCardsIndex | null; loading: boolean } {
  const [state, setState] = useState<{ index: PrintedCardsIndex | null; loading: boolean }>(() => ({ index: cache ?? null, loading: cache === undefined }))
  useEffect(() => {
    let alive = true
    const read = () => void loadPrintedCards().then((index) => alive && setState({ index, loading: false }))
    read()
    window.addEventListener(EVENT, read)
    return () => {
      alive = false
      window.removeEventListener(EVENT, read)
    }
  }, [])
  return { cards: state.index?.cards ?? [], index: state.index, loading: state.loading }
}
