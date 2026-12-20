// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore.ts'
import { FirstSteps } from './FirstSteps.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(cleanup)

describe('riquadro «Primi passi»', () => {
  it('porta ai passi da fare, spunta quelli fatti e si nasconde per la campagna', async () => {
    useStore.getState().addPc()
    render(<FirstSteps />)
    expect(screen.getByRole('heading', { name: /Primi passi \(1 di 6\)/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Scegli un modello di campagna' }).getAttribute('href')).toBe('#/campagna/modello')
    expect(screen.queryByRole('link', { name: 'Crea o importa i personaggi' })).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Nascondi' }))
    expect(useStore.getState().settings.firstStepsDismissed).toBe(true)
    expect(screen.queryByRole('region', { name: 'Primi passi' })).toBeNull()
  })
})
