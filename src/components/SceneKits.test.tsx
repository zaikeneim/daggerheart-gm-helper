// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SceneKits } from './SceneKits.tsx'
import { useStore } from '../store/useStore.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import type { SceneKit } from '../rules/sceneKits.ts'
vi.mock('../storage/blobStore.ts', () => ({ listBlobKeys: () => Promise.resolve([]) }))
afterEach(cleanup)
it('un archivio malformato dà un avviso e non manda in errore la finestra', () => {
  useStore.getState().resetAll()
  useStore.setState({ campaign: { ...emptyCampaign(), sceneKits: { invalid: true } as unknown as SceneKit[] } })
  expect(() => render(<SceneKits campaignId={useStore.getState().activeCampaignId} onClose={() => undefined} />)).not.toThrow()
  expect(screen.getByRole('alert').textContent).toContain('Archivio non valido')
})
