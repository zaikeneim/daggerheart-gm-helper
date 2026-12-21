/** Avventure collegate alla campagna e archivio delle avventure del browser */
import { uid, type State, type StoreSet, type StoreGet } from '../core.ts'
import { t } from '../../i18n/i18n.ts'

export const adventuresSlice = (set: StoreSet, get: StoreGet): Pick<State, 'addCampaignAdventure' | 'updateCampaignAdventure' | 'toggleAdventureScenePlayed' | 'setAdventureSceneNote' | 'removeCampaignAdventure' | 'upsertLibraryAdventure' | 'removeLibraryAdventure'> => ({
  addCampaignAdventure: ({ link, adversaries, environments, trackers }) =>
    set((s) => {
      const others = (s.campaign.adventures ?? [])
        .filter((a) => a.adventureId !== link.adventureId)
        .map((a) => (link.status === 'active' && a.status === 'active' ? { ...a, status: 'planned' as const } : a))
      const advIds = new Set(adversaries.map((a) => a.id))
      const envIds = new Set(environments.map((e) => e.id))
      return {
        adversaries: [...s.adversaries.filter((a) => !advIds.has(a.id)), ...adversaries],
        environments: [...s.environments.filter((e) => !envIds.has(e.id)), ...environments],
        campaign: {
          ...s.campaign,
          adventures: [...others, link],
          trackers: [...s.campaign.trackers, ...trackers.map((t) => ({ ...t, id: uid('trk') }))],
        },
      }
    }),
  updateCampaignAdventure: (adventureId, patch) => {
    const previous = (get().campaign.adventures ?? []).find((a) => a.adventureId === adventureId)
    if (previous?.status === 'active' && previous.currentSceneId && patch.currentSceneId !== undefined && patch.currentSceneId !== previous.currentSceneId) get().endScene()
    set((s) => {
      const list = s.campaign.adventures ?? []
      if (!list.some((a) => a.adventureId === adventureId)) return s
      return {
        campaign: {
          ...s.campaign,
          adventures: list.map((a) => {
            if (a.adventureId === adventureId) return { ...a, ...patch }
            return patch.status === 'active' && a.status === 'active' ? { ...a, status: 'planned' as const } : a
          }),
        },
      }
    })
  },
  toggleAdventureScenePlayed: (adventureId, sceneId, sceneTitle) => {
    const link = (get().campaign.adventures ?? []).find((a) => a.adventureId === adventureId)
    if (!link) return
    const played = link.playedSceneIds.includes(sceneId)
    set((s) => ({
      campaign: {
        ...s.campaign,
        adventures: (s.campaign.adventures ?? []).map((a) =>
          a.adventureId === adventureId
            ? { ...a, playedSceneIds: played ? a.playedSceneIds.filter((x) => x !== sceneId) : [...a.playedSceneIds, sceneId] }
            : a,
        ),
      },
    }))
    if (!played) get().addLog('note', t('Scena giocata: {sceneTitle}', { sceneTitle }))
  },
  setAdventureSceneNote: (adventureId, sceneId, text) =>
    set((s) => ({
      campaign: {
        ...s.campaign,
        adventures: (s.campaign.adventures ?? []).map((a) =>
          a.adventureId === adventureId ? { ...a, sceneNotes: { ...a.sceneNotes, [sceneId]: text } } : a,
        ),
      },
    })),
  removeCampaignAdventure: (adventureId, { removeTemplates }) =>
    set((s) => {
      const link = (s.campaign.adventures ?? []).find((a) => a.adventureId === adventureId)
      if (!link) return s
      const advIds = new Set(removeTemplates ? link.adversaryIds : [])
      const envIds = new Set(removeTemplates ? link.environmentIds : [])
      // senza le schede, gli scontri preparati dall'avventura non servono più
      const encIds = new Set(removeTemplates ? (link.encounterIds ?? []) : [])
      return {
        adversaries: s.adversaries.filter((a) => !advIds.has(a.id)),
        environments: s.environments.filter((e) => !envIds.has(e.id)),
        encounters: s.encounters.filter((e) => !encIds.has(e.id)),
        campaign: { ...s.campaign, adventures: (s.campaign.adventures ?? []).filter((a) => a.adventureId !== adventureId) },
      }
    }),
  upsertLibraryAdventure: (entry) =>
    set((s) => ({
      adventureLibrary: s.adventureLibrary.some((e) => e.id === entry.id) ? s.adventureLibrary.map((e) => (e.id === entry.id ? entry : e)) : [...s.adventureLibrary, entry],
    })),
  removeLibraryAdventure: (id) => set((s) => ({ adventureLibrary: s.adventureLibrary.filter((e) => e.id !== id) })),
})
