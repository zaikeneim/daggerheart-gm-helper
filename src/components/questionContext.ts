import { useMemo } from 'react'
import { activeAdventure, findScene, publicSceneTitle } from '../rules/adventure.ts'
import type { QuestionContext } from '../rules/questions.ts'
import { useStore } from '../store/useStore.ts'
import { useAdventureDoc } from './adventure/adventureHooks.ts'
import { classInfo } from '../rules/classes.ts'
import { classLabel } from '../i18n/labels.ts'

/** Raccoglie ciò che la partita offre per rendere le domande pertinenti */
export function useQuestionContext(): QuestionContext {
  const pcs = useStore((s) => s.pcs)
  const campaign = useStore((s) => s.campaign)
  const combat = useStore((s) => s.combat)
  const adversaries = useStore((s) => s.adversaries)
  const environments = useStore((s) => s.environments)
  const active = activeAdventure(campaign)
  const doc = useAdventureDoc(active?.adventureId)
  return useMemo(() => {
    const scene = doc && active ? findScene(doc, active.currentSceneId)?.scene : undefined
    const sceneAdversaries = (scene?.adversaryIds ?? []).map((id) => adversaries.find((a) => a.id === id)?.name).filter((n): n is string => !!n)
    const inCombat = combat ? [...new Set(combat.adversaries.filter((a) => !a.defeated).map((a) => a.template.name))] : []
    const sceneEnv = scene?.environmentId ? environments.find((e) => e.id === scene.environmentId)?.name : undefined
    return {
      pcs: pcs
        .filter((p) => !p.dead)
        .map((p) => ({
          id: p.id,
          name: p.name || 'PG senza nome',
          classId: p.classId,
          className: classLabel(p.classId, classInfo(p.classId).name),
          ancestry: p.ancestry,
          community: p.community,
          hooks: p.hooks.split('\n').map((h) => h.trim()).filter(Boolean),
          experiences: p.experiences.map((e) => e.name.trim()).filter(Boolean),
        })),
      adventure: doc?.title,
      // la scena corrente viene prima: è il luogo più probabile della domanda
      places: [...new Set([...(scene ? [publicSceneTitle(scene.title)] : []), ...(doc?.locations.map((l) => l.name) ?? []), ...campaign.pins.map((p) => p.label)].filter(Boolean))],
      cast: [...new Set(doc?.cast.map((c) => c.name).filter(Boolean) ?? [])],
      factions: [...new Set([...campaign.factions.map((f) => f.name), ...(doc?.factions?.map((f) => f.name) ?? [])].filter(Boolean))],
      adversaries: inCombat.length ? inCombat : sceneAdversaries,
      environment: combat?.environment?.name ?? sceneEnv,
      frame: campaign.frame?.name,
    }
  }, [pcs, campaign, combat, adversaries, environments, doc, active])
}
