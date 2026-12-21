import { useEffect, useState } from 'react'
import { type AdventureBestiary, type AttachPlan, publicSceneTitle } from '../../rules/adventure.ts'
import { sceneResources } from '../../rules/sceneResources.ts'
import { loadAdventure } from '../../storage/adventureStore.ts'
import { PERSIST_KEY, useStore } from '../../store/useStore.ts'
import { readPersistedFields } from '../../store/layeredStorage.ts'
import { type PregenMode, pregenToPc } from '../../rules/pregen.ts'
import type { Adventure, AdventurePregen, AdventureScene } from '../../types.ts'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { t } from '../../i18n/i18n.ts'

/** Documento dell'avventura dall'archivio locale: undefined mentre carica, null se manca */
export function useAdventureDoc(id: string | null | undefined): Adventure | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; doc: Adventure | null } | null>(null)
  useEffect(() => {
    if (!id) return
    let cancelled = false
    loadAdventure(id)
      .catch(() => null)
      .then((doc) => {
        if (!cancelled) setLoaded({ id, doc })
      })
    return () => {
      cancelled = true
    }
  }, [id])
  if (!id) return null
  return loaded && loaded.id === id ? loaded.doc : undefined
}

/** Azioni al tavolo per una scena: schermo giocatori, scontro, conti alla rovescia */
export function useSceneActions(scene: AdventureScene, saved?: AdventureBestiary) {
  const allAdversaries = useStore((s) => s.adversaries)
  const allEnvironments = useStore((s) => s.environments)
  const countdowns = useStore((s) => s.countdowns)
  const combat = useStore((s) => s.combat)
  const pcCount = useStore((s) => s.pcs.length)
  const screen = useStore((s) => s.playerScreen)
  const { setPlayerScreen, addCountdown, startCombat } = useStore.getState()

  // con uno scontro preparato contano le sue schede e il suo ambiente
  const prepared = scene.encounter
  const { adversaries, environment, problem } = sceneResources(scene, { adversaries: allAdversaries, environments: allEnvironments }, saved)
  const countOf = (id: string, type: string) =>
    prepared?.entries.find((e) => e.adversaryId === id)?.count ?? (type === 'Minion' ? Math.max(1, pcCount) : 1)
  const title = publicSceneTitle(scene.title)

  return {
    adversaries,
    environment,
    problem,
    /** Il testo è quello mostrato ora ai giocatori */
    isShown: (text: string) => screen.sceneTitle === title && screen.sceneText === text,
    show: (text: string) => setPlayerScreen({ sceneTitle: title, sceneText: text, blackout: false }),
    /** Creature per scheda: dallo scontro preparato dall'avventura, altrimenti una (i Seguaci a gruppi) */
    countOf,
    beginCombat: async () => {
      if (problem) return void notify(problem, { kind: 'warning' })
      const before = useStore.getState()
      const stamp = (state: Pick<typeof before, 'activeCampaignId' | 'campaign' | 'pcs' | 'combat' | 'adversaries' | 'environments'>) => JSON.stringify([state.activeCampaignId, state.campaign.adventures, state.pcs, state.combat, state.adversaries, state.environments])
      const signature = stamp(before)
      const savedBefore = () => { const saved = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'campaign', 'pcs', 'combat', 'adversaries', 'environments']); if (!saved) throw new Error('nessun salvataggio'); return saved as unknown as typeof before }
      if (combat && !(await confirmDialog({ title: t('C’è già uno scontro in corso ({name}). Sostituirlo?', { name: combat.name }), confirmLabel: t('Sostituisci'), danger: true }))) return
      try {
        if (signature !== stamp(useStore.getState()) || signature !== stamp(savedBefore())) return void notify(t('Preparazione o scontro modificati: ricarica e riapri la scena prima di iniziare.'), { kind: 'warning' })
      } catch { return void notify(t('Impossibile verificare la preparazione salvata. Nessuno scontro sostituito.'), { kind: 'warning' }) }
      startCombat(
        title,
        adversaries.map((template) => ({ template, count: countOf(template.id, template.type) })),
        environment,
      )
    },
    isCountdownOpen: (name: string) => countdowns.some((c) => c.name === name),
    openCountdown: (c: AdventureScene['countdowns'][number]) =>
      addCountdown({ name: c.name, start: c.start, current: c.start, mode: 'standard', kind: c.kind === 'standard' ? 'normal' : c.kind, longTerm: false, trigger: '', beats: {} }),
  }
}

/**
 * Aggiunge i pregenerati al gruppo come PG completi. Restituisce una riga di riepilogo
 * per personaggio (cosa viene dal manuale e cosa dal documento).
 */
export function addPregensToParty(pregens: AdventurePregen[], mode: PregenMode, adventureTitle: string, onAdded?: (ids: string[]) => void): string[] {
  const store = useStore.getState()
  const lib = { domainCards: store.domainCards, weapons: store.weapons, armors: store.armors }
  const ids: string[] = []
  const lines = pregens.map((p) => {
    const { pc, fromManual, fromDocument } = pregenToPc(p, mode, lib, adventureTitle)
    const id = store.addPc()
    ids.push(id)
    const { id: _ignored, ...rest } = pc
    store.updatePc(id, rest)
    const parts = [fromManual.length && t('{fromManualCount} dal manuale', { fromManualCount: fromManual.length }), fromDocument.length && t('{fromDocumentCount} dal documento', { fromDocumentCount: fromDocument.length })].filter(Boolean)
    return `${pc.name}${parts.length ? ` (${parts.join(', ')})` : ''}`
  })
  onAdded?.(ids)
  return lines
}

/** Collega l'avventura alla campagna attiva secondo il piano di attachAdventure */
export function applyAttachPlan(plan: AttachPlan): void {
  const store = useStore.getState()
  store.addCampaignAdventure({ link: plan.link, adversaries: plan.adversaries, environments: plan.environments, trackers: plan.trackers })
  for (const encounter of plan.encounters) store.saveEncounter(encounter)
  if (plan.factions.length) store.setCampaign({ factions: [...useStore.getState().campaign.factions, ...plan.factions] })
  const campaign = useStore.getState().campaign
  if (plan.npcs.length) store.setCampaign({ npcs: [...(campaign.npcs ?? []), ...plan.npcs] })
  if (plan.locations.length) store.setCampaign({ locations: [...(campaign.locations ?? []), ...plan.locations] })
}
