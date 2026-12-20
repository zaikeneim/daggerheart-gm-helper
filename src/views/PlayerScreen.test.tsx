import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { PlayerScreen } from './PlayerScreen.tsx'
import { newPc, useStore } from '../store/useStore.ts'

vi.mock('../storage/useBlobUrl.ts', () => ({ useBlobUrl: (key: string | null) => ({ url: key ? `blob:${key}` : null, missing: false }) }))

describe('PlayerScreen: rendering e privacy del recap di campagna', () => {
  beforeEach(() => {
    useStore.getState().resetAll()
  })

  it('mostra il recap selezionato dal GM senza mai esporre gli appunti privati', () => {
    const entryId = useStore.getState().addCampaignHistoryEntry({
      session: 3,
      title: 'La caduta del bastione',
      playerRecap: 'I campioni hanno protetto il villaggio dall invasione.',
      gmNotes: 'SUPER_SECRET_GM_NOTE_DO_NOT_LEAK',
    })

    useStore.getState().setPlayerScreen({
      showCampaignRecap: true,
      campaignRecapEntryId: entryId,
    })

    const state = useStore.getState()
    const html = renderToString(<PlayerScreen settings={state.playerScreen} campaign={state.campaign} />)

    expect(html).toContain('Sessione 3')
    expect(html).toContain('La caduta del bastione')
    expect(html).toContain('I campioni hanno protetto il villaggio dall invasione.')
    expect(html).toContain('ps-recap')
    // Verifica rigorosa di riservatezza: gmNotes non deve MAI essere presente
    expect(html).not.toContain('SUPER_SECRET_GM_NOTE_DO_NOT_LEAK')
  })

  it('non mostra la sezione recap se showCampaignRecap è false', () => {
    const entryId = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Inizio',
      playerRecap: 'Recap pubblico',
      gmNotes: 'Note GM',
    })

    useStore.getState().setPlayerScreen({
      showCampaignRecap: false,
      campaignRecapEntryId: entryId,
    })

    const state = useStore.getState()
    const html = renderToString(<PlayerScreen settings={state.playerScreen} campaign={state.campaign} />)
    expect(html).not.toContain('ps-recap')
    expect(html).not.toContain('Recap pubblico')
  })

  it('non rivela il ritratto salvato nella scheda finché il GM non lo seleziona', () => {
    const pc = { ...newPc(), name: 'Edo', portraitKey: 'portrait:segreto' }
    const state = useStore.getState()
    const hidden = renderToString(<PlayerScreen settings={state.playerScreen} campaign={state.campaign} pcs={[pc]} />)
    expect(hidden).not.toContain('ps-portrait-name')
    useStore.getState().setPlayerScreen({ image: 'portrait', portraitKey: pc.portraitKey, portraitName: 'Ritratto scelto' })
    const shown = renderToString(<PlayerScreen settings={useStore.getState().playerScreen} campaign={state.campaign} pcs={[pc]} />)
    expect(shown).toContain('Ritratto scelto')
    expect(shown).toContain('ps-portrait-name')
  })

  it('non mostra la sezione recap se l ID selezionato non esiste', () => {
    useStore.getState().setPlayerScreen({
      showCampaignRecap: true,
      campaignRecapEntryId: 'non-existent-id',
    })

    const state = useStore.getState()
    const html = renderToString(<PlayerScreen settings={state.playerScreen} campaign={state.campaign} />)
    expect(html).not.toContain('ps-recap')
  })

  it('non mostra la sezione recap se il testo del recap è vuoto', () => {
    const entryId = useStore.getState().addCampaignHistoryEntry({
      session: 1,
      title: 'Solo note GM',
      playerRecap: '   ',
      gmNotes: 'Segreto',
    })

    useStore.getState().setPlayerScreen({
      showCampaignRecap: true,
      campaignRecapEntryId: entryId,
    })

    const state = useStore.getState()
    const html = renderToString(<PlayerScreen settings={state.playerScreen} campaign={state.campaign} />)
    expect(html).not.toContain('ps-recap')
    expect(html).not.toContain('Segreto')
  })

  it('non trapela mai lo snapshot dello stato (Paura, countdown segreti, tracciati) sullo schermo giocatori', () => {
    const entryId = useStore.getState().addCampaignHistoryEntry({
      session: 4,
      title: 'Tavolo con snapshot',
      playerRecap: 'I giocatori hanno esplorato il labirinto.',
      gmNotes: 'Segreto',
      snapshot: {
        takenAt: Date.now(),
        fear: 11,
        pcs: [
          {
            id: 'pc-secret',
            name: 'PersonaggioNascosto',
            level: 5,
            hpMarked: 2,
            hpMax: 6,
            stressMarked: 1,
            stressMax: 5,
            hope: 4,
            conditions: ['vulnerable'],
            dead: false,
            unconscious: false,
            gold: { handfuls: 9, bags: 9, chests: 3 },
          },
        ],
        countdowns: [{ id: 'cd-sec', name: 'CONTO_SEGRETO_APOCALISSE', current: 1, start: 4 }],
        trackers: [{ id: 'tr-sec', name: 'TRACCIATO_COMPLOTTO', value: 7, pcValues: {} }],
      },
    })

    useStore.getState().setPlayerScreen({
      showCampaignRecap: true,
      campaignRecapEntryId: entryId,
    })

    const state = useStore.getState()
    const html = renderToString(<PlayerScreen settings={state.playerScreen} campaign={state.campaign} />)

    expect(html).toContain('I giocatori hanno esplorato il labirinto.')
    // Privacy checks: nessun dato proveniente dallo snapshot compare a schermo
    expect(html).not.toContain('CONTO_SEGRETO_APOCALISSE')
    expect(html).not.toContain('TRACCIATO_COMPLOTTO')
    expect(html).not.toContain('PersonaggioNascosto')
    expect(html).not.toContain('Stato del tavolo')
    expect(html).not.toContain('Istantanea')
  })
})
