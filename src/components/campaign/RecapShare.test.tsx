import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { CampaignJournalModal, EntryShareButtons } from './RecapShare.tsx'
import type { CampaignHistoryEntry } from '../../types.ts'

describe('RecapShare components', () => {
  const dummyEntry: CampaignHistoryEntry = {
    id: 'h1',
    session: 5,
    title: 'La tana del basilisco',
    playerRecap: 'I personaggi hanno sconfitto la bestia.',
    gmNotes: 'GM_CONFIDENTIAL_SECRET_12345',
    createdAt: 1000,
    updatedAt: 1000,
  }

  it('EntryShareButtons mostra i pulsanti di copia solo se c’è un recap', () => {
    const htmlWithRecap = renderToString(<EntryShareButtons entry={dummyEntry} />)
    expect(htmlWithRecap).toContain('Copia per chat')
    expect(htmlWithRecap).toContain('Markdown')
    expect(htmlWithRecap).not.toContain('GM_CONFIDENTIAL_SECRET_12345')

    const emptyEntry: CampaignHistoryEntry = {
      ...dummyEntry,
      playerRecap: '   ',
    }
    const htmlEmpty = renderToString(<EntryShareButtons entry={emptyEntry} />)
    expect(htmlEmpty).toBe('')
  })

  it('CampaignJournalModal visualizza il diario e le opzioni senza esporre segreti GM', () => {
    const html = renderToString(
      <CampaignJournalModal
        campaignName="Cronache di Daggerheart"
        campaignFrameName="Terre Selvagge"
        entries={[dummyEntry]}
        onClose={() => {}}
      />,
    )

    expect(html).toContain('Diario della campagna')
    expect(html).toContain('Cronache di Daggerheart')
    expect(html).toContain('Terre Selvagge')
    expect(html).toContain('Sessione 5')
    expect(html).toContain('I personaggi hanno sconfitto la bestia.')
    expect(html).toContain('Copia Markdown')
    expect(html).toContain('Scarica .md')
    expect(html).toContain('Stampa / Salva PDF')
    // Verifica rigorosa: note GM mai presenti nel rendering del diario
    expect(html).not.toContain('GM_CONFIDENTIAL_SECRET_12345')
  })
})
