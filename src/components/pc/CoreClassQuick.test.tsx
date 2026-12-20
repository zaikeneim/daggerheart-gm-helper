// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useStore, newPc } from '../../store/useStore.ts'
import { CoreClassQuick } from './CoreClassQuick.tsx'
import { PcDamageModal } from '../PcCard.tsx'
import { cleanTableState, sanitizePc } from '../../rules/pcSheet.ts'
import type { PC } from '../../types.ts'

vi.mock('../../rules/dice.ts', async (original) => ({ ...await original<typeof import('../../rules/dice.ts')>(), rollDie: () => 4 }))
const initial = (): PC[] => [
  { ...newPc(), id: 'b', name: 'Bardo inventato', classId: 'bard', subclass: 'Oratore', level: 5 },
  { ...newPc(), id: 's', name: 'Consacrato inventato', classId: 'seraph', subclass: 'Emissario Divino', spellcastTrait: 'strength', traits: { ...newPc().traits, strength: 2 } },
  { ...newPc(), id: 'a', name: 'Alleato inventato', classId: 'warrior', stressMarked: 6 },
]
function Live({ id }: { id: string }) { const pc = useStore((s) => s.pcs.find((p) => p.id === id)!); return <CoreClassQuick pc={pc} /> }
const pc = (id: string) => useStore.getState().pcs.find((p) => p.id === id)!
beforeEach(() => { useStore.getState().resetAll(); useStore.setState({ pcs: initial() }) })
afterEach(cleanup)

it('assegna e spende A Raccolta sul destinatario giusto, poi scade alla nuova sessione', async () => {
  const user = userEvent.setup()
  render(<><section aria-label="Bardo"><Live id="b" /></section><section aria-label="Alleato"><Live id="a" /></section></>)
  await user.click(screen.getByRole('button', { name: 'Chiamata A Raccolta…' }))
  await user.click(screen.getByRole('button', { name: 'Assegna i dadi' }))
  expect(pc('a').classState?.rallyDice?.[0].sides).toBe(8)
  await user.click(within(screen.getByRole('region', { name: 'Alleato' })).getByRole('button', { name: 'A Raccolta → Stress…' }))
  await user.type(screen.getByLabelText('Valore tirato al tavolo (vuoto = tira nell’app)'), '4')
  await user.click(screen.getByRole('button', { name: 'Spendi il dado e rimuovi Stress' }))
  expect(pc('a').stressMarked).toBe(2)
  expect(pc('a').classState?.rallyDice).toHaveLength(0)
  expect(pc('b').classState?.rallyDice).toHaveLength(1)
  cleanup()
  useStore.getState().newSession()
  expect(pc('b').classState?.rallyDice).toHaveLength(0)
  expect(pc('b').resources?.[0].current).toBe(1)
})

it('la scelta di Preghiera in un danno non consuma nulla se si annulla', async () => {
  const user = userEvent.setup(), close = vi.fn()
  useStore.getState().actPcClass('s', { kind: 'prayerInit' })
  render(<PcDamageModal pc={pc('a')} onClose={close} initialAmount={8} />)
  await user.click(screen.getByText('Dadi Preghiera disponibili'))
  await user.selectOptions(screen.getByLabelText('Consacrato che offre Preghiera'), 's')
  await user.click(screen.getByRole('checkbox', { name: 'Dado 1: 4' }))
  await user.click(screen.getByRole('button', { name: 'Annulla' }))
  expect(close).toHaveBeenCalledTimes(1)
  expect(pc('s').classState?.prayerDice).toHaveLength(2)
  expect(pc('a').hpMarked).toBe(0)
})

it('confermare il danno spende soltanto i dadi selezionati e applica la riduzione', async () => {
  const user = userEvent.setup()
  useStore.getState().actPcClass('s', { kind: 'prayerInit' })
  render(<PcDamageModal pc={pc('a')} onClose={() => undefined} initialAmount={8} />)
  await user.click(screen.getByText('Dadi Preghiera disponibili'))
  await user.selectOptions(screen.getByLabelText('Consacrato che offre Preghiera'), 's')
  await user.click(screen.getByRole('checkbox', { name: 'Dado 1: 4' }))
  await user.click(screen.getByRole('checkbox', { name: /Segna una Casella Armatura/ }))
  await user.click(screen.getByRole('button', { name: /^Applica$/ }))
  expect(pc('s').classState?.prayerDice).toHaveLength(1)
  expect(pc('a').hpMarked).toBe(1)
})

it('Inarrestabile riduce soltanto i danni fisici', async () => {
  const user = userEvent.setup()
  useStore.getState().updatePc('a', { classId: 'guardian', subclass: 'Valoroso' })
  useStore.getState().actPcClass('a', { kind: 'unstoppable' })
  render(<PcDamageModal pc={pc('a')} onClose={() => undefined} initialAmount={3} />)
  await user.click(screen.getByRole('checkbox', { name: /Segna una Casella Armatura/ }))
  await user.click(screen.getByRole('button', { name: /^Applica$/ }))
  expect(pc('a').hpMarked).toBe(0)
  cleanup()
  render(<PcDamageModal pc={pc('a')} onClose={() => undefined} initialAmount={3} />)
  await user.selectOptions(screen.getByLabelText('Tipo di danno'), 'mag')
  await user.click(screen.getByRole('checkbox', { name: /Segna una Casella Armatura/ }))
  await user.click(screen.getByRole('button', { name: /^Applica$/ }))
  expect(pc('a').hpMarked).toBe(1)
})

it('la copia pulita azzera i dadi e l’import rifiuta quantità e valori impossibili', () => {
  const p = { ...pc('s'), classState: { prayerDice: [{ id: 'v', value: 4 }, { id: 'f', value: 200 }], rallyDice: [{ id: 'r', fromId: 'b', sides: 6 as const }], unstoppable: { value: 200, sides: 4 as const } } }
  expect((sanitizePc(p) as PC).classState).toMatchObject({ prayerDice: [{ id: 'v', value: 4 }], unstoppable: null })
  expect(cleanTableState(p).classState).toMatchObject({ prayerDice: [], rallyDice: [], unstoppable: null })
})
