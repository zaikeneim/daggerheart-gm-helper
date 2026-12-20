// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultPlayerScreen, newPc, useStore } from '../store/useStore.ts'
import { blankAdversary } from '../store/factories.ts'
import { newNpc } from '../rules/npcs.ts'
import { TablePortraitsDialog } from './TablePortraitsDialog.tsx'
vi.mock('../storage/useBlobUrl.ts', () => ({ useBlobUrl: (key: string | null) => ({ url: key ? `blob:${key}` : null, missing: key === 'portrait:missing' }) }))
vi.mock('../store/imageActions.ts', () => ({ savePortraitImage: async () => 'portrait:new' }))
beforeEach(() => { useStore.getState().resetAll(); useStore.setState({ playerScreen: defaultPlayerScreen() }) })
afterEach(cleanup)
it('PG, PNG e mostri con nomi uguali restano destinatari distinti; etichetta pubblica scelta dal GM', async () => {
  const user = userEvent.setup(), p = { ...newPc(), id: 'same', name: 'Nome privato', portraitKey: 'portrait:pc' }
  useStore.setState({ pcs: [p], adversaries: [{ ...blankAdversary(), id: 'same', name: 'Nome privato', portraitKey: 'portrait:monster' }] })
  useStore.getState().setCampaign({ npcs: [{ ...newNpc('same', 'Nome privato'), notes: 'SEGRETO', portraitKey: 'portrait:npc' }] })
  render(<TablePortraitsDialog onClose={() => {}} />)
  const select = screen.getByRole('combobox', { name: 'Soggetto' })
  await user.selectOptions(select, 'npc:same')
  await user.clear(screen.getByRole('textbox', { name: 'Nome da mostrare ai giocatori' }))
  await user.type(screen.getByRole('textbox', { name: 'Nome da mostrare ai giocatori' }), 'Viandante')
  expect(useStore.getState().playerScreen.image).toBe('none')
  await user.click(screen.getByRole('button', { name: 'Mostra ai giocatori' }))
  expect(useStore.getState().playerScreen).toMatchObject({ image: 'portrait', portraitKey: 'portrait:npc', portraitName: 'Viandante' })
  expect(JSON.stringify(useStore.getState().playerScreen)).not.toContain('SEGRETO')
  expect(useStore.getState().campaign.npcs?.[0].name).toBe('Nome privato')
  await user.selectOptions(select, 'adversary:same')
  await user.click(screen.getByRole('button', { name: 'Mostra ai giocatori' }))
  expect(useStore.getState().playerScreen.portraitKey).toBe('portrait:monster')
})
it('crea una creatura senza inventare statistiche né rivelarla', async () => {
  const user = userEvent.setup()
  render(<TablePortraitsDialog onClose={() => {}} />)
  await user.click(screen.getByText('Aggiungi PNG o creatura senza scheda di combattimento', { exact: true }))
  await user.type(screen.getByRole('textbox', { name: 'Nome di PNG o creatura' }), 'Falena di cristallo')
  await user.click(screen.getByRole('button', { name: 'Crea voce per l’immagine' }))
  await user.upload(screen.getByLabelText('Immagine per Falena di cristallo'), new File(['img'], 'falena.png', { type: 'image/png' }))
  expect(useStore.getState().campaign.npcs?.[0]).toMatchObject({ name: 'Falena di cristallo', difficulty: null, shared: false, features: [], portraitKey: 'portrait:new' })
  expect(useStore.getState().playerScreen.image).toBe('none')
})
it('non proietta un file mancante e conserva i luoghi nascosti tornando alla mappa', async () => {
  const user = userEvent.setup()
  useStore.setState({ adversaries: [{ ...blankAdversary(), id: 'm', portraitKey: 'portrait:missing' }] })
  useStore.getState().setCampaign({ mapKey: 'map:test', pins: [{ id: 'hidden', label: 'NASCONDIGLIO', x: 10, y: 10, note: '', revealed: false }] })
  render(<TablePortraitsDialog initial="adversary:m" onClose={() => {}} />)
  expect(screen.queryByRole('button', { name: 'Mostra ai giocatori' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Torna alla mappa' }))
  expect(useStore.getState().playerScreen.image).toBe('map'); expect(useStore.getState().campaign.pins[0].revealed).toBe(false)
  expect(within(screen.getByRole('dialog')).queryByText('NASCONDIGLIO')).toBeNull()
})
