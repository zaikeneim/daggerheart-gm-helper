// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newPc, useStore } from '../store/useStore.ts'
import { useDialogs } from '../components/ui/dialogStore.ts'
import { SettingsView } from './SettingsView.tsx'
import { NewSessionFlowHost } from '../components/session/NewSessionFlow.tsx'
import { useNewSessionFlow } from '../components/session/newSessionFlowStore.ts'

vi.mock('../components/ImportHub.tsx', () => ({ ImportButton: () => null }))
vi.mock('../components/AutosaveFilePanel.tsx', () => ({ AutosaveFilePanel: () => null }))
vi.mock('../components/PdfImport.tsx', () => ({ PdfImport: () => null }))
vi.mock('../components/PrintedCardsImport.tsx', () => ({ PrintedCardsImport: () => null }))
vi.mock('../components/StorageMaintenance.tsx', () => ({ StorageMaintenance: () => null }))

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ fear: 5, notes: 'SEGRETO-GM: il capitano mente', pcs: [{ ...newPc(), id: 'pg', name: 'Alba', spotlight: 2 }] })
  useStore.getState().addLog('note', 'SEGRETO-DIARIO')
  useStore.getState().addLog('combat', 'Inizia lo scontro: pirati segreti')
  // il promemoria di Stelle e desideri ha prove proprie qui sotto
  useStore.getState().setSettings({ starsWishesBeforeNewSession: false })
})
afterEach(() => {
  cleanup()
  useDialogs.setState({ pending: null, notices: [] })
  useNewSessionFlow.setState({ archive: null, feedback: null })
})

const start = () => userEvent.click(screen.getByRole('button', { name: 'Inizia nuova sessione' }))
const prompt = () => screen.getByRole('dialog', { name: 'Archiviare prima della nuova sessione?' })
const enableReminder = () => useStore.getState().setSettings({ archiveBeforeNewSession: true })

describe('SettingsView: optional archive reminder', () => {
  it('without reminders the session changes immediately and preserves notes, fear and previous log', async () => {
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    const state = useStore.getState()
    expect(state.session).toBe(2)
    expect(state.notes).toBe('SEGRETO-GM: il capitano mente')
    expect(state.fear).toBe(5)
    expect(state.pcs[0].spotlight).toBe(0)
    expect(state.log.some((entry) => entry.text === 'SEGRETO-DIARIO')).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('persists the optional preference and can turn it off again', async () => {
    render(<><SettingsView /><NewSessionFlowHost /></>)
    const checkbox = screen.getByRole('checkbox', { name: 'Ricordami di archiviare la sessione prima di iniziarne una nuova' })
    expect((checkbox as HTMLInputElement).checked).toBe(false)
    await userEvent.click(checkbox)
    expect(useStore.getState().exportBackup().settings.archiveBeforeNewSession).toBe(true)
    await userEvent.click(checkbox)
    await start()
    expect(useStore.getState().session).toBe(2)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not prompt again when the current session is already archived', async () => {
    enableReminder()
    useStore.getState().addCampaignHistoryEntry({ session: 1, title: 'Già salvata', playerRecap: '', gmNotes: '' })
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    expect(useStore.getState().session).toBe(2)
    expect(useStore.getState().campaign.history).toHaveLength(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('cancels the reminder without changing any saved data', async () => {
    enableReminder()
    const before = JSON.stringify(useStore.getState().exportBackup())
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Annulla' }))
    expect(JSON.stringify(useStore.getState().exportBackup())).toBe(before)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('can continue without archiving while preserving private notes and the diary', async () => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Continua senza archiviare' }))
    const state = useStore.getState()
    expect(state.session).toBe(2)
    expect(state.campaign.history).toHaveLength(0)
    expect(state.notes).toContain('SEGRETO-GM')
    expect(state.log.some((entry) => entry.text === 'SEGRETO-DIARIO')).toBe(true)
  })

  it('archives the old session with snapshot and private notes before advancing exactly once', async () => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Archivia e continua' }))
    const archive = screen.getByRole('dialog', { name: 'Archivia nello storico' })
    expect((within(archive).getByLabelText('Appunti privati del GM') as HTMLTextAreaElement).value).toContain('SEGRETO-GM')
    await userEvent.click(within(archive).getByRole('button', { name: '+ Aggiungi eventi dal diario' }))
    const recap = within(archive).getByPlaceholderText(/Eventi salienti/)
    expect((recap as HTMLTextAreaElement).value).toContain('Scontro iniziato')
    expect((recap as HTMLTextAreaElement).value).not.toContain('SEGRETO')
    await userEvent.click(within(archive).getByRole('button', { name: 'Archivia nello storico' }))
    const state = useStore.getState()
    expect(state.session).toBe(2)
    expect(state.campaign.history).toHaveLength(1)
    expect(state.campaign.history[0].session).toBe(1)
    expect(state.campaign.history[0].gmNotes).toContain('SEGRETO-GM')
    expect(state.campaign.history[0].snapshot?.fear).toBe(5)
    expect(state.campaign.history[0].snapshot?.pcs[0].name).toBe('Alba')
    expect(state.notes).toContain('SEGRETO-GM')
  })

  it('cancels archive editing without advancing or creating a history entry', async () => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Archivia e continua' }))
    const archive = screen.getByRole('dialog', { name: 'Archivia nello storico' })
    await userEvent.click(within(archive).getByRole('button', { name: 'Annulla' }))
    expect(useStore.getState().session).toBe(1)
    expect(useStore.getState().campaign.history).toHaveLength(0)
  })

  it.each(['campaign', 'session'] as const)('rejects a stale %s context before either continuing or saving an archive', async (change) => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Archivia e continua' }))
    act(() => useStore.setState(change === 'campaign' ? { activeCampaignId: 'other-campaign' } : { session: 7 }))
    expect(screen.queryByRole('dialog', { name: 'Archivia nello storico' })).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('è cambiata')
    expect(screen.queryByRole('button', { name: 'Continua senza archiviare' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Chiudi il promemoria' }))
    expect(useStore.getState().session).toBe(change === 'session' ? 7 : 1)
    expect(useStore.getState().campaign.history).toHaveLength(0)
  })

  it('rechecks the live session in onSaved when another update arrives during the archive transaction', async () => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Archivia e continua' }))
    let changed = false
    const unsubscribe = useStore.subscribe((state) => {
      if (!changed && state.campaign.history.length > 0) {
        changed = true
        useStore.setState({ session: 9 })
      }
    })
    try {
      await userEvent.click(screen.getByRole('button', { name: 'Archivia nello storico' }))
    } finally {
      unsubscribe()
    }
    expect(useStore.getState().session).toBe(9)
    expect(useStore.getState().campaign.history[0].session).toBe(1)
    expect(useDialogs.getState().notices.at(-1)?.text).toContain('non è stata avviata')
  })

  it('does not advance when the archive is deliberately saved under a different session number', async () => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Archivia e continua' }))
    const archive = screen.getByRole('dialog', { name: 'Archivia nello storico' })
    const number = within(archive).getByRole('spinbutton', { name: 'Sessione' })
    await userEvent.clear(number)
    await userEvent.type(number, '4')
    await userEvent.click(within(archive).getByRole('button', { name: 'Archivia nello storico' }))
    expect(useStore.getState().session).toBe(1)
    expect(useStore.getState().campaign.history[0].session).toBe(4)
    expect(useDialogs.getState().notices.at(-1)?.text).toContain('resta invariata')
  })
})

describe('SettingsView: Stelle e desideri prima della nuova sessione', () => {
  const ask = () => screen.getByRole('dialog', { name: 'Stelle e desideri della sessione 1?' })
  beforeEach(() => useStore.getState().setSettings({ starsWishesBeforeNewSession: undefined }))

  it('è attivo per default: raccoglie, salva nella voce della sessione e poi avanza una sola volta', async () => {
    render(<><SettingsView /><NewSessionFlowHost /></>)
    expect((screen.getByRole('checkbox', { name: 'Proponi Stelle e desideri prima di iniziare una nuova sessione' }) as HTMLInputElement).checked).toBe(true)
    await start()
    expect(useStore.getState().session).toBe(1)
    await userEvent.click(within(ask()).getByRole('button', { name: 'Raccogli e continua' }))
    const dialog = screen.getByRole('dialog', { name: 'Stelle e desideri · sessione 1' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Stella di Alba' }), 'La fuga dalla nave')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Desiderio di GM' }), 'Un porto tranquillo')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salva stelle e desideri' }))
    const state = useStore.getState()
    expect(state.session).toBe(2)
    expect(state.campaign.history).toHaveLength(1)
    expect(state.campaign.history[0].feedback?.stars[0].text).toBe('La fuga dalla nave')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('si può saltare, annullare o disattivare; una sessione già raccolta non lo ripropone', async () => {
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(ask()).getByRole('button', { name: 'Annulla' }))
    expect(useStore.getState().session).toBe(1)
    await start()
    await userEvent.click(within(ask()).getByRole('button', { name: 'Salta per questa volta' }))
    expect(useStore.getState().session).toBe(2)
    expect(useStore.getState().campaign.history).toHaveLength(0)
    useStore.getState().setCampaign({ history: [{ id: 'h', session: 2, title: 'S2', playerRecap: '', gmNotes: '', createdAt: 1, updatedAt: 1, feedback: { recordedAt: 1, stars: [{ id: 's', from: 'GM', text: 'Ok' }], wishes: [] } }] })
    await start()
    expect(useStore.getState().session).toBe(3)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Proponi Stelle e desideri prima di iniziare una nuova sessione' }))
    await start()
    expect(useStore.getState().session).toBe(4)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('dopo l’archiviazione propone stelle e desideri sulla stessa voce', async () => {
    enableReminder()
    render(<><SettingsView /><NewSessionFlowHost /></>)
    await start()
    await userEvent.click(within(prompt()).getByRole('button', { name: 'Archivia e continua' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Archivia nello storico' })).getByRole('button', { name: 'Archivia nello storico' }))
    expect(useStore.getState().session).toBe(1)
    await userEvent.click(within(ask()).getByRole('button', { name: 'Raccogli e continua' }))
    const dialog = screen.getByRole('dialog', { name: 'Stelle e desideri · sessione 1' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Desiderio di Alba' }), 'Ritrovare il capitano')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salva stelle e desideri' }))
    const state = useStore.getState()
    expect(state.session).toBe(2)
    expect(state.campaign.history).toHaveLength(1)
    expect(state.campaign.history[0]).toMatchObject({ gmNotes: expect.stringContaining('SEGRETO-GM'), feedback: { wishes: [{ text: 'Ritrovare il capitano', status: 'open' }] } })
  })
})
