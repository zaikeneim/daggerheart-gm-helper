// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { TagPicker } from './TagPicker.tsx'

function Harness({ initial = [] as string[] }) {
  const [tags, setTags] = useState(initial)
  return (
    <>
      <TagPicker value={tags} vocabulary={['bosco', 'notte', 'taverna']} onChange={setTags} label="Etichette" />
      <output>{tags.join('|')}</output>
    </>
  )
}

describe('scelta delle etichette', () => {
  afterEach(cleanup)

  it('si sceglie dai suggerimenti mentre si scrive', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('combobox', { name: 'Etichette' }), 'tav')
    await userEvent.click(screen.getByRole('option', { name: 'taverna' }))
    expect(document.querySelector('output')!.textContent).toBe('taverna')
  })

  it('un’etichetta nuova si crea con Invio, una scelta si toglie con ✕', async () => {
    render(<Harness initial={['notte']} />)
    const input = screen.getByRole('combobox', { name: 'Etichette' })
    await userEvent.type(input, 'Canti di nave')
    expect(screen.getByRole('option', { name: /Crea.*canti di nave/ })).toBeTruthy()
    await userEvent.keyboard('{Enter}')
    expect(document.querySelector('output')!.textContent).toBe('notte|canti di nave')
    await userEvent.click(screen.getByRole('button', { name: 'Togli l’etichetta notte' }))
    expect(document.querySelector('output')!.textContent).toBe('canti di nave')
  })
})
