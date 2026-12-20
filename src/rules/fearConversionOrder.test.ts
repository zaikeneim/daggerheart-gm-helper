import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { rollDuality } from './dice.ts'
import { finishTacticRoll, NO_TACTICS } from './tacticRoll.ts'

it('la conversione conserva dadi, fallimento e totale, senza inventare un critico', () => {
  const input = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 30, table: { hope: 3, fear: 9 } })
  const out = finishTacticRoll(newPc(), NO_TACTICS, null, input, 'r', false, undefined, true)
  expect(out.roll).toMatchObject({ hope: 3, fear: 9, total: 12, success: false, crit: false, withHope: true, outcome: 'failHope' })
  expect(out.hopeConverted).toBe(true)
})
it('la conversione viene dopo il possibile rilancio Focus', () => {
  const p = { ...newPc(), classId: 'ranger' as const, classState: { rangerFocus: { targetId: 'a', label: 'Inventato' } } }
  const combat = { id: 'c', name: 'Inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Inventato', template: blankAdversary(), hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] }
  const input = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 30, table: { hope: 8, fear: 2 } })
  const out = finishTacticRoll(p, { ...NO_TACTICS, targetId: 'a', focusRetry: true, retryValues: [1, 12] }, combat, input, 'r', false, undefined, true)
  expect(out).toMatchObject({ retried: true, hopeConverted: true, roll: { hope: 1, fear: 12, withHope: true, total: 13, success: false } })
})
it('Sterminatore sostituisce il premio del tiro convertito con il proprio dado', () => {
  const p = { ...newPc(), classId: 'warrior' as const, subclass: 'Chiamata dello Sterminatore', proficiency: 2 }
  const input = rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 2, fear: 10 } })
  const out = finishTacticRoll(p, { ...NO_TACTICS, storeSlayer: true }, null, input, 'r', false, undefined, true)
  expect(out).toMatchObject({ hopeConverted: true, replaceHope: true, pc: { classState: { slayerDice: 1, slayerRewardId: 'r' } } })
})
