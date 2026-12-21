/** Campagna, modello di campagna e storico delle sessioni */
import { presetFor } from '../../rules/campaign.ts'
import { uid, type State, type StoreSet, type StoreGet } from '../core.ts'
import { sameText } from '../../i18n/i18n.ts'
import type { Campaign, CampaignHistoryEntry } from '../../types.ts'
import { recapSelection, selectedRecapIds } from '../../rules/campaignHistory.ts'

export const campaignSlice = (set: StoreSet, get: StoreGet): Pick<State, 'setCampaign' | 'adoptFrame' | 'addCampaignHistoryEntry' | 'updateCampaignHistoryEntry' | 'clearCampaignHistorySnapshot' | 'removeCampaignHistoryEntry'> => ({
  setCampaign: (patch) =>
    set((s) => {
      const campaign = { ...s.campaign, ...patch }
      const campaignIndex = patch.name
        ? (s.campaignIndex ?? []).map((c) =>
            c.id === s.activeCampaignId ? { ...c, name: patch.name!, updatedAt: Date.now() } : c,
          )
        : s.campaignIndex
      return { campaign, campaignIndex }
    }),
  adoptFrame: (frame, applyPreset) => {
    const { campaign, addCountdown, addLog } = get()
    const patch: Partial<Campaign> = { frame, mapKey: frame?.mapKey ?? campaign.mapKey }
    const preset = applyPreset ? presetFor(frame?.id) : undefined
    if (preset) {
      const has = (list: { name: string }[], name: string) => list.some((x) => sameText(x.name, name))
      patch.trackers = [...campaign.trackers, ...preset.trackers.filter((t) => !has(campaign.trackers, t.name)).map((t) => ({ ...t, id: uid('trk') }))]
      patch.factions = [...campaign.factions, ...preset.factions.filter((f) => !has(campaign.factions, f.name)).map((f) => ({ ...f, id: uid('fac') }))]
      patch.tables = [...campaign.tables, ...preset.tables.filter((t) => !has(campaign.tables, t.name)).map((t) => ({ ...t, id: uid('tab') }))]
      const existing = get().countdowns
      for (const cd of preset.countdowns) if (!has(existing, cd.name)) addCountdown(cd)
    }
    set({ campaign: { ...campaign, ...patch } })
    if (frame) addLog('note', `Modello di campagna: ${frame.name}${preset ? ' (strumenti del modello aggiunti)' : ''}`)
  },

  addCampaignHistoryEntry: (input) => {
    const id = uid('hist')
    const now = Date.now()
    const entry: CampaignHistoryEntry = {
      id,
      session: input.session,
      title: input.title,
      playerRecap: input.playerRecap,
      gmNotes: input.gmNotes,
      createdAt: now,
      updatedAt: now,
      ...(input.transcript ? { transcript: input.transcript } : {}),
      ...(input.snapshot ? { snapshot: input.snapshot } : {}),
      ...(input.tags ? { tags: [...input.tags] } : {}),
      ...(input.attachments ? { attachments: input.attachments.map((a) => ({ ...a })) } : {}),
    }
    set((s) => ({
      campaign: {
        ...s.campaign,
        history: [...(s.campaign.history ?? []), entry],
      },
    }))
    return id
  },
  updateCampaignHistoryEntry: (id, patch) =>
    set((s) => {
      const list = s.campaign.history ?? []
      if (!list.some((e) => e.id === id)) return s
      const now = Date.now()
      return {
        campaign: {
          ...s.campaign,
          history: list.map((e) =>
            e.id === id
              ? {
                  ...e,
                  ...(patch.session !== undefined ? { session: patch.session } : {}),
                  ...(patch.title !== undefined ? { title: patch.title } : {}),
                  ...(patch.playerRecap !== undefined ? { playerRecap: patch.playerRecap } : {}),
                  ...(patch.gmNotes !== undefined ? { gmNotes: patch.gmNotes } : {}),
                  ...('transcript' in patch ? { transcript: patch.transcript } : {}),
                  ...('tags' in patch ? { tags: patch.tags ? [...patch.tags] : undefined } : {}),
                  ...('attachments' in patch ? { attachments: patch.attachments?.map((a) => ({ ...a })) } : {}),
                  updatedAt: now,
                }
              : e,
          ),
        },
      }
    }),
  clearCampaignHistorySnapshot: (id) =>
    set((s) => ({
      campaign: {
        ...s.campaign,
        history: (s.campaign.history ?? []).map((e) =>
          e.id === id ? { ...e, snapshot: undefined, updatedAt: Date.now() } : e,
        ),
      },
    })),
  removeCampaignHistoryEntry: (id) =>
    set((s) => ({
      campaign: {
        ...s.campaign,
        history: (s.campaign.history ?? []).filter((e) => e.id !== id),
      },
      playerScreen: selectedRecapIds(s.playerScreen).includes(id)
        ? { ...s.playerScreen, ...recapSelection(selectedRecapIds(s.playerScreen).filter((key) => key !== id)),
            showCampaignRecap: s.playerScreen.showCampaignRecap && selectedRecapIds(s.playerScreen).some((key) => key !== id) }
        : s.playerScreen,
    })),
})
