// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Combat, PC } from '../types.ts'
import { newPc, useStore } from '../store/useStore.ts'
import { blankAdversary } from '../store/factories.ts'
import { AdversaryCombatCard } from './AdversaryCombatCard.tsx'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'rogue', name: 'Ombra inventata', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'specialization', classState: { cloaked: false }, conditions: [], shadowCloud: { rollId: 'cast', active: true, combatId: 'battle', blockedEnemyIds: ['a'] }, ...patch })
const battle = (): Combat => ({ id: 'battle', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: ['a', 'b'].map((id) => ({ id, label: `Guardia inventata ${id}`, template: { ...blankAdversary(), id: `template-${id}`, name: `Guardia ${id}`, attackName: 'Colpo di prova', damage: 'd6+2' }, hpMarked: 0, stressMarked: 0, conditions: [], acted: false, defeated: false, tokens: 0, notes: '' })) })
const renderAttacker = async (id: string) => {
  const state = useStore.getState(), user = userEvent.setup()
  render(<AdversaryCombatCard inst={state.combat!.adversaries.find((enemy) => enemy.id === id)!} pcs={state.pcs} />)
  await user.click(screen.getByRole('button', { name: /Attacca/ }))
  return { user, dialog: screen.getByRole('dialog', { name: `Guardia inventata ${id} attacca` }) }
}

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ pcs: [hero()], combat: battle(), log: [], fear: 2 })
})
afterEach(cleanup)

describe('suggerimento della nube nell’attacco avversario', () => {
  it('suggerisce Nascosto soltanto all’attaccante con visuale bloccata, senza assegnare condizioni globali', async () => {
    const before = useStore.getState(), subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    const { dialog } = await renderAttacker('a')
    stop()
    expect(within(dialog).getByText('Ombra inventata è Nascosto (svantaggio)')).toBeTruthy()
    expect(useStore.getState()).toBe(before)
    expect(useStore.getState().pcs[0].conditions).toEqual([])
    expect(useStore.getState().pcs[0].classState?.cloaked).toBe(false)
    expect(subscriber).not.toHaveBeenCalled()
  })

  it('non suggerisce Nascosto contro l’avversario che vede il PG', async () => {
    const { dialog } = await renderAttacker('b')
    expect(within(dialog).queryByText(/Nascosto \(svantaggio\)/)).toBeNull()
  })

  it.each([
    { rollId: 'cast', active: false, combatId: 'battle', blockedEnemyIds: ['a'] },
    { rollId: 'cast', active: true, combatId: 'other-battle', blockedEnemyIds: ['a'] },
    { rollId: 'cast', active: true, combatId: 'battle', blockedEnemyIds: [] },
  ])('una nube terminata, di un altro scontro o fuori visuale non dà svantaggio: %o', async (shadowCloud) => {
    useStore.setState({ pcs: [hero({ shadowCloud })] })
    const { dialog } = await renderAttacker('a')
    expect(within(dialog).queryByText(/Nascosto \(svantaggio\)/)).toBeNull()
  })

  it('cambiare il bersaglio distingue il proprietario della nube da un altro PG', async () => {
    useStore.setState({ pcs: [hero(), hero({ id: 'ally', name: 'Alleato inventato', shadowCloud: undefined })] })
    const { user, dialog } = await renderAttacker('a')
    expect(within(dialog).getByText('Ombra inventata è Nascosto (svantaggio)')).toBeTruthy()
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Bersaglio' }), 'ally')
    expect(within(dialog).queryByText(/Nascosto \(svantaggio\)/)).toBeNull()
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Bersaglio' }), 'rogue')
    expect(within(dialog).getByText('Ombra inventata è Nascosto (svantaggio)')).toBeTruthy()
  })

  it('mantiene Nascosto da una fonte ordinaria anche fuori dall’ambito della nube', async () => {
    useStore.setState({ pcs: [hero({ conditions: ['hidden'] })] })
    const { dialog } = await renderAttacker('b')
    expect(within(dialog).getByText('Ombra inventata è Nascosto (svantaggio)')).toBeTruthy()
  })
})
