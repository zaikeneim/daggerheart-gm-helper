import type { Adventure } from '../types.ts'
import { deleteBlob, getBlob, putBlob } from './blobStore.ts'

/**
 * Documenti delle avventure nell'archivio locale (IndexedDB): possono essere lunghi
 * e contenere testo protetto da diritti, quindi non stanno nello stato in localStorage.
 */

export const ADVENTURE_PREFIX = 'adventure:'

export function adventureKey(id: string): string {
  return `${ADVENTURE_PREFIX}${id}`
}

export async function saveAdventure(adventure: Adventure): Promise<void> {
  await putBlob(adventureKey(adventure.id), new Blob([JSON.stringify(adventure)], { type: 'application/json' }))
}

export async function loadAdventure(id: string): Promise<Adventure | null> {
  const blob = await getBlob(adventureKey(id))
  if (!blob) return null
  const data = JSON.parse(await blob.text()) as Adventure
  return data?.schemaVersion === 1 ? data : null
}

export async function deleteAdventure(id: string): Promise<void> {
  await deleteBlob(adventureKey(id))
}
