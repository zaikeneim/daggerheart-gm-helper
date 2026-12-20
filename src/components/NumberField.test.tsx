// @vitest-environment happy-dom
import { useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NumberField } from './common.tsx'

afterEach(cleanup)

function ControlledField({ initial = 0, onValue = () => {} }: { initial?: number; onValue?: (value: number) => void }) {
  const [value, setValue] = useState(initial)
  return <><NumberField label="Modificatore" value={value} onChange={(next) => { setValue(next); onValue(next) }} min={-20} max={20} /><output data-testid="value">{value}</output><button>Altro comando</button></>
}

describe('NumberField', () => {
  it('consente di scrivere un numero negativo senza trasformare il segno incompleto in zero', async () => {
    const user = userEvent.setup(), onValue = vi.fn()
    render(<ControlledField initial={5} onValue={onValue} />)
    const input = screen.getByRole('spinbutton', { name: 'Modificatore' }) as HTMLInputElement
    await user.clear(input)
    await user.type(input, '-')
    expect(onValue).not.toHaveBeenCalled()
    await user.type(input, '2')
    expect(input.value).toBe('-2')
    expect(screen.getByTestId('value').textContent).toBe('-2')
    expect(onValue).toHaveBeenLastCalledWith(-2)
    await user.tab()
    expect(input.value).toBe('-2')
  })

  it('pubblica i numeri validi durante la digitazione e conserva attributi e nome accessibile', async () => {
    const user = userEvent.setup(), onValue = vi.fn()
    render(<ControlledField onValue={onValue} />)
    const input = screen.getByRole('spinbutton', { name: 'Modificatore' }) as HTMLInputElement
    expect(input.type).toBe('number')
    expect(input.getAttribute('min')).toBe('-20'); expect(input.getAttribute('max')).toBe('20')
    expect(input.getAttribute('step')).toBeNull()
    await user.clear(input)
    await user.type(input, '17')
    expect(input.value).toBe('17')
    expect(onValue.mock.calls).toEqual([[1], [17]])
    await user.tab()
    expect(onValue.mock.calls).toEqual([[1], [17]])
  })

  it.each(['', '-'])('converte la bozza incompleta %j in zero al blur', async (draft) => {
    const user = userEvent.setup(), onValue = vi.fn()
    render(<ControlledField initial={8} onValue={onValue} />)
    const input = screen.getByRole('spinbutton', { name: 'Modificatore' }) as HTMLInputElement
    await user.clear(input)
    if (draft) await user.type(input, draft)
    expect(onValue).not.toHaveBeenCalled()
    expect(screen.getByTestId('value').textContent).toBe('8')
    await user.tab()
    expect(input.value).toBe('0')
    expect(screen.getByTestId('value').textContent).toBe('0')
    expect(onValue).toHaveBeenCalledExactlyOnceWith(0)
  })

  it('sincronizza un aggiornamento esterno del valore anche durante una bozza vuota', async () => {
    const user = userEvent.setup(), onChange = vi.fn()
    const view = render(<NumberField label="Modificatore" value={8} onChange={onChange} />)
    const input = screen.getByRole('spinbutton', { name: 'Modificatore' }) as HTMLInputElement
    await user.clear(input)
    expect(input.value).toBe('')
    view.rerender(<NumberField label="Modificatore" value={-4} onChange={onChange} />)
    expect(input.value).toBe('-4')
    await user.tab()
    expect(input.value).toBe('-4')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('normalizza una bozza vuota prima del submit con Invio, senza inviare il valore precedente', async () => {
    const user = userEvent.setup(), onSubmit = vi.fn()
    function Form() {
      const [value, setValue] = useState(8)
      return <form onSubmit={(event) => { event.preventDefault(); onSubmit(value) }}><NumberField label="Quantità" value={value} onChange={setValue} /><button>Salva</button></form>
    }
    render(<Form />)
    const input = screen.getByRole('spinbutton', { name: 'Quantità' })
    await user.clear(input)
    await user.keyboard('{Enter}')
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(0)
  })
})
