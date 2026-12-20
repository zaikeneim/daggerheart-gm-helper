// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PrintedCard } from '../../import/printedCards.ts'
import { ANCESTRIES } from '../../rules/constants.ts'
import { composeAncestry, hasAncestryFeature, heritageOf } from '../../rules/heritage.ts'
import { usePrintedCards } from '../../storage/printedCards.ts'
import { newPc, useStore } from '../../store/useStore.ts'
import type { PC } from '../../types.ts'
import { HeritagePanel } from './HeritagePanel.tsx'

vi.mock('../../storage/printedCards.ts', () => ({ usePrintedCards: vi.fn(), cardImageKey: (code: number) => `card:${code}` }))

// Testi inventati: la scelta usa la posizione del privilegio, indipendentemente dall'origine.
const card = (name: string, code: number): PrintedCard => ({ code, kind: 'ancestry', name, title: name, description: '', text: '', page: 1, rect: { x: 0, y: 0, w: 1, h: 1 }, features: [{ name: `Primo di ${name}`, text: `Testo superiore di ${name}` }, { name: `Secondo di ${name}`, text: `Testo inferiore di ${name}` }] })
const cards = [...ANCESTRIES, 'Origine inventata'].map(card)
const base = () => {
  const pc = { ...newPc(), id: 'pc-mixed', coreRules: 'manual' as const }
  const heritage = heritageOf(pc)
  return { ...pc, ancestry: 'Retaggio di prova', heritage: { ...heritage, ancestry: composeAncestry(heritage.ancestry, { mode: 'mixed', ancestries: ['Umano', 'Elfo', 'Origine inventata'], firstFrom: 'Umano', secondFrom: 'Elfo' }, cards) } }
}
const Live = () => { const pc = useStore((s) => s.pcs[0]); return <HeritagePanel pc={pc} /> }

beforeEach(() => {
  useStore.getState().resetAll()
  vi.mocked(usePrintedCards).mockReturnValue({ cards, index: null, loading: false })
  useStore.setState({ pcs: [base()] })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('mostra nomi e provenienze dei due privilegi, senza ridurre il retaggio a due origini', async () => {
  const user = userEvent.setup()
  render(<Live />)
  const first = screen.getByRole('combobox', { name: '1° privilegio scelto' })
  const second = screen.getByRole('combobox', { name: '2° privilegio scelto' })
  expect((first as HTMLSelectElement).selectedOptions[0].textContent).toBe('Primo di Umano · Umano · superiore')
  expect((second as HTMLSelectElement).selectedOptions[0].textContent).toBe('Secondo di Elfo · Elfo · inferiore')
  await user.selectOptions(second, JSON.stringify(['Origine inventata', 1]))
  expect(useStore.getState().pcs[0].heritage?.ancestry.features.map((f) => [f.name, f.source])).toEqual([['Primo di Umano', 'Umano'], ['Secondo di Origine inventata', 'Origine inventata']])
  expect(useStore.getState().pcs[0].heritage?.ancestry.ancestries).toHaveLength(3)
})

it('sceglie due superiori o due inferiori e scambia i privilegi mantenendo gli indici nella carta', async () => {
  const user = userEvent.setup()
  render(<Live />)
  const first = screen.getByRole('combobox', { name: '1° privilegio scelto' })
  const second = screen.getByRole('combobox', { name: '2° privilegio scelto' })
  await user.selectOptions(second, JSON.stringify(['Elfo', 0]))
  expect(useStore.getState().pcs[0].heritage?.ancestry).toMatchObject({ firstFrom: 'Umano', secondFrom: 'Elfo', featureIndices: [0, 0] })
  await user.selectOptions(first, JSON.stringify(['Umano', 1]))
  await user.selectOptions(second, JSON.stringify(['Elfo', 1]))
  expect(useStore.getState().pcs[0].heritage?.ancestry.features.map((f) => f.name)).toEqual(['Secondo di Umano', 'Secondo di Elfo'])
  await user.click(screen.getByRole('button', { name: 'Scambia i privilegi' }))
  expect(useStore.getState().pcs[0].heritage?.ancestry.features.map((f) => f.name)).toEqual(['Secondo di Elfo', 'Secondo di Umano'])
  expect(useStore.getState().pcs[0].heritage?.ancestry.featureIndices).toEqual([1, 1])
  expect(useStore.getState().pcs[0].ancestry).toBe('Retaggio di prova')
})

it.each(ANCESTRIES)('la scelta dei privilegi funziona anche con %s', async (ancestry) => {
  const other = ancestry === 'Umano' ? 'Elfo' : 'Umano'
  const pc = base(), heritage = pc.heritage!
  useStore.setState({ pcs: [{ ...pc, heritage: { ...heritage, ancestry: composeAncestry(heritage.ancestry, { ancestries: [ancestry, other], firstFrom: ancestry, secondFrom: other }, cards) } }] })
  const user = userEvent.setup()
  render(<Live />)
  await user.selectOptions(screen.getByRole('combobox', { name: '1° privilegio scelto' }), JSON.stringify([ancestry, 1]))
  expect(useStore.getState().pcs[0].heritage?.ancestry.features.map((f) => [f.name, f.source])).toEqual([[`Secondo di ${ancestry}`, ancestry], [`Secondo di ${other}`, other]])
})

it('senza carte mantiene la possibilità di scegliere le provenienze e scrivere i privilegi', async () => {
  vi.mocked(usePrintedCards).mockReturnValue({ cards: [], index: null, loading: false })
  const user = userEvent.setup()
  render(<Live />)
  await user.selectOptions(screen.getByRole('combobox', { name: '2° privilegio scelto' }), JSON.stringify(['Origine inventata', 1]))
  expect(useStore.getState().pcs[0].heritage?.ancestry).toMatchObject({ firstFrom: 'Umano', secondFrom: 'Origine inventata' })
  expect(screen.getAllByPlaceholderText('Nome del privilegio')).toHaveLength(3)
})

it('il Mutaforma conserva il vincolo di cambiare i privilegi durante un riposo', () => {
  const pc = base()
  useStore.setState({ pcs: [{ ...pc, hf: { transformation: 'shapeshifter' } } as PC] })
  render(<Live />)
  const first = screen.getByRole('combobox', { name: '1° privilegio scelto' }) as HTMLSelectElement
  expect(first.closest('fieldset')?.disabled).toBe(true)
})

it('ammette entrambi i privilegi di una stessa origine e impedisce di scegliere due volte lo stesso privilegio', async () => {
  const user = userEvent.setup()
  render(<Live />)
  const second = screen.getByRole('combobox', { name: '2° privilegio scelto' }) as HTMLSelectElement
  expect([...second.options].find((option) => option.value === JSON.stringify(['Umano', 0]))?.disabled).toBe(true)
  await user.selectOptions(second, JSON.stringify(['Umano', 1]))
  expect(useStore.getState().pcs[0].heritage?.ancestry).toMatchObject({ firstFrom: 'Umano', secondFrom: 'Umano', featureIndices: [0, 1] })
  expect(useStore.getState().pcs[0].heritage?.ancestry.features.map((f) => f.name)).toEqual(['Primo di Umano', 'Secondo di Umano'])
})

it('il Mutaforma distingue le due scelte anche quando entrambe sono superiori', async () => {
  const pc = base(), h = pc.heritage!
  useStore.setState({ pcs: [{ ...pc, heritage: { ...h, ancestry: composeAncestry(h.ancestry, { featureIndices: [0, 0] }, cards) }, hf: { transformation: 'shapeshifter' } }] })
  const user = userEvent.setup()
  render(<Live />)
  await user.click(screen.getByRole('button', { name: 'Registra il privilegio di Mutaforma…' }))
  await screen.findByRole('dialog', { name: 'Mutaforma · prima Maschera' })
  const choice = screen.getByRole('combobox', { name: 'Privilegio della Maschera' }) as HTMLSelectElement
  await user.selectOptions(choice, '1')
  expect(choice.selectedOptions[0].textContent).toBe('2° privilegio (superiore) · Primo di Elfo')
  await user.click(screen.getByRole('button', { name: 'Registra Maschera iniziale' }))
  const configured = useStore.getState().pcs[0]
  expect(hasAncestryFeature(configured, 'Elfo', 0)).toBe(true)
  expect(hasAncestryFeature(configured, 'Umano', 0)).toBe(false)
})
