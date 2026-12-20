// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { structureAdventure } from '../../import/adventure/structure.ts'
import { newCampaignAdventure } from '../../rules/adventure.ts'
import { useStore } from '../../store/useStore.ts'
import { AdventureReader } from './AdventureReader.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

// avventura inventata con sette scene in due parti
const MD = [
  '# La fiera dei lampioni',
  '## Parte 1 — La città',
  '### Scena 1: Il mercato',
  'Bancarelle e lanterne.',
  '### Scena 2: Il ponte',
  'Un ponte di corda.',
  '### Scena 3: La torre',
  'Il guardiano della lanterna maggiore.',
  '## Parte 2 — Il bosco',
  '### Scena 4: Il sentiero',
  'Radici e nebbia.',
  '### Scena 5: La radura',
  'Una lanterna caduta tra le foglie.',
  '### Scena 6: Il covo',
  'Ladri di luce.',
  '### Scena 7: Il ritorno',
  'La festa ricomincia.',
].join('\n\n')

function setup() {
  const { adventure } = structureAdventure(markdownToBlocks(MD), { fileName: 'fiera.md', kind: 'markdown', now: 0 })
  const link = { ...newCampaignAdventure(adventure, { active: true, adversaryIds: [], environmentIds: [] }), playedSceneIds: [adventure.parts[0].scenes[0].id], currentSceneId: adventure.parts[0].scenes[1].id }
  render(<AdventureReader adventure={adventure} link={link} />)
}

describe('indice delle scene', () => {
  it('parti richiudibili con le scene giocate, ricerca nel titolo e nel testo', async () => {
    setup()
    const links = () => [...document.querySelectorAll('.adventure-scene-link')].map((b) => b.textContent?.replace(/^\W+/, '').trim())
    expect(links()).toHaveLength(7)
    expect(screen.getByText('1/3')).toBeTruthy()
    expect(screen.getByText('0/4')).toBeTruthy()
    // lo stato non è solo il simbolo: chi usa un lettore di schermo lo sente a parole
    expect(screen.getByRole('button', { name: /^Scena 1: Il mercato\s*\(giocata\)$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Scena 2: Il ponte\s*\(in corso\)$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Scena 4: Il sentiero' })).toBeTruthy()

    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: 'Cerca nelle scene' }), 'lanterna')
    // «lanterna» è nel testo di due scene, una per parte
    expect(links()).toEqual(['Scena 3: La torre', 'Scena 5: La radura'])

    await user.clear(screen.getByRole('searchbox', { name: 'Cerca nelle scene' }))
    await user.type(screen.getByRole('searchbox', { name: 'Cerca nelle scene' }), 'drago')
    expect(links()).toEqual([])
    expect(screen.getByText('Nessuna scena con queste parole.')).toBeTruthy()
  })
})
