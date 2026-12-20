import type { Adventure, AdventureScene, AdversaryTemplate, CampaignAdventure, EnvironmentTemplate } from '../types.ts'
import { nameKey } from './compendiumMatch.ts'

/**
 * Aggiornare un'avventura da una versione corretta del file: le scene abbinate conservano
 * l'id (quindi avanzamento, appunti e scontri preparati), le schede si aggiornano per nome.
 */

/** «Scena 2A: Il molo» → «il molo»: la numerazione cambia facilmente tra una versione e l'altra */
export function sceneKey(title: string): string {
  return nameKey(title.replace(/^\s*(?:scena|scene)\s*\d*[a-z]?\s*[.:)—–-]?\s*/i, '')) || nameKey(title)
}

export interface SceneMatchResult {
  /** id della scena nuova → id della scena che sostituisce */
  matches: Map<string, string>
  added: AdventureScene[]
  removed: AdventureScene[]
}

export function matchScenes(old: Adventure, next: Adventure): SceneMatchResult {
  const place = (a: Adventure) => a.parts.flatMap((p, pi) => p.scenes.map((s, si) => ({ s, pi, si })))
  const olds = place(old)
  const news = place(next)
  const matches = new Map<string, string>()
  const used = new Set<string>()
  // prima per titolo, poi per posizione (stessa parte, stesso ordine) tra quelle rimaste
  for (const n of news) {
    const o = olds.find((x) => !used.has(x.s.id) && sceneKey(x.s.title) === sceneKey(n.s.title))
    if (!o) continue
    matches.set(n.s.id, o.s.id)
    used.add(o.s.id)
  }
  for (const n of news) {
    if (matches.has(n.s.id)) continue
    const o = olds.find((x) => !used.has(x.s.id) && x.pi === n.pi && x.si === n.si)
    if (!o) continue
    matches.set(n.s.id, o.s.id)
    used.add(o.s.id)
  }
  return { matches, added: news.filter((n) => !matches.has(n.s.id)).map((n) => n.s), removed: olds.filter((o) => !used.has(o.s.id)).map((o) => o.s) }
}

export interface BestiaryMerge {
  /** id della scheda nuova → id della scheda già nel bestiario con lo stesso nome */
  idMap: Map<string, string>
  /** Schede già presenti, con i dati della versione nuova */
  updated: { adversaries: AdversaryTemplate[]; environments: EnvironmentTemplate[] }
  /** Schede che prima non c'erano */
  added: { adversaries: AdversaryTemplate[]; environments: EnvironmentTemplate[] }
}

export function mergeBestiary(existing: { adversaries: AdversaryTemplate[]; environments: EnvironmentTemplate[] }, incoming: { adversaries: AdversaryTemplate[]; environments: EnvironmentTemplate[] }): BestiaryMerge {
  const idMap = new Map<string, string>()
  const split = <T extends { id: string; name: string }>(have: T[], got: T[]) => {
    const updated: T[] = []
    const added: T[] = []
    for (const t of got) {
      const same = have.find((h) => nameKey(h.name) === nameKey(t.name))
      if (same) {
        idMap.set(t.id, same.id)
        updated.push({ ...t, id: same.id })
      } else added.push(t)
    }
    return { updated, added }
  }
  const a = split(existing.adversaries, incoming.adversaries)
  const e = split(existing.environments, incoming.environments)
  return { idMap, updated: { adversaries: a.updated, environments: e.updated }, added: { adversaries: a.added, environments: e.added } }
}

export interface AdventureUpdate {
  adventure: Adventure
  progress: Pick<CampaignAdventure, 'currentSceneId' | 'playedSceneIds' | 'sceneNotes'>
  /** Appunti del GM di scene che nella versione nuova non ci sono più */
  orphanNotes: { title: string; note: string }[]
}

export function applyAdventureUpdate(old: Adventure, next: Adventure, link: CampaignAdventure, idMap: Map<string, string>): AdventureUpdate {
  const { matches, removed } = matchScenes(old, next)
  const t = (id: string) => idMap.get(id) ?? id
  const adventure: Adventure = {
    ...next,
    id: old.id,
    // la scelta del GM su cosa può uscire dal browser resta
    shareable: old.shareable,
    adversaryIds: [...new Set([...old.adversaryIds, ...next.adversaryIds.map(t)])],
    environmentIds: [...new Set([...old.environmentIds, ...next.environmentIds.map(t)])],
    parts: next.parts.map((p) => ({
      ...p,
      scenes: p.scenes.map((s) => ({
        ...s,
        id: matches.get(s.id) ?? s.id,
        adversaryIds: s.adversaryIds.map(t),
        environmentId: s.environmentId && t(s.environmentId),
        ...(s.encounter ? { encounter: { entries: s.encounter.entries.map((e) => ({ ...e, adversaryId: t(e.adversaryId) })), environmentId: s.encounter.environmentId && t(s.encounter.environmentId) } } : {}),
      })),
    })),
  }
  const kept = new Set(adventure.parts.flatMap((p) => p.scenes.map((s) => s.id)))
  return {
    adventure,
    progress: {
      currentSceneId: link.currentSceneId && kept.has(link.currentSceneId) ? link.currentSceneId : null,
      playedSceneIds: link.playedSceneIds.filter((id) => kept.has(id)),
      sceneNotes: Object.fromEntries(Object.entries(link.sceneNotes).filter(([id]) => kept.has(id))),
    },
    orphanNotes: removed.filter((s) => link.sceneNotes[s.id]?.trim()).map((s) => ({ title: s.title, note: link.sceneNotes[s.id].trim() })),
  }
}
