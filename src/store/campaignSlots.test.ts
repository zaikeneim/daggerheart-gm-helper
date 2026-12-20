import { describe, expect, it } from 'vitest'
import {
  copyPcsToCampaign,
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  emptySlice,
  renameCampaign,
  sliceOf,
  pcsOfCampaign,
  switchCampaign,
  type CampaignSlice,
  type CampaignSlotDeps,
} from './campaignSlots.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import { defaultPlayerScreen, newPc, STORE_VERSION, uid, useStore, type State } from './useStore.ts'
import { blankAdversary } from './factories.ts'

function createMockState(overrides: Partial<State> = {}): State {
  const activeId = uid('camp')
  const camp = { ...emptyCampaign(), name: 'Campagna Alfa' }
  return {
    ...useStore.getState(),
    activeCampaignId: activeId,
    campaignIndex: [
      {
        id: activeId,
        name: 'Campagna Alfa',
        updatedAt: 1000,
        session: 1,
        pcCount: 1,
      },
    ],
    pcs: [{ ...newPc(), id: 'pc-1', name: 'Aelar' }],
    fear: 3,
    session: 1,
    adversaries: [{ ...blankAdversary(1, 'Minion'), id: 'adv-1', name: 'Goblin' }],
    environments: [],
    domainCards: [],
    weapons: [],
    armors: [],
    loot: [],
    campaignFrames: [],
    encounters: [],
    campaign: camp,
    combat: null,
    countdowns: [{ id: 'cd-1', name: 'Timer', start: 4, current: 4, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }],
    log: [{ id: 'l1', ts: 1000, kind: 'note', text: 'Inizio' }],
    notes: 'Note della campagna Alfa',
    settings: { massiveDamage: false },
    playerScreen: defaultPlayerScreen(),
    lastRoll: null,
    ...overrides,
  }
}

function createMockDeps(initialState: State) {
  let state = { ...initialState }
  const blobs: Record<string, Blob> = {}

  const deps: CampaignSlotDeps = {
    getState: () => state,
    setState: (patch) => {
      state = { ...state, ...patch }
    },
    putBlob: async (key, blob) => {
      blobs[key] = blob
      return key
    },
    getBlob: async (key) => blobs[key],
    deleteBlob: async (key) => {
      delete blobs[key]
    },
    listBlobKeys: async () => Object.keys(blobs),
  }

  return { deps, getState: () => state, getBlobs: () => blobs }
}

describe('campaignSlots: gestione multi-campagna', () => {
  it('sliceOf contiene esattamente le 12 chiavi di campagna e nessuna di compendio/libreria', () => {
    const state = createMockState()
    const slice = sliceOf(state)

    const expectedKeys = [
      'pcs', 'fear', 'session', 'encounters', 'campaign',
      'combat', 'countdowns', 'log', 'notes', 'settings',
      'playerScreen', 'lastRoll',
    ]

    expect(Object.keys(slice).sort()).toEqual(expectedKeys.sort())
    expect(slice).not.toHaveProperty('adversaries')
    expect(slice).not.toHaveProperty('environments')
    expect(slice).not.toHaveProperty('domainCards')
    expect(slice).not.toHaveProperty('campaignFrames')
  })

  it('crea una nuova campagna inattiva e archivia il blob in IndexedDB', async () => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())

    const newId = await createCampaign('Campagna Beta', { switchTo: false }, deps)

    const state = getState()
    expect(state.campaignIndex).toHaveLength(2)
    expect(state.campaignIndex.find((c) => c.id === newId)?.name).toBe('Campagna Beta')
    expect(state.activeCampaignId).not.toBe(newId) // Rimane sulla vecchia

    const blobs = getBlobs()
    expect(blobs[`campaign:${newId}`]).toBeDefined()
  })

  it('passa a un altra campagna e ritorna: dati intatti e compendio condiviso', async () => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())
    const initialActiveId = getState().activeCampaignId

    // Crea seconda campagna e passa a quella
    const betaId = await createCampaign('Campagna Beta', { switchTo: true }, deps)

    expect(getState().activeCampaignId).toBe(betaId)
    expect(getState().campaign.name).toBe('Campagna Beta')
    expect(getState().pcs).toHaveLength(0) // Nuova campagna vuota
    expect(getState().adversaries).toHaveLength(1) // Compendio Goblin condiviso intatto!
    expect(getBlobs()[`campaign:${initialActiveId}`]).toBeDefined() // Alfa è ora archiviata

    // Modifica qualcosa in Beta
    deps.setState({
      notes: 'Appunti segreti di Beta',
      fear: 7,
    })

    // Ritorna ad Alfa
    await switchCampaign(initialActiveId, deps)

    expect(getState().activeCampaignId).toBe(initialActiveId)
    expect(getState().campaign.name).toBe('Campagna Alfa')
    expect(getState().pcs[0].name).toBe('Aelar')
    expect(getState().fear).toBe(3)
    expect(getState().notes).toBe('Note della campagna Alfa')
    expect(getState().playerScreen.blackout).toBe(true) // Schermo giocatori oscurato al cambio

    // E Beta ora è archiviata
    expect(getBlobs()[`campaign:${betaId}`]).toBeDefined()
  })

  it('switchCampaign fallisce in lettura -> stato invariato e nessun blob residuo', async () => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())
    const initialActiveId = getState().activeCampaignId

    // Simula target mancante nell'object store
    await expect(switchCampaign('camp-non-esistente', deps)).rejects.toThrow()

    // Lo stato è rimasto esattamente quello di partenza
    expect(getState().activeCampaignId).toBe(initialActiveId)
    // Nessun blob active scritto residuo
    expect(getBlobs()[`campaign:${initialActiveId}`]).toBeUndefined()
  })

  it('deleteCampaign rifiuta di eliminare la campagna attiva', async () => {
    const { deps, getState } = createMockDeps(createMockState())
    const activeId = getState().activeCampaignId

    await expect(deleteCampaign(activeId, { deleteFiles: false }, deps)).rejects.toThrow(
      'Non è possibile eliminare la campagna attiva.',
    )
  })

  it('deleteCampaign con deleteFiles elimina file referenziati solo da essa', async () => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())

    // Salva un file condiviso e uno privato della seconda campagna
    const sharedMap = new Blob(['shared map'])
    const privateMap = new Blob(['private map'])
    await deps.putBlob('map:custom-shared', sharedMap)
    await deps.putBlob('map:custom-beta-only', privateMap)
    await deps.putBlob('portrait:shared', new Blob(['shared portrait']))
    await deps.putBlob('portrait:beta-only', new Blob(['private portrait']))

    // Attiva usa sharedMap
    deps.setState({
      campaign: { ...deps.getState().campaign, mapKey: 'map:custom-shared' },
      pcs: [{ ...newPc(), portraitKey: 'portrait:shared' }],
    })

    // Crea Campagna Beta archiviata con mappa privata e mappa condivisa
    const betaSlice: CampaignSlice = {
      ...emptySlice('Campagna Beta'),
      pcs: [{ ...newPc(), portraitKey: 'portrait:beta-only' }, { ...newPc(), portraitKey: 'portrait:shared' }],
      campaign: {
        ...emptyCampaign(),
        name: 'Campagna Beta',
        mapKey: 'map:custom-beta-only',
        frame: { id: 'f', name: '', mapKey: 'map:custom-shared' } as never,
      },
    }
    const betaBlob = new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: betaSlice })], {
      type: 'application/json',
    })
    await deps.putBlob('campaign:camp-beta', betaBlob)
    deps.setState({
      campaignIndex: [...getState().campaignIndex, { id: 'camp-beta', name: 'Campagna Beta', updatedAt: 1, session: 1, pcCount: 0 }],
    })

    // Elimina Campagna Beta con deleteFiles
    await deleteCampaign('camp-beta', { deleteFiles: true }, deps)

    const blobs = getBlobs()
    expect(blobs['campaign:camp-beta']).toBeUndefined()
    expect(blobs['map:custom-beta-only']).toBeUndefined() // Eliminato perché esclusivo di Beta!
    expect(blobs['map:custom-shared']).toBeDefined() // Preservato perché usato dalla campagna attiva!
    expect(blobs['portrait:beta-only']).toBeUndefined()
    expect(blobs['portrait:shared']).toBeDefined()
  })

  it('duplica una campagna clonandone i dati con nuovo nome e nuovo ID', async () => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())
    const activeId = getState().activeCampaignId

    const dupId = await duplicateCampaign(activeId, 'Campagna Alfa (Stagione 2)', deps)

    expect(getState().campaignIndex).toHaveLength(2)
    const entry = getState().campaignIndex.find((c) => c.id === dupId)
    expect(entry?.name).toBe('Campagna Alfa (Stagione 2)')

    const dupBlob = getBlobs()[`campaign:${dupId}`]
    expect(dupBlob).toBeDefined()
    const text = await dupBlob.text()
    const data = JSON.parse(text)
    expect(data.slice.campaign.name).toBe('Campagna Alfa (Stagione 2)')
    expect(data.slice.pcs[0].name).toBe('Aelar')
  })

  it.each([true, false])('deleteCampaign conserva allegati condivisi e cancella gli esclusivi solo con deleteFiles=%s', async (deleteFiles) => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())
    const history = (keys: string[]) => [{
      id: 'sessione', session: 1, title: 'Archivio', playerRecap: '', gmNotes: '', createdAt: 1, updatedAt: 1,
      attachments: keys.map((blobKey) => ({ id: blobKey, name: 'Mappa.png', blobKey, mime: 'image/png', size: 1 })),
    }]
    const exclusive = 'history:beta-only'
    const sharedActive = 'history:shared-active'
    const sharedArchived = 'history:shared-archived'
    for (const key of [exclusive, sharedActive, sharedArchived]) await deps.putBlob(key, new Blob([key]))
    deps.setState({ campaign: { ...getState().campaign, history: history([sharedActive]) } })
    const beta = emptySlice('Beta')
    beta.campaign.history = history([exclusive, sharedActive, sharedArchived])
    const gamma = emptySlice('Gamma')
    gamma.campaign.history = history([sharedArchived])
    for (const [id, slice] of [['beta', beta], ['gamma', gamma]] as const) {
      await deps.putBlob(`campaign:${id}`, new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice })]))
    }
    deps.setState({ campaignIndex: [...getState().campaignIndex, ...['beta', 'gamma'].map((id) => ({ id, name: id, updatedAt: 1, session: 1, pcCount: 0 }))] })

    await deleteCampaign('beta', { deleteFiles }, deps)

    expect(getBlobs()['campaign:beta']).toBeUndefined()
    expect(getState().campaignIndex.some((entry) => entry.id === 'beta')).toBe(false)
    expect(getBlobs()['campaign:gamma']).toBeDefined()
    expect(getBlobs()[sharedActive]).toBeDefined()
    expect(getBlobs()[sharedArchived]).toBeDefined()
    expect(getBlobs()[exclusive] !== undefined).toBe(!deleteFiles)
  })

  it('renameCampaign rinomina sia se attiva sia se archiviata', async () => {
    const { deps, getState, getBlobs } = createMockDeps(createMockState())
    const activeId = getState().activeCampaignId

    // Rinomina attiva
    await renameCampaign(activeId, 'Alfa Rinominata', deps)
    expect(getState().campaign.name).toBe('Alfa Rinominata')
    expect(getState().campaignIndex.find((c) => c.id === activeId)?.name).toBe('Alfa Rinominata')

    // Crea archiviata e rinominala
    const betaId = await createCampaign('Beta Originale', { switchTo: false }, deps)
    await renameCampaign(betaId, 'Beta Rinominata', deps)

    expect(getState().campaignIndex.find((c) => c.id === betaId)?.name).toBe('Beta Rinominata')
    const blobText = await getBlobs()[`campaign:${betaId}`].text()
    expect(JSON.parse(blobText).slice.campaign.name).toBe('Beta Rinominata')
  })
})

describe('campaignSlots: PG tra campagne', () => {
  it('copia un PG in una campagna archiviata senza cambiare quella attiva', async () => {
    const { deps, getState } = createMockDeps(createMockState())
    const targetId = await createCampaign('Campagna Beta', { switchTo: false }, deps)
    const before = getState()
    const added = await copyPcsToCampaign(before.pcs, targetId, deps)
    expect(added).toBe(1)
    const after = getState()
    expect(after.activeCampaignId).toBe(before.activeCampaignId)
    expect(after.pcs).toEqual(before.pcs)
    const copied = await pcsOfCampaign(targetId, deps)
    expect(copied.map((p) => p.name)).toEqual(['Aelar'])
    expect(copied[0].id).not.toBe('pc-1')
    expect(after.campaignIndex.find((c) => c.id === targetId)?.pcCount).toBe(1)
  })

  it('copiando nella campagna attiva il PG compare subito con un id nuovo', async () => {
    const { deps, getState } = createMockDeps(createMockState())
    await copyPcsToCampaign(getState().pcs, getState().activeCampaignId, deps)
    expect(getState().pcs).toHaveLength(2)
    expect(new Set(getState().pcs.map((p) => p.id)).size).toBe(2)
  })

  it('segnala una campagna inesistente', async () => {
    const { deps, getState } = createMockDeps(createMockState())
    await expect(copyPcsToCampaign(getState().pcs, 'camp-inesistente', deps)).rejects.toThrow(/non trovata/)
  })
})

