// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AdventureReadiness } from './AdventureReadiness.tsx'
import { useStore } from '../../store/useStore.ts'
import { ADVENTURE_TEMPLATE_MD } from '../../data/adventureTemplate.ts'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { structureAdventure } from '../../import/adventure/structure.ts'
import { newCampaignAdventure } from '../../rules/adventure.ts'
import { adventureReadiness } from '../../rules/adventureReadiness.ts'

const { listBlobKeys } = vi.hoisted(() => ({ listBlobKeys: vi.fn<() => Promise<string[]>>() }))
vi.mock('../../storage/blobStore.ts', () => ({ listBlobKeys }))
afterEach(() => { cleanup(); vi.clearAllMocks() })
it('un archivio file non verificabile non diventa un rapporto completamente verde', async () => {
  useStore.getState().resetAll()
  listBlobKeys.mockRejectedValue(new Error('Archivio non disponibile'))
  const { adventure } = structureAdventure(markdownToBlocks(ADVENTURE_TEMPLATE_MD), { fileName: 'originale.md', kind: 'markdown' })
  adventure.adversaryIds = []; adventure.environmentIds = []
  adventure.parts = [{ ...adventure.parts[0], scenes: [{ ...adventure.parts[0].scenes[0], adversaryIds: [], environmentId: null, encounter: undefined, gmText: '', readAloud: [], countdowns: [] }] }]
  const link = newCampaignAdventure(adventure, { active: true, adversaryIds: [], environmentIds: [] })
  expect(adventureReadiness(adventure, link, useStore.getState(), null)).toEqual([])
  render(<AdventureReadiness adventure={adventure} link={link} onScene={() => undefined} />)
  expect((await screen.findByRole('alert')).textContent).toContain('Impossibile verificare i file locali')
  expect(screen.queryByText(/Nessun problema nei controlli eseguiti/)).toBeNull()
})
