// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Pips } from './common.tsx'

afterEach(cleanup)

function Harness({ start = 2, scar }: { start?: number; scar?: number }) {
  const [v, setV] = useState(start)
  return <Pips max={6} filled={v} kind="hp" title="PF" disabledFrom={scar} onSet={setV} />
}

const tabbable = () => [...document.querySelectorAll<HTMLButtonElement>('button.pip')].filter((b) => b.tabIndex === 0).map((b) => b.getAttribute('aria-label'))

describe('Pips da tastiera', () => {
  it('una sola casella nel giro del Tab: l’ultima segnata, o la prima se vuoto', () => {
    render(<Harness start={2} />)
    expect(tabbable()).toEqual(['PF 2'])
    cleanup()
    render(<Harness start={0} />)
    expect(tabbable()).toEqual(['PF 1'])
  })

  it('frecce, Home e End saltano le cicatrici; Invio segna; lo stato è in aria-pressed', async () => {
    render(<Harness start={1} scar={4} />)
    const user = userEvent.setup()
    await user.tab()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('PF 1')
    await user.keyboard('{End}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('PF 4')
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('PF 4')
    await user.keyboard('{ArrowLeft}{Enter}')
    expect(screen.getByRole('button', { name: 'PF 3' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'PF 4' }).getAttribute('aria-pressed')).toBe('false')
    await user.keyboard('{Home}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('PF 1')
  })

  it('in sola lettura nessuna casella entra nel giro del Tab', () => {
    render(<Pips max={4} filled={2} kind="stress" title="Stress" />)
    expect(tabbable()).toEqual([])
    expect(screen.getByRole('group', { name: 'Stress' })).toBeTruthy()
  })
})
