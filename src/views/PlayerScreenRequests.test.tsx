// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { DeathMoveModal } from '../components/PcCard.tsx'
import { RollRequestForm } from '../components/RollRequestForm.tsx'
import { newPc, useStore } from '../store/useStore.ts'
import type { PC } from '../types.ts'
import { PlayerScreen } from './PlayerScreen.tsx'

const pc = (id: string, name: string): PC => ({ ...newPc(), id, name })

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [pc('a', 'Aria'), pc('b', 'Bruno')] })
})
afterEach(cleanup)

const playerScreenHtml = () => {
  const s = useStore.getState()
  return renderToString(<PlayerScreen settings={s.playerScreen} campaign={s.campaign} pcs={s.pcs} />)
}

describe('richiesta di tiro sullo schermo giocatori', () => {
  it('il GM la mostra; si chiude da sola quando tira il PG atteso', async () => {
    const user = userEvent.setup()
    render(<RollRequestForm />)
    await user.selectOptions(screen.getByLabelText('Chi tira'), 'a')
    await user.selectOptions(screen.getByLabelText('Tratto'), 'finesse')
    await user.type(screen.getByLabelText('Che cosa (facoltativo)'), 'Scassinare la serratura')
    await user.click(screen.getByLabelText('Mostra la Difficoltà'))
    await user.click(screen.getByRole('button', { name: 'Mostra la richiesta' }))

    let html = playerScreenHtml()
    expect(html).toContain('Tiro di Astuzia')
    expect(html).toContain('Aria')
    expect(html).toContain('Scassinare la serratura')
    // Difficoltà nascosta: i giocatori sanno che c'è, non il valore
    expect(html).toContain('Difficoltà nascosta')
    expect(html).not.toContain('Difficoltà 12')

    act(() => useStore.getState().setLastRoll({ who: 'Bruno', total: 10, hope: 5, fear: 3, kind: 'hope', label: '', reaction: false }))
    expect(useStore.getState().playerScreen.rollRequest).toBeTruthy()
    act(() => useStore.getState().setLastRoll({ who: 'Aria', total: 15, hope: 9, fear: 4, kind: 'hope', label: '', reaction: false }))
    expect(useStore.getState().playerScreen.rollRequest).toBeNull()
    html = playerScreenHtml()
    expect(html).not.toContain('Tiro di Astuzia')
  })

  it('al gruppo: segna chi ha tirato e si ritira a mano', async () => {
    const user = userEvent.setup()
    render(<RollRequestForm />)
    await user.click(screen.getByRole('button', { name: 'Mostra la richiesta' }))
    act(() => useStore.getState().setLastRoll({ who: 'Aria', total: 15, hope: 9, fear: 4, kind: 'hope', label: '', reaction: false }))
    expect(playerScreenHtml()).toContain('Tutto il gruppo')
    expect(useStore.getState().playerScreen.rollRequest?.rolled).toEqual(['Aria'])
    await user.click(screen.getByRole('button', { name: 'Ritira' }))
    expect(useStore.getState().playerScreen.rollRequest).toBeNull()
  })
})

describe('mossa di morte sullo schermo giocatori', () => {
  it('solo se il GM l’ha attivata: la scelta in sospeso, poi l’esito; sparisce alla chiusura', async () => {
    const pc = useStore.getState().pcs[0]
    useStore.getState().updatePc(pc.id, { hpMarked: pc.hpMax })
    const user = userEvent.setup()
    const { unmount } = render(<DeathMoveModal pc={useStore.getState().pcs[0]} onClose={() => undefined} />)
    expect(useStore.getState().playerScreen.deathMove ?? null).toBeNull()
    unmount()

    useStore.getState().setPlayerScreen({ showDeathMoves: true })
    const second = render(<DeathMoveModal pc={useStore.getState().pcs[0]} onClose={() => undefined} />)
    expect(useStore.getState().playerScreen.deathMove).toMatchObject({ pcName: 'Aria', stage: 'choosing' })
    expect(playerScreenHtml()).toContain('Sceglie il proprio destino')
    await user.click(screen.getByRole('button', { name: /Fiammata di gloria/ }))
    expect(useStore.getState().playerScreen.deathMove).toMatchObject({ stage: 'result', choice: 'Fiammata di gloria' })
    second.unmount()
    expect(useStore.getState().playerScreen.deathMove).toBeNull()
  })
})
