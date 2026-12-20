// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newPc } from '../../store/core.ts'
import { CoreBonusSettings } from './CoreBonusSettings.tsx'

afterEach(cleanup)
describe('revisione dei bonus delle schede esistenti', () => {
  it('nessun aggiornamento implicito; confermando conserva i massimi già corretti', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<CoreBonusSettings pc={{ ...newPc(), coreRules: undefined, stressMax: 8 }} onChange={onChange} />)
    expect(onChange).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Verifica bonus core' }))
    await user.click(screen.getByRole('button', { name: 'Attiva calcolo automatico' }))
    expect(onChange).toHaveBeenCalledWith({ coreRules: 'automatic', hpMax: 6, stressMax: 8 })
  })
  it('aggiunge il bonus iniziale solo se il GM dichiara che manca', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<CoreBonusSettings pc={{ ...newPc(), coreRules: undefined, stressMax: 6 }} onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Verifica bonus core' }))
    await user.click(screen.getByRole('checkbox', { name: /I massimi attuali includono/ }))
    await user.click(screen.getByRole('button', { name: 'Attiva calcolo automatico' }))
    expect(onChange).toHaveBeenCalledWith({ coreRules: 'automatic', hpMax: 6, stressMax: 7 })
  })
})
