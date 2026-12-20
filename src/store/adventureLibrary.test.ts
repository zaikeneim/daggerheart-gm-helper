import { describe, expect, it } from 'vitest'
import { emptyCampaign } from '../rules/campaign.ts'
import type { AdventureLibraryEntry, CampaignAdventure } from '../types.ts'
import { libraryOverview } from './adventureLibrary.ts'
import type { CampaignSlotDeps } from './campaignSlots.ts'
import type { State } from './useStore.ts'

const link = (adventureId: string): CampaignAdventure => ({
  adventureId,
  title: adventureId,
  status: 'planned',
  currentSceneId: null,
  playedSceneIds: [],
  sceneNotes: {},
  adversaryIds: [],
  environmentIds: [],
  shareable: true,
})

const doc = (id: string, title: string) =>
  new Blob([JSON.stringify({ id, schemaVersion: 1, title, shareable: true, origin: { kind: 'markdown', fileName: `${id}.md`, importedAt: 5 } })])

function setup(library: AdventureLibraryEntry[]) {
  const blobs = new Map<string, Blob>([
    ['adventure:attiva', doc('attiva', 'Il Faro Spento')],
    ['adventure:archiviata', doc('archiviata', 'La Torre di Sale')],
    ['adventure:rimasta', doc('rimasta', 'Il Bosco Muto')],
    ['campaign:c2', new Blob([JSON.stringify({ schemaVersion: 6, slice: { campaign: { ...emptyCampaign(), adventures: [link('archiviata'), link('attiva')] } } })])],
  ])
  let state = {
    activeCampaignId: 'c1',
    campaign: { ...emptyCampaign(), name: 'Punta Salmastra', adventures: [link('attiva')] },
    campaignIndex: [
      { id: 'c1', name: 'Punta Salmastra', updatedAt: 0, session: 1, pcCount: 0 },
      { id: 'c2', name: 'Le Saline', updatedAt: 0, session: 1, pcCount: 0 },
    ],
    adventureLibrary: library,
  } as unknown as State
  const deps: CampaignSlotDeps = {
    getState: () => state,
    setState: (patch) => {
      state = { ...state, ...patch }
    },
    putBlob: async (key, blob) => {
      blobs.set(key, blob)
      return key
    },
    getBlob: async (key) => blobs.get(key),
    deleteBlob: async (key) => {
      blobs.delete(key)
      return undefined
    },
    listBlobKeys: async () => [...blobs.keys()],
  }
  return { deps, current: () => state }
}

describe('archivio delle avventure', () => {
  it('raccoglie le avventure importate prima dell’archivio e dice chi le usa', async () => {
    const perduta: AdventureLibraryEntry = { id: 'perduta', title: 'Avventura privata', shareable: false, importedAt: 1, origin: 'pdf', fileName: 'x.pdf' }
    const { deps, current } = setup([perduta])
    const items = await libraryOverview(deps)

    expect(items.map((i) => i.title)).toEqual(['Avventura privata', 'Il Bosco Muto', 'Il Faro Spento', 'La Torre di Sale'])
    const byId = Object.fromEntries(items.map((i) => [i.id, i]))
    expect(byId.attiva).toMatchObject({ campaigns: ['Punta Salmastra', 'Le Saline'], inThisCampaign: true, missing: false, origin: 'markdown', importedAt: 5 })
    expect(byId.archiviata).toMatchObject({ campaigns: ['Le Saline'], inThisCampaign: false })
    // documento rimasto dopo aver eliminato la sua campagna: non si perde
    expect(byId.rimasta).toMatchObject({ campaigns: [], inThisCampaign: false, missing: false })
    // voce senza documento (avventura privata dopo un ripristino)
    expect(byId.perduta).toMatchObject({ missing: true })
    expect(current().adventureLibrary.map((e) => e.id).sort()).toEqual(['archiviata', 'attiva', 'perduta', 'rimasta'])
  })

  it('una seconda lettura non aggiunge doppioni', async () => {
    const { deps, current } = setup([])
    await libraryOverview(deps)
    await libraryOverview(deps)
    expect(current().adventureLibrary).toHaveLength(3)
  })
})
