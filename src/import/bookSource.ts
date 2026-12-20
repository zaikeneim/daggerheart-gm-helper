import { slug } from './parseStatBlocks.ts'

/**
 * Manuale di provenienza dei dati importati. Il manuale base usa gli ID storici
 * ("imp-adv-…"); i supplementi (es. Hope & Fear) hanno un prefisso con il loro nome
 * ("imp~hope-fear~adv-…"), così reimportare un libro sostituisce solo i suoi dati.
 */

export const CORE_BOOK = 'core'

/** Libro di un elemento importato dall'ID */
export function bookOfId(id: string): string {
  const m = id.match(/^imp~([^~]+)~/)
  return m ? m[1] : CORE_BOOK
}

/**
 * Manuale base o supplemento: il manuale base ha tutte le carte dominio (oltre un centinaio),
 * un supplemento ne aggiunge poche. Il nome del file distingue i supplementi tra loro.
 */
export function detectBookId(result: { domainCards: unknown[] }, fileName: string): string {
  if (result.domainCards.length >= 100 || /(manuale base|core rulebook|core set|corebook)/i.test(fileName)) return CORE_BOOK
  if (/hope[\s_&-]*(?:and[\s_&-]*)?fear/i.test(fileName)) return 'hope-fear'
  const name = fileName
    .replace(/\.pdf$/i, '')
    .replace(/\((?:[^)]*)\)/g, ' ')
    // versioni, date e numeri ("v1.0-July-31-2025", "5-20-25") non fanno parte del nome
    .replace(/\bv\d+(?:\.\d+)*\b/gi, ' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|gen|mag|giu|lug|ago|set|ott|dic)[a-z]*\b/gi, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/^daggerheart\s*[-–:]?\s*/i, '')
  return slug(name) || 'supplemento'
}

/** Nome leggibile del libro per l'interfaccia */
export function bookLabel(bookId: string, fileName = ''): string {
  if (bookId === CORE_BOOK) return 'manuale base'
  return fileName ? fileName.replace(/\.pdf$/i, '') : bookId.replace(/-/g, ' ')
}

/** ID con il prefisso del libro (il manuale base resta com'è) */
export function withBookIds<T extends { id: string }>(items: T[], bookId: string): T[] {
  if (bookId === CORE_BOOK) return items
  return items.map((x) => ({ ...x, id: x.id.replace(/^imp-/, `imp~${bookId}~`) }))
}

/** Chiave di confronto tra libri diversi: nome senza maiuscole e punteggiatura, più rango e tipo se ci sono */
function sameItemKey(x: { name: string; tier?: number; category?: string; domain?: string; level?: number }): string {
  return [slug(x.name), x.tier ?? '', x.category ?? '', x.domain ?? '', x.level ?? ''].join('|')
}

/**
 * Elementi già importati da un altro libro (l'SRD contiene anche Hope & Fear): quelli in arrivo con lo
 * stesso nome, rango e tipo si saltano, così il compendio non ha doppioni.
 */
export function withoutOtherBookDuplicates<T extends { id: string; name: string; source: string; tier?: number }>(
  incoming: T[],
  existing: readonly T[],
  bookId: string,
): { kept: T[]; skipped: T[] } {
  const known = new Set(existing.filter((x) => x.source === 'import' && bookOfId(x.id) !== bookId).map(sameItemKey))
  const kept: T[] = []
  const skipped: T[] = []
  for (const x of incoming) (known.has(sameItemKey(x)) ? skipped : kept).push(x)
  return { kept, skipped }
}
