import { fold } from '../storage/bookIndex.ts'
import { GAME_GLYPHS } from './ui/gameGlyphs.ts'

export interface Searchable {
  title: string
  group: string
  terms?: string[]
}

/** Coppie italiano/inglese del registro delle icone, più le abbreviazioni usate al tavolo. */
const SYNONYM_GROUPS: string[][] = [
  ...Object.values(GAME_GLYPHS)
    .filter((glyph) => fold(glyph.label) !== fold(glyph.english))
    .map((glyph) => [glyph.label, glyph.english]),
  ['PF', 'Punti Ferita', 'HP'],
  ['Difficoltà', 'Difficulty'],
  ['Carta dominio', 'Domain card'],
  ['Arma', 'Weapon'],
  ['Mossa', 'Move'],
].map((group) => group.map(fold))

/** La ricerca prova anche le varianti del testo con i termini equivalenti nell'altra lingua. */
export function queryVariants(query: string): string[] {
  const variants = new Set([query])
  for (const group of SYNONYM_GROUPS) {
    for (const term of group) {
      const whole = new RegExp(`(^|\\s)${escape(term)}(?=\\s|$)`)
      if (!whole.test(query)) continue
      for (const other of group) if (other !== term) variants.add(query.replace(whole, `$1${other}`))
    }
  }
  return [...variants]
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Distanza al più 1 (una lettera mancante, in più, cambiata o due lettere scambiate). */
function nearlyEqual(a: string, b: string) {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

function rankOne(title: string, haystack: string, query: string) {
  if (title.startsWith(query)) return 4
  if (title.includes(query)) return 3
  const words = query.split(/\s+/)
  if (words.every((word) => haystack.includes(word))) return 2
  // Errori di battitura: solo sulle parole del titolo, da quattro lettere in su.
  const titleWords = title.split(/[^\p{L}\p{N}']+/u).filter(Boolean)
  const typo = (word: string) => word.length >= 4 && titleWords.some((candidate) => nearlyEqual(word, candidate.slice(0, word.length + 1)) || nearlyEqual(word, candidate))
  return words.every((word) => haystack.includes(word) || typo(word)) ? 1 : 0
}

/** 0 se il risultato non corrisponde; altrimenti un punteggio più alto per le corrispondenze nel titolo. */
export function rankResult(result: Searchable, variants: string[]) {
  const title = fold(result.title)
  const haystack = fold([result.title, result.group, ...(result.terms ?? [])].join(' '))
  return Math.max(0, ...variants.map((query) => rankOne(title, haystack, query)))
}

/** Intervalli del titolo da evidenziare, sul testo originale (fold conserva la lunghezza). */
export function highlightRanges(title: string, variants: string[]): [number, number][] {
  const folded = fold(title)
  for (const query of variants) {
    const at = folded.indexOf(query)
    if (query && at >= 0) return [[at, at + query.length]]
  }
  const ranges: [number, number][] = []
  for (const word of variants[0]?.split(/\s+/) ?? []) {
    const at = word.length >= 2 ? folded.indexOf(word) : -1
    if (at >= 0) ranges.push([at, at + word.length])
  }
  return ranges.sort((a, b) => a[0] - b[0]).filter((range, index, all) => index === 0 || range[0] >= all[index - 1][1])
}

const RECENT_KEY = 'cuore-della-tavola:palette-recent'
const RECENT_LIMIT = 6

/** Solo gli identificativi: titoli e testi restano nei dati della campagna. */
export function readRecent(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(0, RECENT_LIMIT) : []
  } catch {
    return []
  }
}

export function rememberRecent(id: string): string[] {
  const next = [id, ...readRecent().filter((saved) => saved !== id)].slice(0, RECENT_LIMIT)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* valido per questa visita */ }
  return next
}

export function forgetRecent(): void {
  try { localStorage.removeItem(RECENT_KEY) } catch { /* nulla da togliere */ }
}
