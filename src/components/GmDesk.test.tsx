// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import { GmDesk } from './GmDesk.tsx'
vi.mock('./adventure/adventureHooks.ts', () => ({ useAdventureDoc: () => null }))
afterEach(cleanup)
it('una scena corrente senza documento resta un riferimento mancante, non una scheda già aperta', () => {
  useStore.getState().resetAll()
  useStore.setState({ campaign: { ...emptyCampaign(), adventures: [{ adventureId: 'a', title: 'Prova originale', currentSceneId: 's', status: 'active', playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: true }], gmDesk: { columns: 2, pins: [{ kind: 'scene', id: 'p', adventureId: 'a', sceneId: 's' }] } } })
  render(<GmDesk />)
  expect(screen.getByText(/Riferimento non disponibile/)).toBeTruthy()
  expect(screen.queryByText(/già aperta nel riquadro sopra/)).toBeNull()
  expect(useStore.getState().campaign.gmDesk?.pins).toHaveLength(1)
})
