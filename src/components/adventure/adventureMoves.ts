import { gmParagraphs, type EntryListKey } from '../../rules/adventureEdit.ts'
import type { Adventure, AdventureEntry } from '../../types.ts'
import { t } from '../../i18n/i18n.ts'

/** Elenchi di voci dell'avventura, con i nomi delle schede del lettore */
export const ENTRY_LISTS: { key: EntryListKey; label: string }[] = [
  { key: 'cast', label: t('PNG') },
  { key: 'locations', label: t('Luoghi') },
  { key: 'factions', label: t('Fazioni') },
  { key: 'epilogues', label: t('Epiloghi') },
  { key: 'rewards', label: t('Ricompense') },
  { key: 'appendix', label: t('Appendice') },
]

const listOf = (a: Adventure, list: EntryListKey): AdventureEntry[] => (list === 'factions' ? (a.factions ?? []) : a[list])
const withList = (a: Adventure, list: EntryListKey, entries: AdventureEntry[]): Adventure => ({ ...a, [list]: entries })

/** Una voce passa in coda a un altro elenco (es. un PNG finito in appendice), con lo stesso id */
export function moveEntry(adventure: Adventure, from: EntryListKey, to: EntryListKey, entryId: string): Adventure {
  const entry = listOf(adventure, from).find((e) => e.id === entryId)
  if (!entry || from === to) return adventure
  return withList(withList(adventure, from, listOf(adventure, from).filter((e) => e.id !== entryId)), to, [...listOf(adventure, to), entry])
}

/** Nome proposto per un paragrafo: la prima frase, o le prime parole se è lunga */
export function entryNameFrom(paragraph: string): string {
  const first = paragraph.replace(/\s+/g, ' ').trim().split(/(?<=[.:;!?])\s/)[0].replace(/[.:;]$/, '')
  return first.length <= 60 ? first : `${first.slice(0, 57).replace(/\s+\S*$/, '')}…`
}

/** Un paragrafo delle note del GM di una scena diventa una voce in coda a un elenco, e lascia la scena */
export function gmParagraphToEntry(adventure: Adventure, sceneId: string, index: number, to: EntryListKey, id: string): Adventure {
  const scene = adventure.parts.flatMap((p) => p.scenes).find((s) => s.id === sceneId)
  const gm = scene ? gmParagraphs(scene) : []
  const text = gm[index]
  if (text === undefined) return adventure
  const moved: Adventure = {
    ...adventure,
    parts: adventure.parts.map((p) => ({ ...p, scenes: p.scenes.map((s) => (s.id === sceneId ? { ...s, gmText: gm.filter((_, i) => i !== index).join('\n\n') } : s)) })),
  }
  return withList(moved, to, [...listOf(moved, to), { id, name: entryNameFrom(text), tag: '', text }])
}
