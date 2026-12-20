import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { CampaignManagerModal, CampaignSelector } from './CampaignSelector.tsx'
import type { CampaignIndexEntry } from '../../types.ts'

describe('CampaignSelector: rendering e gestione campagne', () => {
  const sampleIndex: CampaignIndexEntry[] = [
    {
      id: 'camp-1',
      name: 'La Spada Spezzata',
      session: 4,
      pcCount: 3,
      updatedAt: 1710000000000,
    },
    {
      id: 'camp-2',
      name: 'I Misteri di Karst',
      session: 1,
      pcCount: 0,
      updatedAt: 1710000100000,
    },
  ]

  it('mostra il nome della campagna attiva nel selettore tramite props', () => {
    const html = renderToString(
      <CampaignSelector
        activeCampaignId="camp-1"
        currentCampaignName="La Spada Spezzata"
        campaignIndex={sampleIndex}
      />,
    )

    expect(html).toContain('La Spada Spezzata')
    expect(html).toContain('data-icon="session-campaign"')
  })

  it('CampaignManagerModal elenca tutte le campagne e contrassegna quella attiva', () => {
    const html = renderToString(
      <CampaignManagerModal
        onClose={() => {}}
        onNewCampaign={() => {}}
        activeCampaignId="camp-1"
        campaignIndex={sampleIndex}
      />,
    )

    expect(html).toContain('La Spada Spezzata')
    expect(html).toContain('I Misteri di Karst')
    expect(html).toContain('Attiva')
    // Verifica che mostri sessione e numero PG
    expect(html).toContain('<td>4</td>')
    expect(html).toContain('<td>3</td>')
  })
})
