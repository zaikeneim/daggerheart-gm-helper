import { expect, it, vi } from 'vitest'
import { blankAdversary } from '../store/factories.ts'
import { newPc } from '../store/core.ts'
import type { AdversaryInstance, Combat } from '../types.ts'
import { prepareAdversaryAttack } from './adversaryAttack.ts'
const enemy = (): AdversaryInstance => ({ id: 'a', label: 'Nemico originale', template: { ...blankAdversary(), atk: 0 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' })
const fight = (a: AdversaryInstance): Combat => ({ id: 'c', name: 'Originale', startedAt: 0, gmActivations: 0, environment: null, adversaries: [a] })
const request = { mode: 'action' as const, targets: ['p'], advantage: 0 as const, experienceIndex: -1, damage: 'd6', confirmedTargets: true, shadowBlight: true }
it('Prosciugato col d12 non crea critici e i dadi extra al totale non fanno parte dell’intervallo', () => {
  const p = { ...newPc(), id: 'p', evasionBonus: 30 }, a = enemy()
  a.marks = [{ kind: 'drained' }]
  expect(prepareAdversaryAttack(fight(a), [p], 4, 'a', { ...request, tableRolls: [12] }).roll?.crit).toBe(false)
  const extra = enemy(); extra.template.atkDice = '2d4'
  const r = prepareAdversaryAttack(fight(extra), [p], 4, 'a', { ...request, tableRolls: [10] }, () => 0.99)
  expect(r.roll).toMatchObject({ total: 18, kept: 10, crit: false })
})
it('un dado fuori facce non paga Riflettori o Paura e non tira', () => {
  const p = { ...newPc(), id: 'p' }, c = fight(enemy()), rng = vi.fn()
  expect(prepareAdversaryAttack(c, [p], 4, 'a', { ...request, tableRolls: [21], fear: 2 }, rng).combat).toBeUndefined()
  expect(c.gmActivations).toBe(0); expect(rng).not.toHaveBeenCalled()
})
