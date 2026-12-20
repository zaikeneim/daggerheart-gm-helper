// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newPc, useStore } from '../../store/useStore.ts'
import type { PcDomainCard } from '../../types.ts'
import { DomainCardsPanel } from './DomainCardsPanel.tsx'

const cards = (): PcDomainCard[] => Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, card: { id: `c${i}`, name: `Carta inventata ${i}`, domain: 'Codex', level: 1, type: 'Spell', source: 'custom', recallCost: 2, text: 'Un effetto immaginario creato per il test.' }, inLoadout: i < 5, exhausted: i === 0, tokens: i === 0 ? 3 : 0 }))
function Live() { const pc = useStore((s) => s.pcs[0]); return <DomainCardsPanel pc={pc} /> }
beforeEach(() => { useStore.getState().resetAll(); useStore.setState({ pcs: [{ ...newPc(), id: 'm', name: 'Mago inventato', classId: 'wizard', domainCards: cards() }] }) })
afterEach(cleanup)

it('consente il richiamo a dotazione piena scegliendo contestualmente la carta uscente', async () => {
  const user = userEvent.setup()
  render(<Live />)
  const recall = screen.getByRole('button', { name: 'Richiama (−2 Stress)' })
  expect((recall as HTMLButtonElement).disabled).toBe(false)
  await user.click(recall)
  const dialog = screen.getByRole('dialog')
  await user.selectOptions(within(dialog).getByLabelText('Carta da mettere in riserva'), 'p0')
  await user.click(within(dialog).getByRole('button', { name: 'Conferma richiamo' }))
  const pc = useStore.getState().pcs[0]
  expect(pc.stressMarked).toBe(2)
  expect(pc.domainCards.filter((c) => c.inLoadout)).toHaveLength(5)
  expect(pc.domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 3 })
  expect(pc.domainCards[5].inLoadout).toBe(true)
})
