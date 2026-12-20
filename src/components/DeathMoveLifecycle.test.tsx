// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DeathMoveModal } from './PcCard.tsx'
import { newPc, PERSIST_KEY, useStore } from '../store/useStore.ts'
import { emptyCampaign, FRAME_PRESETS } from '../rules/campaign.ts'

beforeEach(() => {
  useStore.persist.clearStorage(); useStore.getState().resetAll()
  const c = emptyCampaign()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Alba', hpMax: 6, hpMarked: 6 }], campaign: { ...c, frame: { id: 'the-witherwild', name: 'Selva inventata', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }, trackers: [{ ...FRAME_PRESETS['the-witherwild'].trackers[0], id: 'w', pcValues: { p: 3 } }] } })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const open = () => render(<DeathMoveModal pc={useStore.getState().pcs[0]} onClose={() => undefined} />)

it('Fiammata registra morte e corpo perduto nello stesso aggiornamento della scheda', async () => {
  open()
  await userEvent.click(screen.getByRole('button', { name: /Fiammata di gloria/ }))
  expect(useStore.getState().pcs[0]).toMatchObject({ dead: true, witheringBody: { pcId: 'p', tokensAtDeath: 3, permanent: true } })
  expect(screen.getByText(/sceglie la Fiammata/)).toBeTruthy()
})

it('Castle High lascia fuori gioco senza morte e senza corpo reclamato', async () => {
  useStore.getState().setSettings({ nonLethal: true })
  open()
  await userEvent.click(screen.getByRole('button', { name: /Fiammata di gloria/ }))
  expect(useStore.getState().pcs[0]).toMatchObject({ dead: false, unconscious: true })
  expect(useStore.getState().pcs[0].witheringBody).toBeUndefined()
})

it('regole meno letali cambiate solo nel salvataggio bloccano morte e dadi', async () => {
  open()
  const key = `${PERSIST_KEY}:settings`, settings = JSON.parse(localStorage.getItem(key)!)
  localStorage.setItem(key, JSON.stringify({ ...settings, nonLethal: true }))
  const random = vi.spyOn(Math, 'random'), before = useStore.getState().pcs
  await userEvent.click(screen.getByRole('button', { name: /Rischiare tutto/ }))
  expect(random).not.toHaveBeenCalled()
  expect(useStore.getState().pcs).toBe(before)
  expect(screen.getByRole('alert').textContent).toContain('regole della campagna')
})

it('gettoni invalidi bloccano una possibile morte prima dei dadi e senza pubblicare conseguenze', async () => {
  const campaign = useStore.getState().campaign
  useStore.getState().setCampaign({ trackers: campaign.trackers.map((t) => ({ ...t, pcValues: { p: -1 } })) })
  open()
  const random = vi.spyOn(Math, 'random'), before = useStore.getState().pcs
  await userEvent.click(screen.getByRole('button', { name: /Rischiare tutto/ }))
  expect(random).not.toHaveBeenCalled(); expect(useStore.getState().pcs).toBe(before)
  expect(screen.getByRole('alert').textContent).toContain('Gettoni')
})

it('Evitare la morte non tira per un PG già guarito prima dell’apertura', async () => {
  useStore.getState().updatePc('p', { hpMarked: 0 })
  open()
  const random = vi.spyOn(Math, 'random')
  await userEvent.click(screen.getByRole('button', { name: /Evitare la morte/ }))
  expect(random).not.toHaveBeenCalled()
  expect(useStore.getState().pcs[0].scars).toBe(0)
  expect(screen.getByRole('alert').textContent).toContain('Verifica PF')
})
