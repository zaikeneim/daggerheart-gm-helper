// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { conditionsOf } from '../../rules/effects.ts'
import { blankAdversary, blankEnvironment } from '../../store/factories.ts'
import { newPc, useStore } from '../../store/useStore.ts'
import { useUndo } from '../../store/undo.ts'
import { EnvironmentAtTable } from './EnvironmentAtTable.tsx'
import { EnvironmentActionDialog } from './EnvironmentActionDialog.tsx'
import { useTableUi } from '../../features/table/actions/tableUi.ts'

beforeEach(() => {
  useTableUi.setState({ layout: 'cards', action: null, receipt: null })
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({
    fear: 5,
    pcs: [{ ...newPc(), id: 'pc', name: 'Alba', conditions: ['vulnerable'] }],
    countdowns: [{ id: 'clock', name: 'Marea', start: 4, current: 3, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }],
    environments: [{ ...blankEnvironment(), id: 'env', name: 'Palude', features: [{ kind: 'Action', name: 'Marea ostile', text: 'Il GM sceglie le conseguenze.', fearCost: 2 }] }],
    adversaries: [{ ...blankAdversary(), id: 'enemy', name: 'Guardiano' }],
    combat: { id: 'combat', name: 'Scontro', startedAt: 1, adversaries: [], environment: null },
  })
  useUndo.setState({ steps: [] })
})
afterEach(cleanup)

const environment = () => useStore.getState().environments[0]
async function openAtTable() {
  render(<EnvironmentAtTable environment={environment()} embedded />)
  await userEvent.click(screen.getByRole('button', { name: /Usa mossa/ }))
  return screen.findByRole('dialog', { name: 'Mossa ambientale: Marea ostile' })
}

describe('EnvironmentActionDialog reached from the active environment card', () => {
  it('opens the procedure without spending anything and cancellation preserves all saved data', async () => {
    const before = JSON.stringify(useStore.getState().exportBackup())
    const dialog = await openAtTable()
    expect((within(dialog).getByRole('button', { name: 'Applica mossa e costo insieme' }) as HTMLButtonElement).disabled).toBe(true)
    expect(JSON.stringify(useStore.getState().exportBackup())).toBe(before)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Annulla' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(JSON.stringify(useStore.getState().exportBackup())).toBe(before)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('submits cost and all selected links together, preserving the condition source and selected expiry', async () => {
    const dialog = await openAtTable()
    await userEvent.selectOptions(within(dialog).getByLabelText('Conto collegato'), 'clock')
    const ticks = within(dialog).getByRole('spinbutton', { name: 'Avanzamento del conto' })
    await userEvent.clear(ticks)
    await userEvent.type(ticks, '2')
    await userEvent.selectOptions(within(dialog).getByLabelText('Destinatario dell’effetto'), 'pc')
    await userEvent.clear(within(dialog).getByLabelText('Nome dell’effetto'))
    await userEvent.type(within(dialog).getByLabelText('Nome dell’effetto'), 'Fango ostile')
    await userEvent.selectOptions(within(dialog).getByLabelText('Condizione ambientale'), 'restrained')
    await userEvent.selectOptions(within(dialog).getByLabelText('Modificatore ambientale'), 'evasion')
    const amount = within(dialog).getByRole('spinbutton', { name: 'Valore del modificatore' })
    // A complete native input value also covers pasted negative modifiers.
    fireEvent.change(amount, { target: { value: '-2' } })
    await userEvent.selectOptions(within(dialog).getByLabelText('Durata dell’effetto'), 'scene')
    await userEvent.selectOptions(within(dialog).getByLabelText('Avversario collegato da aggiungere'), 'enemy')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Confermo l’innesco/ }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Applica mossa e costo insieme' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const state = useStore.getState()
    expect(state.fear).toBe(3)
    expect(state.countdowns[0].current).toBe(1)
    expect(state.combat?.adversaries).toHaveLength(1)
    expect(state.combat?.adversaries[0].template.id).toBe('enemy')
    expect(state.pcs[0].effects?.[0]).toMatchObject({ name: 'Fango ostile', source: 'Palude', expires: 'scene', conditions: ['restrained'], modifiers: { evasion: -2 } })
    expect(conditionsOf(state.pcs[0])).toEqual(['vulnerable', 'restrained'])
    expect(useUndo.getState().steps).toHaveLength(1)
    act(() => useStore.getState().endScene())
    expect(conditionsOf(useStore.getState().pcs[0])).toEqual(['vulnerable'])
    expect(useStore.getState().pcs[0].effects).toEqual([])
  })

  it('rejects a table change while the dialog is open without charging its cost', async () => {
    const dialog = await openAtTable()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Confermo l’innesco/ }))
    act(() => useStore.getState().updatePc('pc', { hope: 1 }))
    const before = JSON.stringify(useStore.getState().exportBackup())
    await userEvent.click(within(dialog).getByRole('button', { name: 'Applica mossa e costo insieme' }))
    expect(screen.getByRole('alert').textContent).toMatch(/modificat/i)
    expect(JSON.stringify(useStore.getState().exportBackup())).toBe(before)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('requires a real effect before allowing an explicitly selected recipient to be charged', async () => {
    const dialog = await openAtTable()
    await userEvent.selectOptions(within(dialog).getByLabelText('Destinatario dell’effetto'), 'pc')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Confermo l’innesco/ }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Applica mossa e costo insieme' }))
    expect(screen.getByRole('alert').textContent).toContain('condizione o un modificatore')
    expect(useStore.getState().fear).toBe(5)
    expect(useStore.getState().pcs[0].effects ?? []).toEqual([])
  })

  it('rejects a changed embedded source before applying the previous confirmation', async () => {
    const original = environment()
    const view = render(<EnvironmentActionDialog environment={original} featureIndex={0} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('checkbox', { name: /Confermo l’innesco/ }))
    view.rerender(<EnvironmentActionDialog environment={{ ...original, features: [{ ...original.features[0], fearCost: 4 }] }} featureIndex={0} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Applica mossa e costo insieme' }))
    expect(screen.getByRole('alert').textContent).toContain('caratteristica è cambiata')
    expect(useStore.getState().fear).toBe(5)
    expect(useUndo.getState().steps).toHaveLength(0)
  })
})
