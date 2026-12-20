// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { SafetyPanel } from './SafetyPanel.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

describe('sicurezza al tavolo', () => {
  it('mostra gli accordi della sessione zero e mette in pausa senza registrare motivi', async () => {
    const { campaign, setCampaign } = useStore.getState()
    setCampaign({ sessionZero: { ...campaign.sessionZero, lines: ['ragni giganti'], veils: ['tortura'], tools: ['x-card'] } })
    render(<SafetyPanel onClose={() => undefined} />)
    expect(screen.getByText('ragni giganti')).toBeTruthy()
    expect(screen.getByText('tortura')).toBeTruthy()
    expect(screen.getByText('X-card')).toBeTruthy()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Pausa: oscura lo schermo/ }))
    expect(useStore.getState().playerScreen.blackout).toBe(true)
    const last = useStore.getState().log.at(-1)
    expect(last?.text).toBe('Pausa al tavolo')
    // nessun accordo finisce nel diario
    expect(useStore.getState().log.some((l) => /ragni|tortura/.test(l.text))).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Riprendi il gioco' }))
    expect(useStore.getState().playerScreen.blackout).toBe(false)
  })

  it('senza accordi rimanda alla sessione zero', () => {
    const { campaign, setCampaign } = useStore.getState()
    setCampaign({ sessionZero: { ...campaign.sessionZero, lines: [], veils: [], tools: [] } })
    render(<SafetyPanel onClose={() => undefined} />)
    expect(screen.getByText(/Nessun accordo registrato/)).toBeTruthy()
  })
})
