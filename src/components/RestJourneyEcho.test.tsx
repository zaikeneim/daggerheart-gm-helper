// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CampaignFrame, PC } from '../types.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import * as dice from '../rules/dice.ts'
import { readPersistedRaw } from '../store/layeredStorage.ts'
import { newPc, PERSIST_KEY, useStore } from '../store/useStore.ts'
import { RestModal } from './RestModal.tsx'

const frame: CampaignFrame = { id: 'journey-to-horizon', name: 'Cammino originale', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }
const hero = (): PC => ({ ...newPc(), id: 'p', name: 'Viandante originale', classId: 'warrior', coreRules: 'manual', hpMarked: 4, stressMarked: 3, armorMarked: 1, hope: 2 })
const closest = () => screen.getByRole('checkbox', { name: /Il GM conferma che questa direzione conduce/ }) as HTMLInputElement
async function setupEcho(user: ReturnType<typeof userEvent.setup>) {
  render(<RestModal onClose={() => undefined} />)
  await user.selectOptions(screen.getByLabelText('Prima mossa di Viandante originale'), 'locateEcho')
  await user.selectOptions(screen.getByLabelText('Seconda mossa di Viandante originale'), 'none')
}

beforeEach(() => {
  useStore.persist.clearStorage(); useStore.getState().resetAll()
  useStore.setState({ pcs: [hero()], campaign: { ...emptyCampaign(), frame }, log: [], fear: 2 })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Individuare gli Echi nel dialogo del riposo', () => {
  it('non sceglie Nord tramite il solo consenso e richiede prima una direzione esplicita', async () => {
    const user = userEvent.setup(), before = useStore.getState()
    await setupEcho(user)
    const direction = screen.getByLabelText('Direzione Eco mossa 1 di Viandante originale') as HTMLSelectElement
    expect(direction.value).toBe(''); expect(closest().disabled).toBe(true)
    await user.click(closest())
    expect(direction.value).toBe(''); expect(closest().checked).toBe(false)
    const rng = vi.spyOn(Math, 'random')
    await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
    expect(screen.getByRole('alert').textContent).toContain('direzione')
    expect(useStore.getState()).toBe(before); expect(rng).not.toHaveBeenCalled()
  })

  it('direzione senza conferma annulla il riposo prima di qualsiasi beneficio o dado', async () => {
    const user = userEvent.setup(), before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
    await setupEcho(user)
    await user.selectOptions(screen.getByLabelText('Direzione Eco mossa 1 di Viandante originale'), 'SO')
    const rng = vi.spyOn(Math, 'random')
    await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
    expect(screen.getByRole('alert').textContent).toContain('confermata dal GM')
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(rng).not.toHaveBeenCalled()
  })

  it('cambiare direzione revoca il consenso precedente e richiede una nuova conferma', async () => {
    const user = userEvent.setup(), before = useStore.getState()
    await setupEcho(user)
    const direction = screen.getByLabelText('Direzione Eco mossa 1 di Viandante originale')
    await user.selectOptions(direction, 'NE'); await user.click(closest())
    expect(closest().checked).toBe(true)
    await user.selectOptions(direction, 'NO')
    expect(closest().checked).toBe(false)
    const rng = vi.spyOn(Math, 'random')
    await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
    expect(useStore.getState()).toBe(before); expect(rng).not.toHaveBeenCalled()
  })

  it('registra la direzione senza bonus o dadi della mossa, conservando solo il normale d4 Paura del riposo', async () => {
    const user = userEvent.setup(), before = useStore.getState()
    await setupEcho(user)
    await user.selectOptions(screen.getByLabelText('Direzione Eco mossa 1 di Viandante originale'), 'SO')
    await user.click(closest())
    const die = vi.spyOn(dice, 'rollDie')
    await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
    const after = useStore.getState()
    expect(die).toHaveBeenCalledTimes(1)
    expect(die).toHaveBeenCalledWith(4)
    expect(after.fear).toBe(before.fear + die.mock.results[0].value)
    expect(after.pcs[0]).toMatchObject({ hpMarked: 4, stressMarked: 3, armorMarked: 1, hope: 2 })
    expect(after.pcs[0].gold).toBe(before.pcs[0].gold)
    expect(after.pcs[0].domainCards).toEqual(before.pcs[0].domainCards)
    expect(after.log.some((entry) => entry.text.includes('santuario più vicino con un’Eco verso SO'))).toBe(true)
    expect(screen.getAllByText(/Cercatori vicini possono apprendere/).length).toBeGreaterThan(0)
  })

  it.each(['memory', 'persisted'] as const)('un conflitto del modello in %s blocca il riposo prima del RNG e non sovrascrive', async (where) => {
    const user = userEvent.setup()
    await setupEcho(user)
    await user.selectOptions(screen.getByLabelText('Direzione Eco mossa 1 di Viandante originale'), 'E')
    await user.click(closest())
    const changed = { ...useStore.getState().campaign, frame: null }
    if (where === 'memory') act(() => useStore.setState({ campaign: changed }))
    else localStorage.setItem(`${PERSIST_KEY}:campaign`, JSON.stringify(changed))
    const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY), rng = vi.spyOn(Math, 'random')
    await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
    expect(screen.getByRole('alert').textContent).toContain('Tavolo modificato')
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(rng).not.toHaveBeenCalled()
  })
})
