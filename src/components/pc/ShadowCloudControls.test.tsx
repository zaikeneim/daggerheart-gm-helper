// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { LastRoll, PC } from '../../types.ts'
import { newPc, PERSIST_KEY, useStore } from '../../store/useStore.ts'
import { blankAdversary } from '../../store/factories.ts'
import { changeShadowCloud } from '../../store/shadowCloudActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useUndo } from '../../store/undo.ts'
import { conditionsOf } from '../../rules/effects.ts'
import { ClassIdentityTools } from './ClassIdentityTools.tsx'

const hero = (): PC => ({ ...newPc(), id: 'rogue', name: 'Ombra originale', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'specialization', level: 5, coreRules: 'manual', hope: 4, stressMarked: 1, classState: { cloaked: false } })
const cast = (): LastRoll => ({ who: 'Ombra originale', hope: 9, fear: 4, total: 16, kind: 'hope', label: 'Incantesimo riuscito', reaction: false, ts: 10,
  declaration: { id: 'cast-one', pcId: 'rogue', feature: 'shadow-cloud', trait: 'finesse', spell: true, attack: false, difficulty: 15, resourcesApplied: true } })
const owner = () => useStore.getState().pcs[0]
function Controls() {
  const pc = useStore((state) => state.pcs[0])
  return <ClassIdentityTools pc={pc} />
}
const createButton = () => screen.getByRole('button', { name: 'Conferma Nube di Tenebra dal tiro…' }) as HTMLButtonElement
const confirm = (dialog: HTMLElement) => within(dialog).getByRole('checkbox', { name: 'Il GM conferma l’area Ravvicinata e le visuali bloccate selezionate.' }) as HTMLInputElement

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ pcs: [hero()], lastRoll: null, fear: 5, combat: { id: 'battle', name: 'Scontro originale', startedAt: 1, environment: null,
    adversaries: ['Nord', 'Sud'].map((label, i) => ({ id: `enemy-${i}`, label: `Guardia ${label}`, template: blankAdversary(), hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })) } })
  useUndo.setState({ steps: [] })
})
afterEach(cleanup)

describe('comandi Nube di Tenebra dalla scheda PG', () => {
  it('richiede la dichiarazione preventiva del privilegio per lo stesso PG', () => {
    render(<Controls />)
    expect(createButton().disabled).toBe(true)
    act(() => useStore.setState({ lastRoll: { ...cast(), declaration: { ...cast().declaration!, feature: undefined } } }))
    expect(createButton().disabled).toBe(true)
    act(() => useStore.setState({ lastRoll: { ...cast(), declaration: { ...cast().declaration!, pcId: 'other' } } }))
    expect(createButton().disabled).toBe(true)
    act(() => useStore.setState({ lastRoll: cast() }))
    expect(createButton().disabled).toBe(false)
  })

  it('conferma bersagli e visuale prima di creare un’area senza Ammantato globale', async () => {
    const user = userEvent.setup(), lastRoll = cast()
    useStore.setState({ lastRoll })
    render(<Controls />)
    await user.click(createButton())
    const dialog = await screen.findByRole('dialog', { name: 'Conferma Nube di Tenebra' })
    const apply = within(dialog).getByRole('button', { name: 'Applica la nube dal tiro riuscito' }) as HTMLButtonElement
    expect(apply.disabled).toBe(true)
    await user.click(confirm(dialog))
    expect(apply.disabled).toBe(false)
    await user.click(within(dialog).getByRole('checkbox', { name: 'Guardia Nord' }))
    expect(confirm(dialog).checked).toBe(false)
    expect(apply.disabled).toBe(true)
    await user.click(confirm(dialog))
    await user.click(apply)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(owner().shadowCloud).toEqual({ rollId: 'cast-one', active: true, combatId: 'battle', blockedEnemyIds: ['enemy-0'] })
    expect(owner()).toMatchObject({ hope: 4, stressMarked: 1, classState: { cloaked: false } })
    expect(conditionsOf(owner())).not.toContain('hidden')
    expect(useStore.getState().lastRoll).toBe(lastRoll)
    expect(useStore.getState().fear).toBe(5)
    expect(screen.getByText(/Ammantato verso:/).textContent).toContain('Guardia Nord')
    expect(screen.getByText(/Ammantato verso:/).textContent).not.toContain('Guardia Sud')
  })

  it('annullare la procedura conserva integralmente lo stato salvato', async () => {
    const user = userEvent.setup()
    useStore.setState({ lastRoll: cast() })
    const before = useStore.getState()
    render(<Controls />)
    await user.click(createButton())
    const dialog = await screen.findByRole('dialog', { name: 'Conferma Nube di Tenebra' })
    await user.click(within(dialog).getByRole('checkbox', { name: 'Guardia Sud' }))
    await user.click(confirm(dialog))
    await user.click(within(dialog).getByRole('button', { name: 'Annulla' }))
    expect(useStore.getState()).toBe(before)
    expect(useUndo.getState().steps).toHaveLength(0)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('il GM aggiorna la nube e la termina anche se il lanciatore è incapace, senza riusare il tiro', async () => {
    const user = userEvent.setup(), lastRoll = cast()
    useStore.setState({ lastRoll })
    expect(changeShadowCloud('rogue', 'create', rollCommandStamp(), { confirmed: true, visibilityConfirmed: true, blockedEnemyIds: ['enemy-0'] })).toBeNull()
    useStore.setState({ pcs: [{ ...owner(), unconscious: true, hpMarked: owner().hpMax, hf: { curse: 'petrified' } }] })
    render(<Controls />)
    await user.click(screen.getByRole('button', { name: 'Aggiorna visuali della nube…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Visibilità della Nube di Tenebra' })
    expect((within(dialog).getByRole('checkbox', { name: 'Guardia Nord' }) as HTMLInputElement).checked).toBe(true)
    await user.click(within(dialog).getByRole('checkbox', { name: 'Guardia Nord' }))
    await user.click(within(dialog).getByRole('checkbox', { name: 'Guardia Sud' }))
    await user.click(confirm(dialog))
    await user.click(within(dialog).getByRole('button', { name: 'Aggiorna visuali senza un nuovo tiro' }))
    expect(owner().shadowCloud).toMatchObject({ blockedEnemyIds: ['enemy-1'], rollId: 'cast-one', active: true })
    expect(owner().unconscious).toBe(true)
    expect(useStore.getState().lastRoll).toBe(lastRoll)
    await user.click(screen.getByRole('button', { name: 'Termina Nube di Tenebra (GM)' }))
    expect(owner().shadowCloud).toMatchObject({ active: false, rollId: 'cast-one' })
    expect(createButton().disabled).toBe(true)
  })

  it.each(['memory', 'persisted'] as const)('una modifica %s durante il dialogo impedisce applicazioni obsolete', async (kind) => {
    const user = userEvent.setup()
    useStore.setState({ lastRoll: cast() })
    render(<Controls />)
    await user.click(createButton())
    const dialog = await screen.findByRole('dialog', { name: 'Conferma Nube di Tenebra' })
    await user.click(within(dialog).getByRole('checkbox', { name: 'Guardia Nord' }))
    await user.click(confirm(dialog))
    if (kind === 'memory') act(() => useStore.setState({ fear: 4 }))
    else localStorage.setItem(`${PERSIST_KEY}:fear`, '4')
    const before = useStore.getState()
    await user.click(within(dialog).getByRole('button', { name: 'Applica la nube dal tiro riuscito' }))
    expect(within(dialog).getByRole('alert').textContent).toContain('modificato')
    expect(useStore.getState()).toBe(before)
    expect(owner().shadowCloud).toBeUndefined()
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('un fallimento dichiarato non crea la nube e mostra l’esito senza nuovi costi', async () => {
    const user = userEvent.setup()
    useStore.setState({ lastRoll: { ...cast(), total: 14 } })
    render(<Controls />)
    await user.click(createButton())
    const dialog = await screen.findByRole('dialog', { name: 'Conferma Nube di Tenebra' })
    await user.click(confirm(dialog))
    const before = useStore.getState()
    await user.click(within(dialog).getByRole('button', { name: 'Applica la nube dal tiro riuscito' }))
    expect(within(dialog).getByRole('alert').textContent).toContain('non è riuscito')
    expect(useStore.getState()).toBe(before)
    expect(owner().shadowCloud).toBeUndefined()
  })

  it('conferma l’esito nativo convertito con Speranza senza cambiarne facce, premi o ricevuta', async () => {
    const user = userEvent.setup(), lastRoll = cast()
    Object.assign(lastRoll, { hope: 4, fear: 9, kind: 'hope', total: 16 })
    Object.assign(lastRoll.declaration!, { kindConverted: true })
    useStore.setState({ lastRoll })
    render(<Controls />)
    await user.click(createButton())
    const dialog = await screen.findByRole('dialog', { name: 'Conferma Nube di Tenebra' })
    await user.click(within(dialog).getByRole('checkbox', { name: 'Guardia Nord' }))
    await user.click(confirm(dialog))
    await user.click(within(dialog).getByRole('button', { name: 'Applica la nube dal tiro riuscito' }))
    expect(owner().shadowCloud).toMatchObject({ active: true, blockedEnemyIds: ['enemy-0'] })
    expect(useStore.getState().lastRoll).toBe(lastRoll)
    expect(owner()).toMatchObject({ hope: 4, stressMarked: 1 })
    expect(useStore.getState().fear).toBe(5)
  })

  it('il GM conferma la nube già lanciata anche quando il PG ora è incosciente', async () => {
    const user = userEvent.setup(), lastRoll = cast()
    useStore.setState({ lastRoll, pcs: [{ ...owner(), unconscious: true, hpMarked: owner().hpMax }] })
    render(<Controls />)
    expect(createButton().disabled).toBe(false)
    await user.click(createButton())
    const dialog = await screen.findByRole('dialog', { name: 'Conferma Nube di Tenebra' })
    await user.click(confirm(dialog))
    await user.click(within(dialog).getByRole('button', { name: 'Applica la nube dal tiro riuscito' }))
    expect(owner().shadowCloud).toMatchObject({ active: true })
    expect(owner().unconscious).toBe(true)
    expect(owner().hpMarked).toBe(owner().hpMax)
    expect(useStore.getState().lastRoll).toBe(lastRoll)
  })
})
