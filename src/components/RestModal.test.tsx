// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newPc, useStore } from '../store/useStore.ts'
import { RestModal } from './RestModal.tsx'
import { CoreClassQuick } from './pc/CoreClassQuick.tsx'

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.getState().addPc()
  useStore.getState().addCountdown({ name: 'Un evento inventato', start: 8, current: 8, kind: 'normal', mode: 'standard', trigger: 'Accade qualcosa', longTerm: true, beats: {} })
})

describe('riposo con mosse e destinatari espliciti', () => {
  it('passare da lungo interrotto a interludio esteso non conserva i benefici del breve', async () => {
    const user = userEvent.setup()
    const pc = useStore.getState().pcs[0]
    useStore.getState().updatePc(pc.id, { name: 'A', unconscious: true, hpMarked: pc.hpMax })
    render(<RestModal onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: /^Riposo lungo/ }))
    await user.click(screen.getByRole('checkbox', { name: /^Interrotto/ }))
    await user.click(screen.getByRole('button', { name: /^Interludio esteso/ }))
    await user.selectOptions(screen.getByLabelText('Prima mossa di A'), 'none')
    await user.selectOptions(screen.getByLabelText('Seconda mossa di A'), 'none')
    await user.click(screen.getByRole('button', { name: /Applica/ }))
    expect(useStore.getState().pcs[0].unconscious).toBe(false)
  })

  it('cura un alleato con il rango del guaritore senza curare il guaritore', async () => {
    const user = userEvent.setup()
    const pc = useStore.getState().pcs[0]
    useStore.setState({ pcs: [{ ...pc, id: 'a', name: 'Medico inventato', level: 5, hpMarked: 4 }, { ...newPc(), id: 'b', name: 'Ferito inventato', hpMax: 8, hpMarked: 6, unconscious: true }] })
    render(<RestModal onClose={() => undefined} />)
    await user.selectOptions(screen.getByLabelText('Destinatario mossa 1 di Medico inventato'), 'b')
    await user.type(screen.getByLabelText('Dado mossa 1 di Medico inventato'), '1')
    await user.selectOptions(screen.getByLabelText('Seconda mossa di Medico inventato'), 'none')
    await user.selectOptions(screen.getByLabelText('Prima mossa di Ferito inventato'), 'none')
    await user.selectOptions(screen.getByLabelText('Seconda mossa di Ferito inventato'), 'none')
    await user.click(screen.getByRole('button', { name: /Applica/ }))
    expect(useStore.getState().pcs.map((p) => p.hpMarked)).toEqual([4, 2])
    expect(useStore.getState().pcs[1].unconscious).toBe(false)
  })

  it('un destinatario rimosso impedisce benefici, Paura e avanzamento dei conti', async () => {
    const user = userEvent.setup()
    const pc = useStore.getState().pcs[0]
    useStore.setState({ pcs: [{ ...pc, id: 'a', name: 'A', hpMarked: 4 }, { ...newPc(), id: 'b', name: 'B' }] })
    render(<RestModal onClose={() => undefined} />)
    await user.selectOptions(screen.getByLabelText('Destinatario mossa 1 di A'), 'b')
    act(() => useStore.getState().removePc('b'))
    await user.click(screen.getByRole('button', { name: /Applica/ }))
    expect(screen.getByRole('alert').textContent).toContain('destinatario non disponibile')
    expect(useStore.getState().pcs[0].hpMarked).toBe(4)
    expect(useStore.getState().fear).toBe(0)
    expect(useStore.getState().countdowns[0].current).toBe(8)
  })

  it('Eloquente aggiunge una terza scelta al riposo e non si ricarica riposando', async () => {
    const user = userEvent.setup()
    const pc = useStore.getState().pcs[0]
    const bard = { ...pc, id: 'bardo', name: 'Bardo inventato', classId: 'bard' as const, subclass: 'Oratore', subclassStage: 'specialization' as const }
    useStore.setState({ pcs: [bard, { ...newPc(), id: 'alleato', name: 'Alleato inventato' }] })
    render(<CoreClassQuick pc={bard} />)
    await user.click(screen.getByRole('button', { name: 'Eloquente: mossa di riposo a un alleato…' }))
    await user.click(screen.getByRole('button', { name: 'Concedi la mossa aggiuntiva' }))
    cleanup()
    render(<RestModal onClose={() => undefined} />)
    await user.selectOptions(screen.getByLabelText('Mossa 3 di Alleato inventato'), 'prepare')
    await user.click(screen.getByRole('button', { name: /Applica/ }))
    const [owner, target] = useStore.getState().pcs
    expect(owner.resources?.find((r) => r.id === 'core:eloquent')?.current).toBe(0)
    expect(target.hope).toBe(3)
    expect(target.effects?.some((e) => e.restMoves)).toBe(false)
  })
})
afterEach(cleanup)

describe('riposi: conti a lungo termine', () => {
  it.each([['Breve', 8], ['Lungo', 7]] as const)('%s: applica la progressione base', async (kind, current) => {
    const user = userEvent.setup()
    render(<RestModal onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: new RegExp(`^Riposo ${kind}`, 'i') }))
    await user.click(screen.getByRole('button', { name: /Applica/ }))
    expect(useStore.getState().countdowns[0].current).toBe(current)
  })

  it('il riposo lungo risveglia senza imporre una mossa di cura o cancellare PF', async () => {
    const user = userEvent.setup()
    const p = useStore.getState().pcs[0]
    useStore.getState().updatePc(p.id, { name: 'Dormiente inventato', unconscious: true, hpMarked: p.hpMax })
    render(<RestModal onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: /^Riposo lungo/ }))
    await user.selectOptions(screen.getByLabelText('Prima mossa di Dormiente inventato'), 'none')
    await user.selectOptions(screen.getByLabelText('Seconda mossa di Dormiente inventato'), 'none')
    await user.click(screen.getByRole('button', { name: /Applica/ }))
    expect(useStore.getState().pcs[0]).toMatchObject({ unconscious: false, hpMarked: p.hpMax })
  })
})
