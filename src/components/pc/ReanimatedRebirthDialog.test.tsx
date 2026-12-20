// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CampaignFrame, PC, PcDomainCard } from '../../types.ts'
import { emptyCampaign } from '../../rules/campaign.ts'
import { readPersistedRaw } from '../../store/layeredStorage.ts'
import { newPc, PERSIST_KEY, useStore } from '../../store/useStore.ts'
import { useUndo } from '../../store/undo.ts'
import ReanimatedRebirthDialog from './ReanimatedRebirthDialog.tsx'

const card = (id: string, inLoadout = true): PcDomainCard => ({ id, card: { id: `definition-${id}`, name: `Tecnica inventata ${id}`, domain: 'Lama', level: 1, type: 'Ability', recallCost: 2, text: 'Contenuto originale inventato.', source: 'custom' }, inLoadout, exhausted: true, tokens: 3, usage: { max: 3, used: 2, refresh: 'session', hopeCost: 1, stressCost: 0, armorCost: 0 } })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'r', name: 'Viandante inventato', dead: true, unconscious: true, hpMarked: 6, stressMarked: 4, domainCards: [card('a'), card('b'), card('reserve', false), { ...card('retired', false), permanentVault: true }], ...patch })
const frame: CampaignFrame = { id: 'dark-heart-of-andaluria', name: 'Campagna inventata', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }
const confirmButton = () => screen.getByRole('button', { name: 'Conferma risveglio e dotazione 1' }) as HTMLButtonElement
const open = (pc = useStore.getState().pcs[0]) => { const onClose = vi.fn(); render(<ReanimatedRebirthDialog pc={pc} onClose={onClose} />); return onClose }
const consentNames = [/Il giocatore acconsente/, /Il GM e il giocatore hanno concordato/, /Confermo un corpo disponibile/]
async function consentAll(user: ReturnType<typeof userEvent.setup>) { for (const name of consentNames) await user.click(screen.getByRole('checkbox', { name })) }

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ pcs: [hero()], campaign: { ...emptyCampaign(), frame }, log: [], fear: 2 })
  useUndo.setState({ steps: [] })
})
afterEach(cleanup)

describe('dialogo del risveglio del Rianimato', () => {
  it('annulla anche dopo modifiche alle scelte senza pubblicare o salvare nulla', async () => {
    const user = userEvent.setup(), before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY), subscriber = vi.fn(), onClose = open()
    const stop = useStore.subscribe(subscriber)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Carta da conservare in dotazione' }), 'b')
    await user.click(screen.getByRole('checkbox', { name: consentNames[0] }))
    await user.click(screen.getByRole('button', { name: 'Annulla' }))
    stop()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(subscriber).not.toHaveBeenCalled(); expect(useUndo.getState().steps).toHaveLength(0)
  })

  it.each([0, 1, 2])('non abilita la conferma quando manca il consenso esplicito numero %s', async (missing) => {
    const user = userEvent.setup(), before = useStore.getState(), onClose = open()
    expect(confirmButton().disabled).toBe(true)
    for (let i = 0; i < consentNames.length; i++) if (i !== missing) await user.click(screen.getByRole('checkbox', { name: consentNames[i] }))
    expect(confirmButton().disabled).toBe(true)
    await user.click(confirmButton())
    expect(onClose).not.toHaveBeenCalled(); expect(useStore.getState()).toBe(before)
  })

  it('seleziona soltanto una carta già attiva, conferma tutto e conserva usi e gettoni', async () => {
    const user = userEvent.setup(), before = useStore.getState(), oldPc = before.pcs[0], onClose = open()
    expect(screen.getAllByRole('option').map((option) => (option as HTMLOptionElement).value)).toEqual(['a', 'b'])
    expect(screen.queryByRole('option', { name: 'Tecnica inventata reserve' })).toBeNull()
    expect(screen.queryByRole('option', { name: 'Tecnica inventata retired' })).toBeNull()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Carta da conservare in dotazione' }), 'b')
    await consentAll(user)
    expect(confirmButton().disabled).toBe(false)
    const subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    await user.click(confirmButton())
    stop()
    const pc = useStore.getState().pcs[0]
    expect(pc).toMatchObject({ dead: false, unconscious: false, hpMarked: 6, stressMarked: 4, hf: { transformation: 'reanimated' }, reanimatedLoadoutMax: 1 })
    expect(pc.domainCards.filter((entry) => entry.inLoadout).map((entry) => entry.id)).toEqual(['b'])
    pc.domainCards.forEach((entry, i) => {
      expect(entry.tokens).toBe(oldPc.domainCards[i].tokens)
      expect(entry.exhausted).toBe(oldPc.domainCards[i].exhausted)
      expect(entry.usage).toBe(oldPc.domainCards[i].usage)
      expect(entry.permanentVault).toBe(oldPc.domainCards[i].permanentVault)
    })
    expect(subscriber).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(useStore.getState().log).toHaveLength(1)
    expect(useUndo.getState().steps).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(`${PERSIST_KEY}:pcs`)!)).toEqual(useStore.getState().pcs)
  })

  it('una dotazione vuota rimane vuota e il posto non viene riempito dalla riserva', async () => {
    const user = userEvent.setup()
    useStore.setState({ pcs: [hero({ domainCards: [card('reserve', false)] })] })
    const onClose = open()
    expect(screen.queryByRole('combobox')).toBeNull()
    await consentAll(user); await user.click(confirmButton())
    expect(useStore.getState().pcs[0]).toMatchObject({ reanimatedLoadoutMax: 1, domainCards: [{ id: 'reserve', inLoadout: false }] })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('un cambiamento dopo l’apertura blocca il dialogo senza sovrascrivere la scheda corrente', async () => {
    const user = userEvent.setup(), onClose = open()
    await consentAll(user)
    useStore.setState({ pcs: useStore.getState().pcs.map((pc) => ({ ...pc, hpMarked: 5 })) })
    const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY), subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    await user.click(confirmButton())
    stop()
    expect(screen.getByRole('alert').textContent).toContain('Tavolo modificato')
    expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(subscriber).not.toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled()
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it.each(['prima', 'dopo'] as const)('rifiuta la modifica salvata altrove %s l’apertura e la lascia intatta', async (when) => {
    const user = userEvent.setup(), external = JSON.stringify([{ ...useStore.getState().pcs[0], hpMarked: 5 }])
    if (when === 'prima') localStorage.setItem(`${PERSIST_KEY}:pcs`, external)
    const onClose = open()
    await consentAll(user)
    if (when === 'dopo') localStorage.setItem(`${PERSIST_KEY}:pcs`, external)
    const before = useStore.getState()
    await user.click(confirmButton())
    expect(screen.getByRole('alert').textContent).toContain('Tavolo modificato')
    expect(useStore.getState()).toBe(before)
    expect(localStorage.getItem(`${PERSIST_KEY}:pcs`)).toBe(external)
    expect(onClose).not.toHaveBeenCalled(); expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('mostra l’errore del modello corrente e non chiude né applica la rinascita', async () => {
    const user = userEvent.setup()
    useStore.setState({ campaign: emptyCampaign() })
    const before = useStore.getState(), onClose = open()
    await consentAll(user); await user.click(confirmButton())
    expect(screen.getByRole('alert').textContent).toContain('richiede il modello')
    expect(useStore.getState()).toBe(before); expect(onClose).not.toHaveBeenCalled()
  })
})
