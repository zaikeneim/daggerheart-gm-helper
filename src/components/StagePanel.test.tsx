// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { distanceBetween, newStage } from '../rules/stage.ts'
import { makeInstance, newPc, useStore } from '../store/useStore.ts'
import type { AdversaryTemplate } from '../types.ts'
import { StagePanel } from './StagePanel.tsx'

const creature: AdversaryTemplate = {
  id: 'invented-creature', name: 'Arpia di sale', tier: 1, type: 'Standard',
  description: 'Una creatura immaginaria.', motives: 'Proteggere il nido.',
  difficulty: 12, major: 6, severe: 11, hp: 3, stress: 2, atk: 1,
  attackName: 'Artiglio', range: 'Close', damage: '1d6', damageType: 'phy',
  experiences: [], features: [], source: 'custom',
}

beforeEach(() => {
  useStore.getState().resetAll()
  const pc = { ...newPc(), id: 'pc-a', name: 'Alba' }
  const adversary = { ...makeInstance(creature, 'Arpia'), id: 'adv-a' }
  useStore.setState({
    pcs: [pc],
    combat: { id: 'combat-a', name: 'Scontro di prova', adversaries: [adversary], environment: null, startedAt: 1, stage: newStage([pc.id], [adversary.id], (() => { let n = 0; return () => `zone-${n++}` })()) },
  })
})
afterEach(cleanup)

describe('Teatro della mente', () => {
  it('assegna e ripristina la distanza individuale, e segnala il volo', async () => {
    const user = userEvent.setup()
    render(<StagePanel />)
    const distance = screen.getByRole('combobox', { name: 'Distanza tra Alba e Arpia' })
    await user.selectOptions(distance, 'Far')
    expect(distanceBetween(useStore.getState().combat!.stage!, 'pc-a', 'adv-a')).toBe('Far')
    await user.click(screen.getByRole('button', { name: 'Arpia: a terra, metti in volo' }))
    expect(screen.getByRole('button', { name: 'Arpia: in volo, porta a terra' }).getAttribute('aria-pressed')).toBe('true')
    expect(useStore.getState().combat!.stage!.airborne).toEqual(['adv-a'])
    await user.selectOptions(distance, '')
    expect(distanceBetween(useStore.getState().combat!.stage!, 'pc-a', 'adv-a')).toBe('Close')
  })
})
