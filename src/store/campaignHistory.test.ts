import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore.ts'

describe('Azioni dello store: storico campagna', () => {
  beforeEach(() => {
    useStore.getState().resetAll()
  })

  it('aggiunge una voce con ID, timestamp, sessione e contenuti corretti', () => {
    const before = Date.now()
    const id = useStore.getState().addCampaignHistoryEntry({
      session: 2,
      title: 'Sessione 2: La caverna delle ombre',
      playerRecap: 'I PG hanno esplorato la caverna e trovato la reliquia.',
      gmNotes: 'Il culto sta preparando un contrattacco alle mura orientali.',
    })

    const after = Date.now()
    const { history } = useStore.getState().campaign
    expect(history).toHaveLength(1)
    const entry = history[0]
    expect(entry.id).toBe(id)
    expect(entry.session).toBe(2)
    expect(entry.title).toBe('Sessione 2: La caverna delle ombre')
    expect(entry.playerRecap).toBe('I PG hanno esplorato la caverna e trovato la reliquia.')
    expect(entry.gmNotes).toBe('Il culto sta preparando un contrattacco alle mura orientali.')
    expect(entry.createdAt).toBeGreaterThanOrEqual(before)
    expect(entry.createdAt).toBeLessThanOrEqual(after)
    expect(entry.updatedAt).toBe(entry.createdAt)
  })

  it('modifica aggiorna solo la voce richiesta e rinnova updatedAt', async () => {
    const id1 = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Sessione 1',
      playerRecap: 'Inizio viaggio',
      gmNotes: 'Segreto 1',
    })

    const id2 = useStore.getState().addCampaignHistoryEntry({
      session: 2,
      title: 'Sessione 2',
      playerRecap: 'Arrivo in città',
      gmNotes: 'Segreto 2',
    })

    const entry1Before = useStore.getState().campaign.history.find((e) => e.id === id1)!
    const initialCreatedAt = entry1Before.createdAt

    // Piccola attesa per verificare l'incremento di updatedAt
    await new Promise((resolve) => setTimeout(resolve, 10))

    useStore.getState().updateCampaignHistoryEntry(id1, {
      session: 1,
      title: 'Sessione 1 (Modificata)',
      playerRecap: 'Inizio viaggio verso nord',
      gmNotes: 'Segreto 1 svelato parzialmente',
    })

    const { history } = useStore.getState().campaign
    const entry1After = history.find((e) => e.id === id1)!
    const entry2After = history.find((e) => e.id === id2)!

    expect(entry1After.title).toBe('Sessione 1 (Modificata)')
    expect(entry1After.playerRecap).toBe('Inizio viaggio verso nord')
    expect(entry1After.gmNotes).toBe('Segreto 1 svelato parzialmente')
    expect(entry1After.createdAt).toBe(initialCreatedAt)
    expect(entry1After.updatedAt).toBeGreaterThan(initialCreatedAt)

    // entry2 non deve essere stata toccata
    expect(entry2After.title).toBe('Sessione 2')
    expect(entry2After.playerRecap).toBe('Arrivo in città')
  })

  it('cancellazione rimuove solo la voce scelta', () => {
    const id1 = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'S1',
      playerRecap: 'R1',
      gmNotes: 'GM1',
    })
    const id2 = useStore.getState().addCampaignHistoryEntry({
      session: 2,
      title: 'S2',
      playerRecap: 'R2',
      gmNotes: 'GM2',
    })

    useStore.getState().removeCampaignHistoryEntry(id1)
    const { history } = useStore.getState().campaign
    expect(history.map((e) => e.id)).toEqual([id2])
  })

  it('cancellazione della voce in onda azzera la selezione player screen', () => {
    const id = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'S1',
      playerRecap: 'R1',
      gmNotes: 'GM1',
    })

    useStore.getState().setPlayerScreen({
      showCampaignRecap: true,
      campaignRecapEntryId: id,
    })

    expect(useStore.getState().playerScreen.showCampaignRecap).toBe(true)
    expect(useStore.getState().playerScreen.campaignRecapEntryId).toBe(id)

    useStore.getState().removeCampaignHistoryEntry(id)

    const ps = useStore.getState().playerScreen
    expect(ps.showCampaignRecap).toBe(false)
    expect(ps.campaignRecapEntryId).toBeNull()
  })

  it('le note globali della sessione restano invariate quando si archivia', () => {
    useStore.getState().setNotes('Appunti grezzi presi al volo durante la sessione')

    useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Sessione 1',
      playerRecap: useStore.getState().notes,
      gmNotes: 'Note segrete',
    })

    expect(useStore.getState().notes).toBe('Appunti grezzi presi al volo durante la sessione')
  })

  it('gestisce il riferimento alla trascrizione (aggiunta, aggiornamento e rimozione)', () => {
    const transcript = {
      source: 'tessitura' as const,
      sourceSessionId: 'sess-123',
      sourceSessionName: 'Sessione 1 Tessitura',
      importedAt: 123456789,
      blobKey: 'transcript:tessitura:sess-123:h1',
      speakerMap: { SPEAKER_00: 'gm' },
    }

    const id = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'S1',
      playerRecap: 'Recap',
      gmNotes: 'GM',
      transcript,
    })

    let entry = useStore.getState().campaign.history.find((e) => e.id === id)!
    expect(entry.transcript).toEqual(transcript)

    const updatedTranscript = {
      ...transcript,
      speakerMap: { SPEAKER_00: 'gm', SPEAKER_01: 'pc:tabitha' },
    }

    useStore.getState().updateCampaignHistoryEntry(id, {
      transcript: updatedTranscript,
    })

    entry = useStore.getState().campaign.history.find((e) => e.id === id)!
    expect(entry.transcript).toEqual(updatedTranscript)

    useStore.getState().updateCampaignHistoryEntry(id, {
      transcript: undefined,
    })

    entry = useStore.getState().campaign.history.find((e) => e.id === id)!
    expect(entry.transcript).toBeUndefined()
  })

  it('salva l istantanea di stato se fornita e non la include se omessa', () => {
    const snapshot = {
      takenAt: 123456,
      fear: 3,
      pcs: [
        {
          id: 'pc-1',
          name: 'Aelar',
          level: 2,
          hpMarked: 1,
          hpMax: 6,
          stressMarked: 2,
          stressMax: 5,
          hope: 3,
          conditions: ['vulnerable' as const],
          dead: false,
          unconscious: false,
          gold: { handfuls: 0, bags: 1, chests: 0 },
        },
      ],
      countdowns: [{ id: 'cd-1', name: 'Marea', current: 2, start: 6 }],
      trackers: [{ id: 'tr-1', name: 'Fama', value: 4, pcValues: {} }],
    }

    const idWith = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Con snapshot',
      playerRecap: 'R1',
      gmNotes: 'G1',
      snapshot,
    })

    const idWithout = useStore.getState().addCampaignHistoryEntry({
      session: 2,
      title: 'Senza snapshot',
      playerRecap: 'R2',
      gmNotes: 'G2',
    })

    const entryWith = useStore.getState().campaign.history.find((e) => e.id === idWith)!
    const entryWithout = useStore.getState().campaign.history.find((e) => e.id === idWithout)!

    expect(entryWith.snapshot).toEqual(snapshot)
    expect(entryWithout.snapshot).toBeUndefined()
  })

  it('updateCampaignHistoryEntry conserva l istantanea esistente', () => {
    const snapshot = {
      takenAt: 123456,
      fear: 2,
      pcs: [],
      countdowns: [],
      trackers: [],
    }

    const id = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Originale',
      playerRecap: 'R',
      gmNotes: 'G',
      snapshot,
    })

    useStore.getState().updateCampaignHistoryEntry(id, {
      title: 'Modificato',
      gmNotes: 'Nuove note GM',
    })

    const entry = useStore.getState().campaign.history.find((e) => e.id === id)!
    expect(entry.title).toBe('Modificato')
    expect(entry.gmNotes).toBe('Nuove note GM')
    expect(entry.snapshot).toEqual(snapshot)
  })

  it('clearCampaignHistorySnapshot rimuove solo l istantanea aggiornando updatedAt', () => {
    const snapshot = {
      takenAt: 123456,
      fear: 2,
      pcs: [],
      countdowns: [],
      trackers: [],
    }

    const id = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Da ripulire',
      playerRecap: 'R',
      gmNotes: 'G',
      snapshot,
    })

    const originalUpdatedAt = useStore.getState().campaign.history.find((e) => e.id === id)!.updatedAt

    useStore.getState().clearCampaignHistorySnapshot(id)

    const entry = useStore.getState().campaign.history.find((e) => e.id === id)!
    expect(entry.snapshot).toBeUndefined()
    expect(entry.title).toBe('Da ripulire')
    expect(entry.session).toBe(1)
    expect(entry.updatedAt).toBeGreaterThanOrEqual(originalUpdatedAt)
  })
})

