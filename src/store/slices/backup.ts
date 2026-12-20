/** Esportare, ripristinare e azzerare tutti i dati */
import { emptyCampaign } from '../../rules/campaign.ts'
import { sanitizeCustomClass } from '../../rules/classes.ts'
import type { CustomClass } from '../../types.ts'
import { uid, initialData, STORE_VERSION, type State, type BackupData, type StoreSet, type StoreGet } from '../core.ts'
import { migrateState } from '../migrations.ts'

export const backupSlice = (set: StoreSet, get: StoreGet): Pick<State, 'exportBackup' | 'importBackup' | 'resetAll'> => ({
  exportBackup: () => {
    const s = get()
    return {
      version: STORE_VERSION,
      pcs: s.pcs,
      fear: s.fear,
      session: s.session,
      adversaries: s.adversaries,
      environments: s.environments,
      domainCards: s.domainCards,
      weapons: s.weapons,
      armors: s.armors,
      loot: s.loot,
      campaignFrames: s.campaignFrames,
      beastforms: s.beastforms,
      customClasses: s.customClasses,
      sourceEditions: s.sourceEditions,
      homebrew: s.homebrew,
      encounters: s.encounters,
      campaign: s.campaign,
      combat: s.combat,
      countdowns: s.countdowns,
      log: s.log,
      notes: s.notes,
      settings: s.settings,
      activeCampaignId: s.activeCampaignId,
      campaignIndex: s.campaignIndex,
      adventureLibrary: s.adventureLibrary,
      audioTracks: s.audioTracks,
    }
  },
  importBackup: (data) => {
    const migrated = migrateState(data as unknown as Record<string, unknown>, data.version ?? 1) as unknown as BackupData
    const { version: _v, ...rest } = migrated
    set((s) => {
      const activeId = s.activeCampaignId || rest.activeCampaignId || uid('camp')
      const campName = rest.campaign?.name || 'La mia campagna'
      const existingIndex = s.campaignIndex?.length ? s.campaignIndex : rest.campaignIndex ?? []
      const updatedIndex = existingIndex.length
        ? existingIndex.map((c) =>
            c.id === activeId
              ? {
                  ...c,
                  name: campName,
                  session: rest.session ?? 1,
                  pcCount: rest.pcs?.length ?? 0,
                  updatedAt: Date.now(),
                }
              : c,
          )
        : [
            {
              id: activeId,
              name: campName,
              session: rest.session ?? 1,
              pcCount: rest.pcs?.length ?? 0,
              updatedAt: Date.now(),
            },
          ]
      // i documenti delle avventure restano nel browser: l'archivio conserva le voci locali
      const incoming = rest.adventureLibrary ?? []
      const adventureLibrary = [...s.adventureLibrary.filter((e) => !incoming.some((x) => x.id === e.id)), ...incoming]
      // anche i file audio restano nel browser: si tengono le tracce locali, si aggiungono quelle del backup
      const incomingAudio = rest.audioTracks ?? []
      const audioTracks = [...s.audioTracks.filter((t) => !incomingAudio.some((x) => x.id === t.id)), ...incomingAudio]
      // le classi della casa servono anche ai PG delle altre campagne: si tengono quelle locali
      const incomingClasses = (rest.customClasses ?? []).map(sanitizeCustomClass).filter((c): c is CustomClass => !!c)
      const customClasses = [...s.customClasses.filter((c) => !incomingClasses.some((x) => x.id === c.id)), ...incomingClasses]
      return {
        ...initialData,
        ...rest,
        activeCampaignId: activeId,
        campaignIndex: updatedIndex,
        adventureLibrary,
        audioTracks,
        customClasses,
        sourceEditions: rest.sourceEditions ?? {},
        homebrew: { domains: [...(s.homebrew?.domains ?? []).filter((d) => !rest.homebrew?.domains?.some((x) => x.id === d.id)), ...(rest.homebrew?.domains ?? [])], packages: [...(s.homebrew?.packages ?? []).filter((d) => !rest.homebrew?.packages?.some((x) => x.id === d.id)), ...(rest.homebrew?.packages ?? [])] },
      }
    })
  },
  resetAll: () => {
    const id = uid('camp')
    const camp = emptyCampaign()
    set({
      ...initialData,
      activeCampaignId: id,
      campaign: camp,
      campaignIndex: [
        {
          id,
          name: camp.name,
          updatedAt: Date.now(),
          session: 1,
          pcCount: 0,
        },
      ],
    })
  },
})
