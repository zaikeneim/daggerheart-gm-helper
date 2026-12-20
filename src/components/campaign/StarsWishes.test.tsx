// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newPc, useStore } from '../../store/useStore.ts'
import { useDialogs } from '../ui/dialogStore.ts'
import { campaignWishes, sessionFeedback } from '../../rules/starsWishes.ts'
import { OpenWishesPanel } from './StarsWishes.tsx'

// Giocatori e personaggi inventati
beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ session: 2, pcs: [{ ...newPc(), id: 'a', name: 'Lia', player: 'Marta' }, { ...newPc(), id: 'b', name: 'Oren', player: '' }] })
})
afterEach(() => { cleanup(); useDialogs.setState({ pending: null, notices: [] }) })

it('raccoglie stelle e desideri di giocatori e GM, crea la voce della sessione e li riapre per la modifica', async () => {
  const user = userEvent.setup()
  render(<OpenWishesPanel />)
  await user.click(screen.getByRole('button', { name: 'Raccogli stelle e desideri · sessione 2…' }))
  const dialog = screen.getByRole('dialog', { name: 'Stelle e desideri · sessione 2' })
  await user.type(within(dialog).getByRole('textbox', { name: 'Stella di Marta' }), 'Il salvataggio di Oren sul ponte')
  await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Stella di Marta dedicata a' }), 'b')
  await user.type(within(dialog).getByRole('textbox', { name: 'Stella di GM' }), 'La trattativa con la gilda')
  await user.type(within(dialog).getByRole('textbox', { name: 'Desiderio di Oren' }), 'Tornare alla torre')
  await user.type(within(dialog).getByRole('textbox', { name: 'Altro partecipante' }), 'Ospite')
  await user.click(within(dialog).getByRole('button', { name: '+ Aggiungi partecipante' }))
  await user.type(within(dialog).getByRole('textbox', { name: 'Desiderio di Ospite' }), 'Più musica')
  await user.click(within(dialog).getByRole('button', { name: 'Salva stelle e desideri' }))
  const history = useStore.getState().campaign.history
  expect(history).toHaveLength(1)
  expect(history[0]).toMatchObject({ session: 2, title: 'Sessione 2' })
  expect(sessionFeedback(history[0])?.stars.map((s) => [s.from, s.fromPcId, s.toPcId, s.text])).toEqual([['Marta', 'a', 'b', 'Il salvataggio di Oren sul ponte'], ['GM', undefined, undefined, 'La trattativa con la gilda']])
  expect(campaignWishes(history).map((w) => [w.wish.from, w.wish.text])).toEqual([['Oren', 'Tornare alla torre'], ['Ospite', 'Più musica']])
  const list = screen.getByRole('list', { name: 'Desideri aperti' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Modifica stelle e desideri · sessione 2…' }))
  const again = screen.getByRole('dialog', { name: 'Stelle e desideri · sessione 2' })
  expect((within(again).getByRole('textbox', { name: 'Desiderio di Ospite' }) as HTMLInputElement).value).toBe('Più musica')
  expect((within(again).getByRole('textbox', { name: 'Stella di Marta' }) as HTMLInputElement).value).toBe('Il salvataggio di Oren sul ponte')
})

it('un desiderio esaudito esce dall’elenco aperto con la sessione corrente e si può riaprire', async () => {
  const user = userEvent.setup()
  useStore.getState().setCampaign({ history: [{ id: 'h', session: 1, title: 'Sessione 1', playerRecap: '', gmNotes: '', createdAt: 1, updatedAt: 1, feedback: { recordedAt: 1, stars: [], wishes: [{ id: 'w', from: 'Marta', text: 'Un drago', status: 'open' }] } }] })
  render(<OpenWishesPanel />)
  await user.click(screen.getByRole('button', { name: 'Esaudito' }))
  expect(campaignWishes(useStore.getState().campaign.history, 'granted')[0].wish).toMatchObject({ status: 'granted', resolvedSession: 2 })
  expect(screen.getByText('Nessun desiderio aperto.')).toBeTruthy()
  await user.click(screen.getByText('Desideri chiusi · 1'))
  await user.click(screen.getByRole('button', { name: 'Riapri' }))
  expect(campaignWishes(useStore.getState().campaign.history, 'open')).toHaveLength(1)
})
