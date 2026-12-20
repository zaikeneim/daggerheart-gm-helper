import { afterEach, expect, it } from 'vitest'
import { useStore, initialData } from './useStore.ts'
import { blankAdversary } from './factories.ts'
import { commitAdversaryAction } from './adversaryActions.ts'

afterEach(() => useStore.setState({ ...initialData }))

it('conserva il bonus dello scontro e paga costi, attivazione e diario in un solo aggiornamento', () => {
  useStore.setState({ ...initialData, fear: 4 })
  useStore.getState().startCombat('Scontro inventato', [{ template: blankAdversary(), count: 1 }], null, 2)
  const id = useStore.getState().combat!.adversaries[0].id
  expect(useStore.getState().combat?.damageBoost).toBe(2)
  const versions: number[] = [], unsubscribe = useStore.subscribe((s) => versions.push(s.fear))
  commitAdversaryAction(id, { mode: 'action', fear: 1 })
  unsubscribe()
  expect(versions).toEqual([3])
  expect(useStore.getState().combat!.adversaries[0]).toMatchObject({ acted: true, activations: 1 })
  expect(useStore.getState().log[0].data).toEqual({ fear: -1 })
  const before = useStore.getState()
  expect(commitAdversaryAction(id, { mode: 'action', fear: 1 }).problem).toMatch(/Limite/)
  expect(useStore.getState()).toBe(before)
})

it('nuovo turno conserva Lento e compatibilità con avvii precedenti senza bonus', () => {
  useStore.setState({ ...initialData })
  const template = { ...blankAdversary(), slow: true }
  useStore.getState().startCombat('Inventato', [{ template, count: 1 }], null)
  const id = useStore.getState().combat!.adversaries[0].id
  expect(useStore.getState().combat!.damageBoost).toBeUndefined()
  commitAdversaryAction(id, { mode: 'spotlight' })
  useStore.getState().newGmTurn()
  expect(useStore.getState().combat!.adversaries[0]).toMatchObject({ slowReady: true, activations: 0 })
})
