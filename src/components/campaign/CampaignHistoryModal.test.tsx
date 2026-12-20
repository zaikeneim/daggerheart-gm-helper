import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { CampaignHistoryModal } from './CampaignHistoryModal.tsx'

describe('CampaignHistoryModal: logDraft prop e comportamento additivo', () => {
  const initial = {
    session: 2,
    title: 'Sessione 2',
    playerRecap: 'I PG sono giunti alla capitale.',
    gmNotes: 'Segreto del GM',
  }

  it('senza logDraft non mostra il pulsante di aggiunta eventi (percorso Storico invariato)', () => {
    const html = renderToString(
      <CampaignHistoryModal
        initial={initial}
        onClose={() => {}}
      />,
    )

    expect(html).toContain('Recap per i giocatori')
    expect(html).not.toContain('Aggiungi eventi dal diario')
  })

  it('con logDraft mostra il pulsante per accodare gli eventi dal diario', () => {
    const draft = 'Eventi della sessione (bozza da riscrivere):\n- Scontro: Banditi'
    const html = renderToString(
      <CampaignHistoryModal
        initial={initial}
        logDraft={draft}
        onClose={() => {}}
      />,
    )

    expect(html).toContain('Aggiungi eventi dal diario')
    expect(html).toContain('Il recap è visibile ai giocatori se lo mostri: rileggilo prima.')
  })

  it('mostra il checkbox snapshot solo quando offerSnapshot è true per una nuova voce', () => {
    const withoutOffer = renderToString(
      <CampaignHistoryModal
        initial={initial}
        onClose={() => {}}
      />,
    )
    expect(withoutOffer).not.toContain('Salva lo stato del tavolo')

    const withOfferNew = renderToString(
      <CampaignHistoryModal
        initial={initial}
        offerSnapshot
        onClose={() => {}}
      />,
    )
    expect(withOfferNew).toContain('Salva lo stato del tavolo')

    const withOfferEdit = renderToString(
      <CampaignHistoryModal
        initial={{ ...initial, id: 'hist-1' }}
        offerSnapshot
        onClose={() => {}}
      />,
    )
    expect(withOfferEdit).not.toContain('Salva lo stato del tavolo')
  })
})
