import { describe, expect, it } from 'vitest'
import { emptyCampaign } from '../rules/campaign.ts'
import { defaultPlayerScreen } from '../store/useStore.ts'
import { allReferencedBlobKeys, isBackupableKey, referencedBlobKeys } from './blobRefs.ts'
import { categorize, findOrphans } from './storageInfo.ts'

describe('riferimenti IndexedDB', () => {
  it('immagini delle carte homebrew e ritratti: in uso finché esistono, mai nel backup, categoria propria', () => {
    const keys = referencedBlobKeys({
      campaign: emptyCampaign(),
      campaignFrames: [],
      pcs: [{ portraitKey: 'portrait:pg-inventato' }],
      adversaries: [{ portraitKey: 'portrait:avversario-inventato' }],
      domainCards: [{ image: 'homebrew-card:custom-card-maree-onda' }, {}],
    })
    expect([...keys]).toEqual(expect.arrayContaining(['portrait:pg-inventato', 'portrait:avversario-inventato', 'homebrew-card:custom-card-maree-onda']))
    expect(findOrphans(['homebrew-card:custom-card-maree-onda', 'homebrew-card:carta-tolta'], keys)).toEqual(['homebrew-card:carta-tolta'])
    expect(categorize('homebrew-card:custom-card-maree-onda')).toBe('homebrewCards')
    expect(isBackupableKey('homebrew-card:custom-card-maree-onda')).toBe(false)
  })

  it('raccoglie solo le chiavi raggiungibili e protegge l’indice del manuale', () => {
    const campaign = {
      ...emptyCampaign(),
      mapKey: 'map:custom-main',
      history: [
        {
          id: 'h', session: 1, title: '', playerRecap: '', gmNotes: '', createdAt: 1, updatedAt: 1,
          transcript: { source: 'tessitura' as const, sourceSessionId: 's', sourceSessionName: '', importedAt: 1, blobKey: 'transcript:one', speakerMap: {} },
        },
      ],
    }
    const keys = referencedBlobKeys({
      campaign,
      campaignFrames: [{ id: 'f', name: '', mapKey: 'map:custom-frame' } as never],
      playerScreen: { ...defaultPlayerScreen(), handoutKey: 'handout:image' },
      campaignIndex: [{ id: 'camp-archived' }],
    })
    expect(keys).toEqual(new Set(['book:index', 'map:custom-main', 'map:custom-frame', 'handout:image', 'transcript:one', 'campaign:camp-archived']))
  })

  it('usa una lista consentita per i file esportabili', () => {
    expect(isBackupableKey('map:custom-a')).toBe(true)
    expect(isBackupableKey('handout:a')).toBe(true)
    expect(isBackupableKey('portrait:a')).toBe(true)
    expect(isBackupableKey('transcript:a')).toBe(true)
    expect(isBackupableKey('campaign:camp-123')).toBe(true)
    expect(isBackupableKey('map:manuale')).toBe(false)
    expect(isBackupableKey('book:index')).toBe(false)
  })

  it('protegge i ritratti privati di PG, PNG, avversari e quello mostrato ai giocatori', () => {
    const keys = referencedBlobKeys({
      campaign: { ...emptyCampaign(), npcs: [{ portraitKey: 'portrait:npc' }] as never },
      campaignFrames: [],
      pcs: [{ portraitKey: 'portrait:pc' }],
      adversaries: [{ portraitKey: 'portrait:adversary' }],
      playerScreen: { ...defaultPlayerScreen(), portraitKey: 'portrait:shown' },
    })
    for (const key of ['portrait:npc', 'portrait:pc', 'portrait:adversary', 'portrait:shown']) expect(keys.has(key)).toBe(true)
  })

  it('allReferencedBlobKeys unisce i riferimenti della campagna attiva con quelli delle archiviate', async () => {
    const activeCampaign = {
      ...emptyCampaign(),
      mapKey: 'map:custom-active',
    }
    const archivedSlice = {
      campaign: {
        ...emptyCampaign(),
        mapKey: 'map:custom-archived',
        npcs: [{ portraitKey: 'portrait:archived-npc' }] as never,
        history: [{ id: 'h2', transcript: { blobKey: 'transcript:archived' } }],
      },
      pcs: [{ portraitKey: 'portrait:archived-pc' }],
      playerScreen: { handoutKey: 'handout:archived', portraitKey: 'portrait:archived-shown' },
    }
    const mockStore: Record<string, Blob> = {
      'campaign:camp-2': new Blob([JSON.stringify({ schemaVersion: 6, slice: archivedSlice })], { type: 'application/json' }),
    }

    const keys = await allReferencedBlobKeys(
      {
        campaign: activeCampaign,
        campaignFrames: [],
        campaignIndex: [{ id: 'camp-2' }],
      },
      async (key) => mockStore[key] ?? null,
    )

    expect(keys.has('map:custom-active')).toBe(true)
    expect(keys.has('campaign:camp-2')).toBe(true)
    expect(keys.has('map:custom-archived')).toBe(true)
    expect(keys.has('transcript:archived')).toBe(true)
    expect(keys.has('handout:archived')).toBe(true)
    for (const key of ['portrait:archived-npc', 'portrait:archived-pc', 'portrait:archived-shown']) expect(keys.has(key)).toBe(true)
  })
})

describe('avventure nell’archivio', () => {
  const link = (adventureId: string, shareable: boolean) => ({
    adventureId, title: '', status: 'planned' as const, currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable,
  })

  it('protegge le avventure di tutte le campagne, esporta solo quelle condivisibili', async () => {
    const archivedSlice = { campaign: { ...emptyCampaign(), adventures: [link('archiviata-mia', true), link('archiviata-pdf', false)] } }
    const store: Record<string, Blob> = { 'campaign:c2': new Blob([JSON.stringify({ schemaVersion: 6, slice: archivedSlice })]) }
    const state = { campaign: { ...emptyCampaign(), adventures: [link('mia', true), link('ufficiale', false)] }, campaignFrames: [], campaignIndex: [{ id: 'c2' }] }
    const get = async (key: string) => store[key] ?? null

    const all = await allReferencedBlobKeys(state, get)
    for (const k of ['adventure:mia', 'adventure:ufficiale', 'adventure:archiviata-mia', 'adventure:archiviata-pdf']) expect(all.has(k)).toBe(true)

    const backup = await allReferencedBlobKeys(state, get, { forBackup: true })
    expect(backup.has('adventure:mia')).toBe(true)
    expect(backup.has('adventure:archiviata-mia')).toBe(true)
    expect(backup.has('adventure:ufficiale')).toBe(false)
    expect(backup.has('adventure:archiviata-pdf')).toBe(false)
    expect(isBackupableKey('adventure:x')).toBe(true)
  })

  it('protegge le avventure solo in archivio; nel backup le private restano fuori', async () => {
    const state = {
      campaign: { ...emptyCampaign(), adventures: [link('in-campagna', true)] },
      campaignFrames: [],
      adventureLibrary: [
        { id: 'in-campagna', shareable: true },
        { id: 'solo-archivio', shareable: true },
        { id: 'solo-archivio-pdf', shareable: false },
      ],
    }
    expect(referencedBlobKeys(state).has('adventure:solo-archivio-pdf')).toBe(true)
    const all = await allReferencedBlobKeys(state, async () => null)
    for (const k of ['adventure:in-campagna', 'adventure:solo-archivio', 'adventure:solo-archivio-pdf']) expect(all.has(k)).toBe(true)
    const backup = await allReferencedBlobKeys(state, async () => null, { forBackup: true })
    expect(backup.has('adventure:solo-archivio')).toBe(true)
    expect(backup.has('adventure:solo-archivio-pdf')).toBe(false)
  })

  it('un documento privato in archivio resta fuori dal backup anche se una campagna lo segna condivisibile', async () => {
    const state = { campaign: { ...emptyCampaign(), adventures: [link('mista', true)] }, campaignFrames: [], adventureLibrary: [{ id: 'mista', shareable: false }] }
    const backup = await allReferencedBlobKeys(state, async () => null, { forBackup: true })
    expect(backup.has('adventure:mista')).toBe(false)
  })
})

describe('allegati dello storico malformati', () => {
  it('non interrompono riferimenti attivi né quelli delle campagne archiviate', async () => {
    const good = { id: 'ok', blobKey: 'history:ok', name: 'Mappa inventata', mime: 'image/png', size: 3 }
    const campaign = { ...emptyCampaign(), history: [{ id: 'a', attachments: { rotto: true } }, { id: 'b', attachments: [null, { blobKey: 3 }, good] }] as never }
    expect(referencedBlobKeys({ campaign, campaignFrames: [] }).has('history:ok')).toBe(true)
    const link = { adventureId: 'privata', title: '', status: 'planned', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false }
    const slice = { campaign: { ...emptyCampaign(), history: [{ id: 'h', attachments: 'rotto' }], adventures: [link] } }
    const store: Record<string, Blob> = { 'campaign:arch': new Blob([JSON.stringify({ schemaVersion: 6, slice })], { type: 'application/json' }) }
    const keys = await allReferencedBlobKeys({ campaign: emptyCampaign(), campaignFrames: [], campaignIndex: [{ id: 'arch' }] }, async (key) => store[key] ?? null)
    // un allegato rotto non deve far perdere l'avventura usata solo da quella campagna
    expect(keys.has('adventure:privata')).toBe(true)
  })
})
