import type { Library } from '../store/core.ts'
import { bookOfId, withBookIds, withoutOtherBookDuplicates } from './bookSource.ts'

export interface SourceEdition { bookId: string; fileName: string; lang: 'it' | 'en'; edition: string; publicationDate: string; importedAt: number; kind: 'book' | 'srd' }
export const BOOK_COLLECTIONS = ['adversaries', 'environments', 'domainCards', 'weapons', 'armors', 'loot', 'campaignFrames', 'beastforms'] as const
export const COLLECTION_LABELS: Record<typeof BOOK_COLLECTIONS[number], string> = { adversaries: 'Avversari', environments: 'Ambienti', domainCards: 'Carte dominio', weapons: 'Armi', armors: 'Armature', loot: 'Bottino', campaignFrames: 'Modelli', beastforms: 'Forme bestiali' }
export type BookCollections = Pick<Library, typeof BOOK_COLLECTIONS[number]>
type BookItem = BookCollections[keyof BookCollections][number]
function comparable(value: unknown, top = true): string {
  if (Array.isArray(value)) return `[${value.map((v) => comparable(v, false)).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([k]) => !top || !['portraitKey', 'mapKey'].includes(k)).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${comparable(v, false)}`).join(',')}}`
  return JSON.stringify(value) ?? 'undefined'
}
export function bookImportPreview(incoming: BookCollections, current: BookCollections, book: string) {
  const counts = BOOK_COLLECTIONS.map((key) => {
    const old = current[key].filter((i) => i.source === 'import' && bookOfId(i.id) === book)
    const tagged = withBookIds<BookItem>(incoming[key], book)
    const next = withoutOtherBookDuplicates<BookItem>(tagged, current[key], book)
    const before = new Map(old.map((i) => [i.id, i]))
    const after = new Map(next.kept.map((i) => [i.id, i]))
    return { key, added: next.kept.filter((i) => !before.has(i.id)).length, removed: old.filter((i) => !after.has(i.id)).length, changed: next.kept.filter((i) => before.has(i.id) && comparable(i) !== comparable(before.get(i.id))).length, unchanged: next.kept.filter((i) => before.has(i.id) && comparable(i) === comparable(before.get(i.id))).length, skipped: next.skipped.length, old: old.length }
  })
  return { counts, replaces: counts.some((c) => c.old > 0), signature: JSON.stringify(BOOK_COLLECTIONS.map((k) => [k, current[k]])) }
}
