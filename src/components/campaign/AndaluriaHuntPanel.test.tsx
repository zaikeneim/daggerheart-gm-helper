// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { emptyCampaign } from '../../rules/campaign.ts'
import { defaultCalendarDefinition } from '../../rules/campaignCalendar.ts'
import type { AndaluriaHunt } from '../../rules/andaluriaHunt.ts'
import { useStore } from '../../store/useStore.ts'
import { AndaluriaHuntPanel } from './AndaluriaHuntPanel.tsx'

const hunt = (): AndaluriaHunt => ({ version: 1, id: 'hunt-a', title: 'Un mistero originale', phase: 'arrival', monster: { identity: 'Spirito', motive: 'Vendetta', lair: 'Mulino', weakness: 'Funerale' }, clues: Array.from({ length: 4 }, (_, i) => ({ id: `clue-${i}`, question: 'identity', prepared: `Preparazione privata ${i + 1}` })) })
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ activeCampaignId: 'campaign-a', campaign: emptyCampaign() })
})
afterEach(cleanup)

it('mantiene la preparazione come bozza finché il GM conferma la creazione', async () => {
  render(<AndaluriaHuntPanel />)
  expect(useStore.getState().campaign.andaluriaHunt).toBeUndefined()
  await userEvent.click(screen.getByRole('button', { name: 'Prepara una Caccia' }))
  const dialog = screen.getByRole('dialog', { name: 'Prepara una Caccia' })
  change('Titolo della Caccia', 'Il mulino delle ombre')
  change('Che cos’è?', 'Uno spirito inquieto')
  change('Cosa vuole?', 'Essere ricordato')
  change('Dove si trova?', 'Nel mulino')
  change('Come si può sconfiggere?', 'Dando pace alle sue ossa')
  for (let i = 1; i <= 4; i++) change(`Preparazione indizio ${i}`, `Indizio originale ${i}`)
  expect(useStore.getState().campaign.andaluriaHunt).toBeUndefined()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Crea Caccia' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(useStore.getState().campaign.andaluriaHunt).toMatchObject({ title: 'Il mulino delle ombre', monster: { identity: 'Uno spirito inquieto', motive: 'Essere ricordato', lair: 'Nel mulino', weakness: 'Dando pace alle sue ossa' } })
  expect(useStore.getState().campaign.andaluriaHunt!.clues).toHaveLength(4)
})

it('mostra errori della preparazione senza creare dati parziali e permette quattro–sei indizi', async () => {
  render(<AndaluriaHuntPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Prepara una Caccia' }))
  const dialog = screen.getByRole('dialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Crea Caccia' }))
  expect(screen.getByRole('alert').textContent).toContain('titolo')
  expect(useStore.getState().campaign.andaluriaHunt).toBeUndefined()
  expect((screen.getByRole('button', { name: 'Rimuovi indizio 1' }) as HTMLButtonElement).disabled).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: 'Aggiungi indizio' }))
  await userEvent.click(screen.getByRole('button', { name: 'Aggiungi indizio' }))
  expect(screen.getByLabelText('Preparazione indizio 6')).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Aggiungi indizio' }) as HTMLButtonElement).disabled).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))
  expect(useStore.getState().campaign.andaluriaHunt).toBeUndefined()
})

it('registra il fatto concreto alla data logica corrente senza cambiare lo schermo giocatori', async () => {
  useStore.setState({ campaign: { ...emptyCampaign(), andaluriaHunt: hunt(), calendar: { definition: defaultCalendarDefinition(), now: -120, entries: [] } } })
  const beforeScreen = structuredClone(useStore.getState().playerScreen)
  render(<AndaluriaHuntPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Rivela indizio 1' }))
  change('Fatto concreto scoperto', 'Una voce risuona dalle ossa nel mulino.')
  expect(useStore.getState().campaign.andaluriaHunt!.clues[0].revealed).toBeUndefined()
  await userEvent.click(screen.getByRole('button', { name: 'Conferma rivelazione' }))
  expect(useStore.getState().campaign.andaluriaHunt!.clues[0].revealed).toEqual({ text: 'Una voce risuona dalle ossa nel mulino.', at: -120 })
  expect(screen.queryByRole('button', { name: 'Rivela indizio 1' })).toBeNull()
  expect(screen.getByText('Una voce risuona dalle ossa nel mulino.')).toBeTruthy()
  expect(useStore.getState().playerScreen).toEqual(beforeScreen)
})

it('usa il riferimento iniziale senza calendario e non accetta un fatto vuoto', async () => {
  useStore.setState({ campaign: { ...emptyCampaign(), andaluriaHunt: hunt() } })
  render(<AndaluriaHuntPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Rivela indizio 2' }))
  await userEvent.click(screen.getByRole('button', { name: 'Conferma rivelazione' }))
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(useStore.getState().campaign.andaluriaHunt!.clues[1].revealed).toBeUndefined()
  change('Fatto concreto scoperto', 'La campana è stata rimossa.')
  await userEvent.click(screen.getByRole('button', { name: 'Conferma rivelazione' }))
  expect(useStore.getState().campaign.andaluriaHunt!.clues[1].revealed?.at).toBe(0)
})

it('modifica fase e indizi nascosti lasciando in sola lettura i fatti già stabiliti', async () => {
  const current = hunt()
  current.clues[0].revealed = { text: 'Fatto ormai stabilito', at: 0 }
  useStore.setState({ campaign: { ...emptyCampaign(), andaluriaHunt: current } })
  render(<AndaluriaHuntPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Modifica Caccia' }))
  const dialog = screen.getByRole('dialog', { name: 'Modifica Caccia' })
  expect(within(dialog).queryByLabelText('Preparazione indizio 1')).toBeNull()
  expect(within(dialog).queryByRole('button', { name: 'Rimuovi indizio 1' })).toBeNull()
  expect(within(dialog).getByText(/Fatto ormai stabilito/)).toBeTruthy()
  change('Fase della Caccia', 'confrontation')
  change('Preparazione indizio 2', 'Nuovo spunto adattato al gruppo')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Salva Caccia' }))
  expect(useStore.getState().campaign.andaluriaHunt!.phase).toBe('confrontation')
  expect(useStore.getState().campaign.andaluriaHunt!.clues[0]).toEqual(current.clues[0])
  expect(useStore.getState().campaign.andaluriaHunt!.clues[1].prepared).toBe('Nuovo spunto adattato al gruppo')
})

it('rifiuta una bozza aperta prima di una modifica esterna della campagna', async () => {
  useStore.setState({ campaign: { ...emptyCampaign(), andaluriaHunt: hunt() } })
  render(<AndaluriaHuntPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Modifica Caccia' }))
  change('Titolo della Caccia', 'Bozza obsoleta')
  act(() => useStore.getState().setCampaign({ sessionZero: { ...useStore.getState().campaign.sessionZero, notes: 'Modifica esterna da conservare' } }))
  await userEvent.click(screen.getByRole('button', { name: 'Salva Caccia' }))
  expect(screen.getByRole('alert').textContent).toContain('non applicato')
  expect(useStore.getState().campaign.andaluriaHunt!.title).toBe('Un mistero originale')
  expect(useStore.getState().campaign.sessionZero.notes).toBe('Modifica esterna da conservare')
})

it('chiude la bozza cambiando campagna e conserva dati malformati senza sostituirli', async () => {
  render(<AndaluriaHuntPanel />)
  await userEvent.click(screen.getByRole('button', { name: 'Prepara una Caccia' }))
  change('Titolo della Caccia', 'Bozza di un’altra campagna')
  act(() => useStore.setState({ activeCampaignId: 'campaign-b', campaign: emptyCampaign() }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(useStore.getState().campaign.andaluriaHunt).toBeUndefined()
  act(() => useStore.setState({ campaign: { ...emptyCampaign(), andaluriaHunt: { version: 2 } as unknown as AndaluriaHunt } }))
  expect(screen.getByRole('alert').textContent).toContain('dati originali sono conservati')
  expect(screen.queryByRole('button', { name: 'Prepara una Caccia' })).toBeNull()
  expect(useStore.getState().campaign.andaluriaHunt).toEqual({ version: 2 })
})
