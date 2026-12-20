// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useStore } from '../../store/useStore.ts'
import { ClassGuideButton } from './ClassGuideDialog.tsx'

beforeEach(() => useStore.getState().resetAll())
afterEach(() => cleanup())

function Sheet({ id }: { id: string }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === id))
  return pc ? <ClassGuideButton pc={pc} /> : null
}
const pcOf = (id: string) => useStore.getState().pcs.find((p) => p.id === id)!

it('applica tratti, equipaggiamento e inventario scelti e lo scrive nel registro', async () => {
  const user = userEvent.setup()
  const id = useStore.getState().addPc()
  useStore.getState().updatePc(id, { name: 'Lia Inventata', classId: 'bard', subclass: 'Trovatore' })
  render(<Sheet id={id} />)
  await user.click(screen.getByRole('button', { name: 'Guida di classe…' }))
  const dialog = screen.getByRole('dialog', { name: 'Guida di classe · Bardo' })
  expect(within(dialog).getByText(/Manuale non importato/)).toBeTruthy()
  await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Oggetto di classe' }), '1')
  await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Pozione iniziale' }), '1')
  expect(within(within(dialog).getByRole('list', { name: 'Modifiche della guida' })).getAllByRole('listitem').map((li) => li.textContent)).toContain('Arma primaria: Stocco · dalla guida')
  await user.click(within(dialog).getByRole('button', { name: 'Applica la guida' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  const pc = pcOf(id)
  expect(pc.traits).toEqual({ agility: 0, strength: -1, finesse: 1, instinct: 0, presence: 2, knowledge: 1 })
  expect([pc.primaryWeapon?.name, pc.secondaryWeapon?.name, pc.armor?.name]).toEqual(['Stocco', 'Stiletto', 'Gambesone'])
  expect(pc.items.map((i) => i.name)).toEqual(['Torcia', 'Corda (16 metri)', 'Provviste di base', 'Pozione di Recupero Minore', 'Lettera mai aperta'])
  expect(useStore.getState().log.some((l) => l.text.includes('guida di classe Bardo applicata'))).toBe(true)
})

it('solo i tratti; la seconda volta non c’è nulla da applicare; le classi della casa non hanno il pulsante', async () => {
  const user = userEvent.setup()
  const id = useStore.getState().addPc()
  const before = pcOf(id)
  render(<Sheet id={id} />)
  await user.click(screen.getByRole('button', { name: 'Guida di classe…' }))
  await user.click(screen.getByRole('checkbox', { name: /Armi e armatura/ }))
  await user.click(screen.getByRole('checkbox', { name: /Inventario iniziale/ }))
  await user.click(screen.getByRole('button', { name: 'Applica la guida' }))
  const after = pcOf(id)
  expect(after.traits).toEqual({ agility: 2, strength: 1, finesse: 0, instinct: 1, presence: -1, knowledge: 0 })
  expect([after.primaryWeapon, after.armor, after.items]).toEqual([before.primaryWeapon, before.armor, before.items])

  await user.click(screen.getByRole('button', { name: 'Guida di classe…' }))
  await user.click(screen.getByRole('checkbox', { name: /Armi e armatura/ }))
  await user.click(screen.getByRole('checkbox', { name: /Inventario iniziale/ }))
  expect(screen.getByText(/Tratti consigliati: già assegnati/)).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Applica la guida' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Annulla' }))

  cleanup()
  render(<ClassGuideButton pc={{ ...after, classId: 'custom-prova' as never }} />)
  expect(screen.queryByRole('button', { name: 'Guida di classe…' })).toBeNull()
})
