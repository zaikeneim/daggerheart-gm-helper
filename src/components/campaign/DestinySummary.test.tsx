// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useStore } from '../../store/useStore.ts'
import { emptyCampaign } from '../../rules/campaign.ts'
import { CampaignSummary } from './CampaignSummary.tsx'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ fear: 2, campaign: { ...emptyCampaign(), trackers: [{ id: 'd', name: 'Contatore inventato', rule: 'doom-4', value: 2, perPc: false, pcValues: {}, min: 0, max: null, note: '', sessionReset: 'none' }] } })
})
afterEach(cleanup)
it('il riepilogo non dimentica la Paura del quarto rango nel percorso precedente', async () => {
  render(<CampaignSummary onOpen={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Contatore inventato più' }))
  expect(useStore.getState().campaign.trackers[0].value).toBe(3); expect(useStore.getState().fear).toBe(4)
  await userEvent.click(screen.getByRole('button', { name: 'Contatore inventato meno' }))
  expect(useStore.getState().fear).toBe(4)
})
it('la traccia strutturata non si può modificare dai contatori rapidi', async () => {
  useStore.getState().setCampaign({ destiny: { version: 1, marked: ['4.1', '4.2'], startedSession: 1, resolvedSessions: [] } })
  render(<CampaignSummary onOpen={() => {}} />)
  const plus = screen.getByRole('button', { name: 'Contatore inventato più' })
  expect((plus as HTMLButtonElement).disabled).toBe(true)
  await userEvent.click(plus)
  expect(useStore.getState().campaign.trackers[0].value).toBe(2); expect(useStore.getState().fear).toBe(2)
})
