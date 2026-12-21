import { t } from '../i18n/i18n.ts'
import { npcAbbr } from '../i18n/labels.ts'
/**
 * @-menzioni nelle note del GM: `@[Nome con spazi]` (inserito dai suggerimenti) o `@Nome` per i nomi
 * di una parola. Trovano PG, PNG della campagna, luoghi della mappa, avversari e scontri preparati.
 */

export type MentionKind = 'pc' | 'npc' | 'place' | 'adversary' | 'encounter'

export interface MentionTarget {
  kind: MentionKind
  id: string
  name: string
}

export const MENTION_KIND_LABEL: Record<MentionKind, string> = { pc: t('PG'), npc: npcAbbr(), place: t('Luogo'), adversary: t('Avversario'), encounter: t('Scontro') }

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

/** Tutto ciò che si può citare; a parità di nome vince il primo (PG, poi PNG, luoghi, avversari, scontri) */
export function mentionTargets(state: {
  pcs: { id: string; name: string }[]
  npcs?: { id: string; name: string }[]
  pins?: { id: string; name: string }[]
  adversaries: { id: string; name: string }[]
  encounters: { id: string; name: string }[]
}): MentionTarget[] {
  const out: MentionTarget[] = []
  const seen = new Set<string>()
  const add = (kind: MentionKind, list: { id: string; name: string }[] | undefined) =>
    list?.forEach((x) => {
      const key = fold(x.name)
      if (!key || seen.has(key)) return
      seen.add(key)
      out.push({ kind, id: x.id, name: x.name.trim() })
    })
  add('pc', state.pcs)
  add('npc', state.npcs)
  add('place', state.pins)
  add('adversary', state.adversaries)
  add('encounter', state.encounters)
  return out
}

const MENTION_RE = /(^|[^\p{L}\p{N}_])@(?:\[([^\]\n]{1,60})\]|([\p{L}\p{N}_'’-]{2,40}))/gu

/** Entità citate nel testo, nell'ordine della prima citazione, senza doppioni */
export function findMentions(text: string, targets: MentionTarget[]): MentionTarget[] {
  const byName = new Map(targets.map((t) => [fold(t.name), t]))
  const found: MentionTarget[] = []
  for (const m of text.matchAll(MENTION_RE)) {
    const t = byName.get(fold(m[2] ?? m[3] ?? ''))
    if (t && !found.includes(t)) found.push(t)
  }
  return found
}

/** Menzione che si sta scrivendo prima del cursore: dove inizia la @ e che cosa si cerca */
export function activeMention(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret)
  const m = /(^|[^\p{L}\p{N}_])@(\[?)([^\]\n@]{0,30})$/u.exec(before)
  if (!m) return null
  // senza parentesi ci si ferma al primo spazio: «@Aria e» non cerca più
  if (!m[2] && /\s/.test(m[3])) return null
  return { start: before.length - m[3].length - m[2].length - 1, query: m[3] }
}

/** Suggerimenti: prima chi inizia con la ricerca, poi chi la contiene */
export function suggestMentions(query: string, targets: MentionTarget[], limit = 6): MentionTarget[] {
  const q = fold(query)
  const starts = targets.filter((t) => fold(t.name).startsWith(q))
  const contains = q ? targets.filter((t) => !starts.includes(t) && fold(t.name).includes(q)) : []
  return [...starts, ...contains].slice(0, limit)
}

/** Sostituisce la menzione in corso con `@[Nome] `; restituisce testo e nuova posizione del cursore */
export function insertMention(text: string, start: number, caret: number, name: string): { text: string; caret: number } {
  const token = /\s/.test(name) ? `@[${name}] ` : `@${name} `
  const after = text.slice(caret).replace(/^[^\s\]]*\]?/, '')
  return { text: text.slice(0, start) + token + after.replace(/^\s/, ''), caret: start + token.length }
}
