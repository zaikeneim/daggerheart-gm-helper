// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CampaignFrame, DomainCard, PC } from '../../types.ts'
import { emptyCampaign } from '../../rules/campaign.ts'
import { readPersistedRaw } from '../../store/layeredStorage.ts'
import { newPc, PERSIST_KEY, useStore } from '../../store/useStore.ts'
import { useUndo } from '../../store/undo.ts'
import { JourneyEchoPanel } from './JourneyEchoPanel.tsx'

const hero = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Viandante ${id}`, classId: 'warrior', subclass: 'Chiamata del Coraggio', level: 1, proficiency: 1, coreRules: 'manual', hpMax: 6, stressMax: 6, hpMarked: 4, stressMarked: 3, hope: 2, ...patch })
const frame: CampaignFrame = { id: 'journey-to-horizon', name: 'Cammino inventato', tagline: '', designers: '', complexity: 1, source: 'custom', toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }
const card: DomainCard = { id: 'external', name: 'Carta esterna inventata', type: 'Ability', domain: 'Blade', level: 1, recallCost: 0, text: 'Contenuto originale.', source: 'custom' }
const seedHistory = () => useStore.setState({ campaign: { ...emptyCampaign(), frame, journeyEchoes: { echoes: [{ id: 'initial', name: 'Prima Eco inventata', sanctuary: '' }] } } })
const applyButton = () => screen.getByRole('button', { name: 'Applica Eco e avanzamenti insieme' }) as HTMLButtonElement
const consentName = /Il GM conferma una nuova Eco raccolta/
async function openNew(user: ReturnType<typeof userEvent.setup>) {
  render(<JourneyEchoPanel />)
  await user.click(screen.getByRole('button', { name: 'Raccogli una nuova Eco…' }))
  await screen.findByRole('dialog', { name: 'Nuova Eco e avanzamento del gruppo' })
  await user.type(screen.getByRole('textbox', { name: 'Nome della nuova Eco' }), 'Eco originale del test')
  await user.type(screen.getByRole('textbox', { name: 'Santuario della nuova Eco' }), 'Santuario originale')
}
async function planNative(user: ReturnType<typeof userEvent.setup>, id: string) {
  await user.click(screen.getByRole('button', { name: `Prepara avanzamento · Viandante ${id}` }))
  await screen.findByRole('button', { name: 'Conserva scelte per il livello 2' })
  await user.type(screen.getByRole('textbox', { name: 'Nuova Esperienza' }), `Esperienza originale ${id}`)
  await user.click(screen.getByRole('checkbox', { name: /casella Punti Ferita/ }))
  await user.click(screen.getByRole('checkbox', { name: /casella Stress/ }))
  await user.click(screen.getByRole('button', { name: 'Conserva scelte per il livello 2' }))
  await screen.findByRole('dialog', { name: 'Nuova Eco e avanzamento del gruppo' })
}

beforeEach(() => {
  useStore.persist.clearStorage(); useStore.getState().resetAll()
  useStore.setState({ pcs: [hero(), hero('q')], campaign: { ...emptyCampaign(), frame }, domainCards: [], log: [], fear: 2 })
  useUndo.setState({ steps: [] })
})
afterEach(cleanup)

describe('Echi: pianificazione nativa e pubblicazione del gruppo', () => {
  it('registra i nomi dello storico al livello corrente solo dopo conferma senza modificare le schede', async () => {
    useStore.setState({ pcs: [hero('p', { level: 3 }), hero('q', { level: 3 })] })
    const user = userEvent.setup(), before = useStore.getState()
    render(<JourneyEchoPanel />)
    await user.click(screen.getByRole('button', { name: 'Registra Echi già posseduti…' }))
    await screen.findByRole('dialog', { name: 'Echi già posseduti dal gruppo' })
    const names = screen.getAllByRole('textbox', { name: /Nome Eco già posseduta/ })
    expect(names).toHaveLength(3)
    for (let i = 0; i < names.length; i++) { await user.clear(names[i]); await user.type(names[i], `Eco storica originale ${i}`) }
    const save = screen.getByRole('button', { name: 'Registra lo storico senza modificare i PG' }) as HTMLButtonElement
    expect(save.disabled).toBe(true); expect(useStore.getState()).toBe(before)
    await user.click(screen.getByRole('checkbox', { name: /Il GM conferma gli Echi già posseduti/ }))
    const subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    await user.click(save); stop()
    expect(useStore.getState().pcs).toBe(before.pcs)
    expect(useStore.getState().campaign.journeyEchoes?.echoes.map((e) => e.name)).toEqual(['Eco storica originale 0', 'Eco storica originale 1', 'Eco storica originale 2'])
    expect(subscriber).toHaveBeenCalledTimes(1)
    expect(screen.getByText('3/10 Echi registrate, inclusa quella iniziale.')).toBeTruthy()
  })

  it('livelli storici discordanti bloccano l’inizializzazione senza sovrascrivere il tavolo', async () => {
    useStore.setState({ pcs: [hero(), hero('q', { level: 2 })] })
    const user = userEvent.setup(), before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
    render(<JourneyEchoPanel />)
    await user.click(screen.getByRole('button', { name: 'Registra Echi già posseduti…' }))
    await screen.findByRole('dialog', { name: 'Echi già posseduti dal gruppo' })
    await user.click(screen.getByRole('checkbox', { name: /Il GM conferma gli Echi già posseduti/ }))
    await user.click(screen.getByRole('button', { name: 'Registra lo storico senza modificare i PG' }))
    expect(screen.getByRole('alert').textContent).toContain('livello pari')
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
  })

  it('conserva due piani hp+stress senza applicarli fino alla conferma finale, poi pubblica una sola transazione', async () => {
    seedHistory()
    const user = userEvent.setup(), before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
    await openNew(user)
    expect(applyButton().disabled).toBe(true)
    await planNative(user, 'p')
    expect(applyButton().disabled).toBe(true)
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    await planNative(user, 'q')
    expect(applyButton().disabled).toBe(true); expect(useStore.getState()).toBe(before)
    await user.click(screen.getByRole('checkbox', { name: consentName }))
    const subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    await user.click(applyButton()); stop()
    expect(subscriber).toHaveBeenCalledTimes(1)
    expect(useStore.getState().campaign.journeyEchoes?.echoes).toHaveLength(2)
    for (const pc of useStore.getState().pcs) {
      expect(pc).toMatchObject({ level: 2, proficiency: 2, hpMax: 7, stressMax: 7, hpMarked: 4, stressMarked: 3 })
      expect(pc.experiences.at(-1)).toEqual({ name: `Esperienza originale ${pc.id}`, bonus: 2 })
      expect(pc.pendingDomainChoices).toHaveLength(1)
    }
    expect(useUndo.getState().steps).toHaveLength(1)
  })

  it('annullare dopo un piano pronto scarta l’intera bozza senza toccare schede e storico', async () => {
    seedHistory()
    const user = userEvent.setup(), before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
    await openNew(user); await planNative(user, 'p')
    await user.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('l’ultimo piano incompleto non applica neppure quello già pronto', async () => {
    seedHistory()
    const user = userEvent.setup(), before = useStore.getState()
    await openNew(user); await planNative(user, 'p')
    await user.click(screen.getByRole('button', { name: 'Prepara avanzamento · Viandante q' }))
    await screen.findByRole('button', { name: 'Conserva scelte per il livello 2' })
    await user.click(screen.getByRole('checkbox', { name: /casella Punti Ferita/ }))
    expect((screen.getByRole('button', { name: 'Conserva scelte per il livello 2' }) as HTMLButtonElement).disabled).toBe(true)
    expect(useStore.getState()).toBe(before)
    await user.click(screen.getByRole('button', { name: 'Annulla' }))
    await screen.findByRole('dialog', { name: 'Nuova Eco e avanzamento del gruppo' })
    await user.click(screen.getByRole('checkbox', { name: consentName }))
    expect(applyButton().disabled).toBe(true); expect(useStore.getState()).toBe(before)
  })

  it.each(['memory', 'persisted'] as const)('il compendio cambiato in %s blocca la conferma finale senza sovrascrivere', async (where) => {
    seedHistory()
    const user = userEvent.setup()
    await openNew(user); await planNative(user, 'p'); await planNative(user, 'q')
    await user.click(screen.getByRole('checkbox', { name: consentName }))
    if (where === 'memory') act(() => useStore.setState({ domainCards: [card] }))
    else localStorage.setItem(`${PERSIST_KEY}:domainCards`, JSON.stringify([card]))
    const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
    await user.click(applyButton())
    expect(screen.getByRole('alert').textContent).toContain('compendio modificato')
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(useStore.getState().pcs.every((pc) => pc.level === 1)).toBe(true)
    expect(useStore.getState().campaign.journeyEchoes?.echoes).toHaveLength(1)
  })
})
