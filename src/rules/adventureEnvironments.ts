import type { Adventure, AdventureScene, EnvironmentTemplate } from '../types.ts'

const environmentId = (s: AdventureScene) => s.encounter?.environmentId ?? s.environmentId
/** Conserva conteggi, testi e avanzamento; le copie del manuale non diventano contenuti pubblicabili. */
export function assignAdventureEnvironment(adventure: Adventure, sceneId: string, environment: EnvironmentTemplate | null, allUses = false): Adventure {
  const scene = adventure.parts.flatMap((p) => p.scenes).find((s) => s.id === sceneId)
  if (!scene) return adventure
  const previous = environmentId(scene), nextId = environment?.id ?? null
  return {
    ...adventure,
    shareable: environment?.source === 'import' ? false : adventure.shareable,
    environmentIds: [...new Set([...adventure.environmentIds, ...(environment ? [environment.id] : [])])],
    ...(environment ? { bestiary: { adversaries: adventure.bestiary?.adversaries ?? [], environments: [...(adventure.bestiary?.environments ?? []).filter((e) => e.id !== environment.id), environment] } } : {}),
    parts: adventure.parts.map((p) => ({ ...p, scenes: p.scenes.map((s) => s.id === sceneId || (allUses && previous && environmentId(s) === previous) ? {
      ...s, environmentId: nextId, ...(s.encounter ? { encounter: { ...s.encounter, environmentId: nextId } } : {}),
    } : s) })),
  }
}
