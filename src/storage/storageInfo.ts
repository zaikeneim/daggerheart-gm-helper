/** Immagini delle carte homebrew lette da un PDF: `homebrew-card:<id della carta>` */
export const HOMEBREW_CARD_IMAGE_PREFIX = 'homebrew-card:'

export type BlobCategory = 'customMap' | 'bookMap' | 'handout' | 'transcript' | 'adventure' | 'bookIndex' | 'printedCards' | 'homebrewCards' | 'audio' | 'other'

export function categorize(key: string): BlobCategory {
  // "book:index" (manuale base) e "book:index:<libro>" (supplementi)
  if (key === 'book:index' || key.startsWith('book:index:')) return 'bookIndex'
  if (key.startsWith('map:custom-')) return 'customMap'
  if (key.startsWith('map:')) return 'bookMap'
  if (key.startsWith('handout:')) return 'handout'
  if (key.startsWith('transcript:')) return 'transcript'
  if (key.startsWith('adventure:')) return 'adventure'
  if (key.startsWith('audio:')) return 'audio'
  // carte stampabili: indice e immagini
  if (key === 'cards:index' || key.startsWith('card:')) return 'printedCards'
  // carte homebrew lette da un PDF: restano finché la carta esiste
  if (key.startsWith(HOMEBREW_CARD_IMAGE_PREFIX)) return 'homebrewCards'
  return 'other'
}

export function findOrphans(keys: string[], referenced: Set<string>): string[] {
  // testo dei manuali e carte stampabili non sono mai file orfani: si cancellano solo dall'importazione
  return keys.filter((key) => categorize(key) !== 'bookIndex' && categorize(key) !== 'printedCards' && !referenced.has(key))
}

export async function estimate(): Promise<{ usage: number; quota: number } | null> {
  const storage = navigator.storage
  if (!storage?.estimate) return null
  const result = await storage.estimate()
  return { usage: result.usage ?? 0, quota: result.quota ?? 0 }
}

export async function isPersisted(): Promise<boolean> {
  return navigator.storage?.persisted ? navigator.storage.persisted() : false
}

export async function requestPersist(): Promise<boolean> {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : false
  } catch {
    // La protezione è facoltativa: anche un rifiuto asincrono lascia utilizzabile l'archivio.
    return false
  }
}

export async function requestPersistOnce(): Promise<void> {
  const key = 'daggerheart-gm-helper:persist-asked'
  try {
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
    await requestPersist()
  } catch {
    // Storage facoltativo: un browser restrittivo non deve bloccare un upload.
  }
}
