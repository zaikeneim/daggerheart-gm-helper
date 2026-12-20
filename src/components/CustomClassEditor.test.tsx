// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setCustomClasses } from '../rules/classes.ts'
import { pcStats } from '../rules/equipment.ts'
import { newPc, useStore } from '../store/useStore.ts'
import { PartyView } from '../views/PartyView.tsx'
import { CustomClassLibrary } from './CustomClassEditor.tsx'
import { DialogHost } from './ui/DialogHost.tsx'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'pc-1', name: 'Lume' }] })
})
afterEach(() => {
  cleanup()
  setCustomClasses([])
})

describe('classi della casa', () => {
  it('si crea una classe nel Compendio e la si sceglie nella scheda del PG', async () => {
    const user = userEvent.setup()
    render(
      <>
        <CustomClassLibrary />
        <DialogHost />
      </>,
    )
    await user.selectOptions(screen.getByLabelText('Valori di partenza'), 'wizard')
    await user.click(screen.getByRole('button', { name: '+ Nuova classe' }))
    const dialog = screen.getByRole('dialog')
    const name = within(dialog).getByLabelText('Nome')
    await user.clear(name)
    await user.type(name, 'Evocatore di Prova')
    await user.selectOptions(within(dialog).getByLabelText('Dominio 2'), 'Sage')
    await user.clear(within(dialog).getByLabelText('Evasione iniziale'))
    await user.type(within(dialog).getByLabelText('Evasione iniziale'), '12')
    await user.clear(within(dialog).getByLabelText('Nome della sottoclasse 1'))
    await user.type(within(dialog).getByLabelText('Nome della sottoclasse 1'), 'Cerchio Verde')
    await user.selectOptions(within(dialog).getByLabelText('Tratto da incantatore della sottoclasse 1'), 'instinct')
    await user.clear(within(dialog).getByLabelText('Nome: privilegio della Speranza'))
    await user.type(within(dialog).getByLabelText('Nome: privilegio della Speranza'), 'Richiamo')
    await user.click(within(dialog).getByRole('button', { name: 'Salva' }))

    const saved = useStore.getState().customClasses
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ name: 'Evocatore di Prova', domains: ['Codex', 'Sage'], evasion: 12, hp: 5, hopeFeature: { name: 'Richiamo' } })
    expect(screen.getByText('Evocatore di Prova')).toBeTruthy()
    cleanup()

    window.location.hash = '#/pg/pc-1/scheda'
    render(<PartyView />)
    const select = screen.getByLabelText('Classe')
    await user.selectOptions(select, saved[0].id)
    const pc = useStore.getState().pcs[0]
    expect(pc).toMatchObject({ classId: saved[0].id, subclass: 'Cerchio Verde', spellcastTrait: 'instinct', hpMax: 5 })
    expect(pcStats(pc).evasion).toBeGreaterThanOrEqual(12 - 1)
    // la sezione «Classe» mostra i privilegi scritti dal GM
    await user.click(screen.getByRole('button', { name: 'Classe' }))
    expect(screen.getByText(/Richiamo/)).toBeTruthy()
  })

  it('eliminare una classe in uso avvisa e lascia la scheda con la classe mancante', async () => {
    const user = userEvent.setup()
    act(() => {
      useStore.getState().upsertClass({ id: 'custom-z', name: 'Zefiro', origin: 'Playtest', domains: ['Grace', 'Arcana'], evasion: 10, hp: 6, hopeFeature: { name: '', text: '' }, features: [], subclasses: [{ name: 'Brezza', spellcast: '', text: '' }], notes: '' })
      useStore.getState().updatePc('pc-1', { classId: 'custom-z', subclass: 'Brezza' })
    })
    render(
      <>
        <CustomClassLibrary />
        <DialogHost />
      </>,
    )
    expect(screen.getByText('1 PG')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Elimina' }))
    expect(screen.getByText(/La usano Lume/)).toBeTruthy()
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Elimina' }))
    expect(useStore.getState().customClasses).toEqual([])
    cleanup()

    window.location.hash = '#/pg/pc-1/scheda'
    render(<PartyView />)
    expect(screen.getByText(/non è in questo browser/)).toBeTruthy()
  })
})
