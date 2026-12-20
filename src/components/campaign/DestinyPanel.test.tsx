// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useStore, newPc } from '../../store/useStore.ts'
import { emptyCampaign } from '../../rules/campaign.ts'
import { ToolsPanel } from './ToolsPanel.tsx'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', level: 8 }], campaign: { ...emptyCampaign(), trackers: [1, 2, 3, 4].map((tier) => ({ id: `d${tier}`, name: `Traccia inventata ${tier}`, rule: `doom-${tier}` as 'doom-1' | 'doom-2' | 'doom-3' | 'doom-4', perPc: false, value: 0, pcValues: {}, min: 0, max: null, note: '', sessionReset: 'none' as const })) } })
})
afterEach(cleanup)

it('le caselle sono gestibili dalla vista degli strumenti, senza nuove pagine', async () => {
  render(<ToolsPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Gestisci Traccia del Destino' }))
  expect(await screen.findByRole('dialog', { name: 'Traccia del Destino' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Attiva la traccia strutturata' })).toBeTruthy()
  expect(useStore.getState().campaign).not.toHaveProperty('destiny')
})
