import type { Adventure, AdventureEntry, AdventureScene, CampaignAdventure } from '../types.ts'

/**
 * Correzioni a un'avventura importata, senza reimportarla. Gli id delle scene restano:
 * avanzamento, appunti e scontri preparati non si perdono.
 */

export type EntryListKey = 'cast' | 'locations' | 'factions' | 'epilogues' | 'rewards' | 'appendix'

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

export function gmParagraphs(scene: AdventureScene): string[] {
  return paragraphs(scene.gmText)
}

function mapScene(adventure: Adventure, sceneId: string, fn: (s: AdventureScene) => AdventureScene): Adventure {
  return { ...adventure, parts: adventure.parts.map((p) => ({ ...p, scenes: p.scenes.map((s) => (s.id === sceneId ? fn(s) : s)) })) }
}

export function renamePart(adventure: Adventure, partId: string, title: string): Adventure {
  return { ...adventure, parts: adventure.parts.map((p) => (p.id === partId ? { ...p, title } : p)) }
}

export function renameScene(adventure: Adventure, sceneId: string, title: string): Adventure {
  return mapScene(adventure, sceneId, (s) => ({ ...s, title }))
}

/** Un paragrafo da leggere diventa nota del GM (in testa alle note) */
export function readAloudToGm(adventure: Adventure, sceneId: string, index: number): Adventure {
  return mapScene(adventure, sceneId, (s) => {
    const moved = s.readAloud[index]
    if (moved === undefined) return s
    return { ...s, readAloud: s.readAloud.filter((_, i) => i !== index), gmText: [moved, ...paragraphs(s.gmText)].join('\n\n') }
  })
}

/** Un paragrafo delle note del GM diventa testo da leggere (in coda) */
export function gmToReadAloud(adventure: Adventure, sceneId: string, index: number): Adventure {
  return mapScene(adventure, sceneId, (s) => {
    const gm = paragraphs(s.gmText)
    const moved = gm[index]
    if (moved === undefined) return s
    return { ...s, readAloud: [...s.readAloud, moved], gmText: gm.filter((_, i) => i !== index).join('\n\n') }
  })
}

/** La scena successiva nella stessa parte, se c'è */
export function nextInPart(adventure: Adventure, sceneId: string): AdventureScene | null {
  for (const p of adventure.parts) {
    const i = p.scenes.findIndex((s) => s.id === sceneId)
    if (i >= 0) return p.scenes[i + 1] ?? null
  }
  return null
}

const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])]

/** Unisce la scena con la successiva della stessa parte: la successiva sparisce */
export function mergeWithNext(adventure: Adventure, sceneId: string): { adventure: Adventure; removedId: string } | null {
  const next = nextInPart(adventure, sceneId)
  if (!next) return null
  const merged = mapScene(adventure, sceneId, (s) => ({
    ...s,
    readAloud: [...s.readAloud, ...next.readAloud],
    gmText: [s.gmText.trim(), next.gmText.trim()].filter(Boolean).join('\n\n'),
    difficulties: [...s.difficulties, ...next.difficulties.filter((d) => !s.difficulties.some((x) => x.label === d.label && x.value === d.value))],
    countdowns: [...s.countdowns, ...next.countdowns.filter((c) => !s.countdowns.some((x) => x.name === c.name))],
    adversaryIds: union(s.adversaryIds, next.adversaryIds),
    environmentId: s.environmentId ?? next.environmentId,
    ...(s.encounter || next.encounter ? { encounter: s.encounter ?? next.encounter } : {}),
  }))
  return { adventure: deleteScene(merged, next.id), removedId: next.id }
}

/** Divide la scena prima del paragrafo indicato delle note del GM: la seconda metà diventa una scena nuova */
export function splitScene(adventure: Adventure, sceneId: string, gmIndex: number, title: string, newId: string): Adventure {
  return {
    ...adventure,
    parts: adventure.parts.map((p) => {
      const i = p.scenes.findIndex((s) => s.id === sceneId)
      if (i < 0) return p
      const s = p.scenes[i]
      const gm = paragraphs(s.gmText)
      if (gmIndex <= 0 || gmIndex >= gm.length) return p
      const first: AdventureScene = { ...s, gmText: gm.slice(0, gmIndex).join('\n\n') }
      const second: AdventureScene = { id: newId, title, readAloud: [], gmText: gm.slice(gmIndex).join('\n\n'), difficulties: [], adversaryIds: [], environmentId: null, countdowns: [] }
      return { ...p, scenes: [...p.scenes.slice(0, i), first, second, ...p.scenes.slice(i + 1)] }
    }),
  }
}

export function deleteScene(adventure: Adventure, sceneId: string): Adventure {
  return { ...adventure, parts: adventure.parts.map((p) => ({ ...p, scenes: p.scenes.filter((s) => s.id !== sceneId) })) }
}

/** Avversari e ambiente collegati alla scena; lo scontro preparato perde chi non c'è più */
export function setSceneLinks(adventure: Adventure, sceneId: string, links: { adversaryIds: string[]; environmentId: string | null }): Adventure {
  return mapScene(adventure, sceneId, (s) => {
    const entries = s.encounter?.entries.filter((e) => links.adversaryIds.includes(e.adversaryId)) ?? []
    const { encounter: _drop, ...rest } = s
    return {
      ...rest,
      adversaryIds: links.adversaryIds,
      environmentId: links.environmentId,
      ...(entries.length ? { encounter: { entries, environmentId: links.environmentId } } : {}),
    }
  })
}

export function renameEntry(adventure: Adventure, list: EntryListKey, entryId: string, patch: Pick<AdventureEntry, 'name' | 'tag'>): Adventure {
  const rename = (entries: AdventureEntry[]) => entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e))
  return list === 'factions' ? { ...adventure, factions: rename(adventure.factions ?? []) } : { ...adventure, [list]: rename(adventure[list]) }
}

/** Avanzamento dopo aver unito (keptId) o eliminato (keptId null) una scena */
export function remapProgress(link: CampaignAdventure, removedId: string, keptId: string | null): Pick<CampaignAdventure, 'currentSceneId' | 'playedSceneIds' | 'sceneNotes'> {
  const { [removedId]: removedNote, ...notes } = link.sceneNotes
  if (keptId && removedNote?.trim()) notes[keptId] = [notes[keptId]?.trim(), removedNote.trim()].filter(Boolean).join('\n\n')
  const played = link.playedSceneIds.includes(removedId) && keptId ? [...link.playedSceneIds, keptId] : link.playedSceneIds
  return {
    currentSceneId: link.currentSceneId === removedId ? keptId : link.currentSceneId,
    playedSceneIds: [...new Set(played.filter((id) => id !== removedId))],
    sceneNotes: notes,
  }
}
