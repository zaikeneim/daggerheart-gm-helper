// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { newPc, useStore } from '../store/useStore.ts'
import { SHINING_PENDING } from './armorCostEvents.ts'
import { spendPcCosts } from './effects.ts'
import { applyHfArmor } from './hfEquipment.ts'

const armor = (feature: string) => ({ id: 'a', name: 'Giaco di prova', source: 'custom' as const, tier: 1 as const, baseMajor: 5, baseSevere: 11, baseScore: 3, feature: `${feature}: Testo di prova.` })
beforeEach(() => useStore.getState().resetAll())

it('Divina accompagna costo e segno manuale, senza premiare correzioni della scheda', () => {
  const pc = { ...newPc(), id: 'p', hope: 1, armor: armor('Divina'), armorMarked: 0 }
  expect(spendPcCosts(pc, { hope: 1, armor: 2 }, 3).pc).toMatchObject({ armorMarked: 2, hope: 2 })
  useStore.setState({ pcs: [pc] })
  useStore.getState().markPc('p', 'armor', 2)
  expect(useStore.getState().pcs[0]).toMatchObject({ armorMarked: 2, hope: 3 })
  useStore.getState().updatePc('p', { armorMarked: 3 })
  expect(useStore.getState().pcs[0].hope).toBe(3)
})

it('Risplendente conserva la scelta dal costo al comando e non consuma altra Speranza', () => {
  const pc = { ...newPc(), id: 'p', hope: 3, armor: armor('Risplendente'), armorMarked: 2 }
  const paid = spendPcCosts(pc, { hope: 1 }, 3).pc!
  expect(paid).toMatchObject({ hope: 2, armorMarked: 2 })
  expect(paid.resources?.find((r) => r.id === SHINING_PENDING)?.current).toBe(1)
  const used = applyHfArmor(paid, { kind: 'shining', eventId: 'spesa', confirmed: true, hopeSpent: 1 }).pc!
  expect(used).toMatchObject({ hope: 2, armorMarked: 1 })
  expect(used.resources?.some((r) => r.id === SHINING_PENDING)).toBe(false)
  expect(applyHfArmor(used, { kind: 'shining', eventId: 'altra-spesa', confirmed: true, hopeSpent: 1 }).problem).toBeTruthy()
})
