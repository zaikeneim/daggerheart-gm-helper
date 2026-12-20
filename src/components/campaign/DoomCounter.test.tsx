// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../../store/useStore.ts'
import { emptyCampaign } from '../../rules/campaign.ts'
import { ToolsPanel } from './ToolsPanel.tsx'
beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)
function setup(value: number, fear: number, max: number | null = null) {
  useStore.setState({ fear, campaign: { ...emptyCampaign(), trackers: [{ id: 'd', name: 'Traccia originale di prova', rule: 'doom-4', value, perPc: false, pcValues: {}, min: 0, max, note: '', sessionReset: 'none' }] } })
  render(<ToolsPanel />)
}
describe('Ultimo Cataclisma: totale precedente, non nuova casella inclusa', () => {
  it.each([{ value: 0, fear: 2, expected: 2 }, { value: 1, fear: 2, expected: 3 }, { value: 3, fear: 2, expected: 5 }, { value: 8, fear: 10, expected: 12 }])('da $value caselle assegna solo la Paura corretta', async ({ value, fear, expected }) => {
    setup(value, fear)
    await userEvent.click(screen.getByRole('button', { name: 'Traccia originale di prova: +1' }))
    expect(useStore.getState().campaign.trackers[0].value).toBe(value + 1)
    expect(useStore.getState().fear).toBe(expected)
  })
  it('un conto al massimo non assegna Paura e una correzione negativa non la restituisce', async () => {
    setup(5, 7, 5)
    await userEvent.click(screen.getByRole('button', { name: 'Traccia originale di prova: +1' }))
    expect(useStore.getState().fear).toBe(7)
    await userEvent.click(screen.getByRole('button', { name: 'Traccia originale di prova: −1' }))
    expect(useStore.getState().campaign.trackers[0].value).toBe(4)
    expect(useStore.getState().fear).toBe(7)
  })
  it('la correzione numerica diretta resta distinta dal segnare una nuova casella', async () => {
    setup(1, 2)
    const field = screen.getAllByRole('spinbutton').find((input) => (input as HTMLInputElement).value === '1')!
    await userEvent.clear(field); await userEvent.type(field, '4')
    expect(useStore.getState().campaign.trackers[0].value).toBe(4)
    expect(useStore.getState().fear).toBe(2)
  })
})
