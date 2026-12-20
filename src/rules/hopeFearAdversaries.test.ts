import { expect, it } from 'vitest'
import type { Combat } from '../types.ts'
import { blankAdversary } from '../store/factories.ts'
import { resolveAdversaryAction, resetGmTurn } from './adversaryActions.ts'
import { resetAdversaryScene, resolvePoolMove } from './adversaryPools.ts'
import { useStore } from '../store/useStore.ts'
const fight = (): Combat => ({ id: 'c', name: 'Inventato', environment: null, startedAt: 0, pools: [{ id: 'pool', name: 'Risonanza inventata', value: 2, memberIds: ['a', 'b'] }], adversaries: ['a', 'b', 'd'].map((id) => ({ id, label: id, template: { ...blankAdversary(), id: 't', hp: 6, stress: 3 }, hpMarked: 2, stressMarked: 1, defeated: false, acted: false, tokens: 7, conditions: [], notes: '' })) })

it('gettoni condivisi, Paura e Stress pagati insieme, senza usare quelli del singolo', () => {
  const c = fight()
  const done = resolveAdversaryAction(c, 2, 'a', { mode: 'reaction', poolId: 'pool', poolCost: 2, fear: 1, stress: 1, confirmed: true })
  expect(done.combat?.pools?.[0].value).toBe(0)
  expect(done.fear).toBe(1)
  expect(done.combat?.adversaries[0]).toMatchObject({ tokens: 7, stressMarked: 2 })
  expect(resolveAdversaryAction(done.combat!, 2, 'b', { mode: 'reaction', poolId: 'pool', poolCost: 1, confirmed: true }).combat).toBeUndefined()
  expect(c.pools?.[0].value).toBe(2)
})
it('accumulo estraneo, costo invalido o Paura insufficiente non mutano nulla', () => {
  for (const [id, poolCost, fear] of [['d', 1, 2], ['a', -1, 2], ['a', 3, 2], ['a', 1, 0]] as const) {
    expect(resolveAdversaryAction(fight(), fear, id, { mode: 'reaction', poolId: 'pool', poolCost, fear: 1, confirmed: true }).combat).toBeUndefined()
  }
})
it('Evoluzione recupera e cambia la sola istanza, non ripetibile nel turno seguente', () => {
  const c = fight(), template = { ...c.adversaries[0].template, id: 'seconda', name: 'Seconda forma inventata', atk: 5, damage: '2d8+3' }
  const request = { mode: 'reaction' as const, confirmed: true, evolution: { healHp: 2, clearStress: 1, template } }
  const done = resolveAdversaryAction(c, 2, 'a', request)
  expect(done.combat?.adversaries[0]).toMatchObject({ hpMarked: 0, stressMarked: 0, evolutionUsed: true, template: { atk: 5, damage: '2d8+3' } })
  expect(c.adversaries[0].template.atk).not.toBe(5)
  expect(resolveAdversaryAction(resetGmTurn(done.combat!), 2, 'a', request).combat).toBeUndefined()
})
it('nomi univoci, partecipanti reali e contatori mai negativi', () => {
  const c = fight()
  expect(resolvePoolMove(c, { kind: 'create', id: 'x', name: 'risonánza inventata', memberIds: ['a'] }).combat).toBeUndefined()
  expect(resolvePoolMove(c, { kind: 'create', id: 'x', name: 'Nuova', memberIds: ['missing'] }).combat).toBeUndefined()
  expect(resolvePoolMove(c, { kind: 'adjust', id: 'pool', delta: -3 }).combat).toBeUndefined()
  expect(resolvePoolMove(c, { kind: 'remove', id: 'pool', confirmed: false }).combat).toBeUndefined()
  expect(resolvePoolMove(c, { kind: 'create', id: 'x', name: 'Nuova', memberIds: ['a', 'b'] }).combat?.pools?.[1]).toMatchObject({ value: 0 })
})
it('evoluzione dopo la sconfitta solo con innesco confermato; costo insufficiente non cura', () => {
  const c = fight(); c.adversaries[0] = { ...c.adversaries[0], hpMarked: 6, defeated: true }
  const request = { mode: 'reaction' as const, confirmed: true, evolution: { healHp: 3, clearStress: 1 }, fear: 1 }
  expect(resolveAdversaryAction(c, 0, 'a', request).combat).toBeUndefined()
  expect(resolveAdversaryAction(c, 2, 'a', { ...request, confirmed: false }).combat).toBeUndefined()
  const done = resolveAdversaryAction(c, 2, 'a', request)
  expect(done.combat?.adversaries[0]).toMatchObject({ hpMarked: 3, defeated: false, evolutionUsed: true })
})
it('errori della nuova forma non pagano; nomi Evoluzione non aggirano il limite', () => {
  const c = fight(); c.adversaries[0].template.features = [{ kind: 'Reaction', name: 'Risveglio (Evoluzione)', text: 'Condizione inventata.' }]
  expect(resolveAdversaryAction(c, 2, 'a', { mode: 'reaction', featureName: 'Risveglio (Evoluzione)', fear: 1 }).combat).toBeUndefined()
  expect(resolveAdversaryAction(c, 2, 'a', { mode: 'reaction', confirmed: true, fear: 1, evolution: { healHp: -1, clearStress: 0 } }).combat).toBeUndefined()
  expect(resolveAdversaryAction(c, 2, 'a', { mode: 'reaction', confirmed: true, fear: 1, evolution: { healHp: 0, clearStress: 0, attack: { atk: 2, damage: 'no', damageType: 'phy', range: 'Melee' } } }).combat).toBeUndefined()
  expect(resolveAdversaryAction(c, 2, 'a', { mode: 'spotlight', confirmed: true, evolution: { healHp: 1, clearStress: 0 } }).combat).toBeUndefined()
})
it('fine scena svuota accumuli e ricarica Evoluzione, non ripristina arbitrariamente il vecchio modello', () => {
  const c = fight(); c.adversaries[0].evolutionUsed = true
  expect(resetAdversaryScene(c)).toMatchObject({ pools: [{ value: 0 }], adversaries: [{ evolutionUsed: false }, {}, {}] })
  useStore.setState({ combat: c })
  useStore.getState().endScene()
  expect(useStore.getState().combat?.pools?.[0].value).toBe(0)
  expect(useStore.getState().combat?.adversaries[0]).toMatchObject({ evolutionUsed: false, tokens: 7, template: c.adversaries[0].template })
  useStore.setState({ combat: null })
})
