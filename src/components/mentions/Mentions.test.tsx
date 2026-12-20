// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newPc, useStore } from '../../store/useStore.ts'
import { MentionTextarea } from './Mentions.tsx'

function Notes({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return <MentionTextarea value={value} onChange={setValue} aria-label="Note" />
}

beforeEach(() => {
  useStore.getState().resetAll()
  const s = useStore.getState()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p1', name: 'Aria', level: 3 }] })
  s.setCampaign({ npcs: [{ id: 'n1', name: 'Mastro Ottone', description: 'Oste calvo', motivation: 'Proteggere un fuggitivo', difficulty: 12, ally: false, shared: false, features: [], notes: '' }] })
})
afterEach(cleanup)

describe('@-menzioni nelle note', () => {
  it('scrivendo @ compaiono i suggerimenti; Invio inserisce il nome', async () => {
    const user = userEvent.setup()
    render(<Notes />)
    const box = screen.getByRole('combobox', { name: 'Note' })
    await user.type(box, 'Parla con @Mas')
    expect(screen.getByRole('option', { name: /Mastro Ottone/ })).toBeTruthy()
    await user.keyboard('{Enter}')
    expect((box as HTMLTextAreaElement).value).toBe('Parla con @[Mastro Ottone] ')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('i citati diventano collegamenti a una scheda breve', async () => {
    const user = userEvent.setup()
    render(<Notes initial="Con @Aria e @[Mastro Ottone], poi @Nessuno." />)
    await user.click(screen.getByRole('button', { name: '@Mastro Ottone' }))
    expect(screen.getByText('Vuole: Proteggere un fuggitivo')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Apri i PNG' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: '@Aria' }))
    expect(screen.getByRole('button', { name: 'Apri la scheda' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '@Nessuno' })).toBeNull()
  })
})
