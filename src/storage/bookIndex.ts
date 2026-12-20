import type { BookIndex, BookPage } from '../import/book.ts'
import { deleteBlob, getBlob, listBlobKeys, putBlob } from './blobStore.ts'

/**
 * Testo dei manuali importati, per la ricerca rapida nelle regole. Resta in IndexedDB
 * su questo browser (come le mappe) e non finisce nel backup. Il manuale base usa
 * "book:index", ogni supplemento "book:index:<libro>"; la ricerca li unisce.
 */

const KEY = 'book:index'
let cache: BookIndex | null | undefined

function keyFor(book: string): string {
  return book === 'core' ? KEY : `${KEY}:${book}`
}

export async function saveBookIndex(index: BookIndex, book = 'core'): Promise<void> {
  await putBlob(keyFor(book), new Blob([JSON.stringify(index)], { type: 'application/json' }))
  cache = undefined
  window.dispatchEvent(new Event('book-index-changed'))
}

async function readIndex(key: string): Promise<BookIndex | null> {
  const blob = await getBlob(key)
  return blob ? (JSON.parse(await blob.text()) as BookIndex) : null
}

export async function loadBookIndex(): Promise<BookIndex | null> {
  if (cache !== undefined) return cache
  try {
    const core = await readIndex(KEY)
    const extraKeys = (await listBlobKeys().catch(() => [] as string[])).filter((k) => k.startsWith(`${KEY}:`)).sort()
    const extras = (await Promise.all(extraKeys.map((k) => readIndex(k).catch(() => null)))).filter((i): i is BookIndex => i !== null)
    if (!core && extras.length === 0) cache = null
    else {
      // le pagine dei supplementi portano il nome del libro nella sezione
      const base = core ?? { lang: extras[0].lang, title: extras[0].title, pages: [] }
      cache = {
        ...base,
        pages: [...base.pages, ...extras.flatMap((i) => i.pages.map((p) => ({ ...p, section: p.section ? `${i.title} › ${p.section}` : i.title })))],
      }
    }
  } catch {
    cache = null
  }
  return cache
}

/** Cancella il testo di tutti i manuali */
export async function clearBookIndex(): Promise<void> {
  const keys = (await listBlobKeys().catch(() => [] as string[])).filter((k) => k === KEY || k.startsWith(`${KEY}:`))
  await Promise.all([KEY, ...keys].map((k) => deleteBlob(k).catch(() => undefined)))
  cache = null
  window.dispatchEvent(new Event('book-index-changed'))
}

/** Minuscole senza accenti, stessa lunghezza del testo originale (per ritrovare le posizioni) */
export function fold(s: string): string {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    out += ch === '’' || ch === '‘' ? "'" : ch.normalize('NFD')[0].toLowerCase()
  }
  return out
}

export interface BookHit {
  page: BookPage
  score: number
  /** Estratto con le parti da evidenziare */
  snippet: { text: string; mark: boolean }[]
}

function terms(query: string): string[] {
  return fold(query)
    .split(/[^\p{L}\p{N}']+/u)
    .filter((t) => t.length >= 2)
}

function countOf(haystack: string, needle: string): number {
  let n = 0
  for (let i = haystack.indexOf(needle); i >= 0; i = haystack.indexOf(needle, i + needle.length)) n++
  return n
}

function snippetOf(text: string, folded: string, words: string[], phrase: string, radius = 160): BookHit['snippet'] {
  let at = phrase ? folded.indexOf(phrase) : -1
  if (at < 0) at = Math.max(0, Math.min(...words.map((w) => folded.indexOf(w)).filter((i) => i >= 0)))
  const start = Math.max(0, at - radius)
  const end = Math.min(text.length, at + radius * 2)
  const slice = text.slice(start, end)
  const foldedSlice = folded.slice(start, end)
  // intervalli da evidenziare
  const marks: [number, number][] = []
  for (const w of words) for (let i = foldedSlice.indexOf(w); i >= 0; i = foldedSlice.indexOf(w, i + w.length)) marks.push([i, i + w.length])
  marks.sort((a, b) => a[0] - b[0])
  const out: BookHit['snippet'] = []
  let pos = 0
  for (const [a, b] of marks) {
    if (a < pos) continue
    if (a > pos) out.push({ text: slice.slice(pos, a), mark: false })
    out.push({ text: slice.slice(a, b), mark: true })
    pos = b
  }
  if (pos < slice.length) out.push({ text: slice.slice(pos), mark: false })
  if (start > 0) out.unshift({ text: '…', mark: false })
  if (end < text.length) out.push({ text: '…', mark: false })
  return out
}

/** Pagine che contengono tutte le parole cercate, le più pertinenti per prime */
export function searchBook(index: BookIndex, query: string, limit = 30): BookHit[] {
  const words = terms(query)
  if (words.length === 0) return []
  const phrase = words.length > 1 ? fold(query.trim()) : ''
  const hits: BookHit[] = []
  for (const page of index.pages) {
    const folded = fold(page.text)
    if (!words.every((w) => folded.includes(w))) continue
    const section = fold(page.section)
    let score = words.reduce((acc, w) => acc + Math.min(countOf(folded, w), 8), 0)
    if (phrase && folded.includes(phrase)) score += 15
    if (words.some((w) => section.includes(w))) score += 10
    hits.push({ page, score, snippet: snippetOf(page.text, folded, words, phrase) })
  }
  return hits.sort((a, b) => b.score - a.score || a.page.page - b.page.page).slice(0, limit)
}
