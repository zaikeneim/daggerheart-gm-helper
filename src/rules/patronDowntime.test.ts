import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { applyDowntimeMoves } from './downtime.ts'
it('il Warlock secondario può rendere Tributo usando il tratto da incantatore registrato', () => {
  const pc = { ...newPc(), id: 'w', classId: 'wizard' as const, spellcastTrait: 'knowledge' as const, multiclass: { classId: 'warlock' as const, subclass: "Patto dell'Infinito", spellcastTrait: 'presence' as const, originalSpellcastTrait: 'knowledge' as const }, traits: { ...newPc().traits, knowledge: 2, presence: 1 }, hf: { favor: 2 } }
  const rng = vi.fn()
  const result = applyDowntimeMoves([pc], ['w'], { w: [{ key: 'tribute' }] }, 'short', {}, rng)
  expect(result.problem).toBeUndefined(); expect(result.pcs?.[0].hf?.favor).toBe(4)
  expect(rng).not.toHaveBeenCalled()
})
it('Favore non rappresentabile blocca il riposo prima di tirare o assegnare altri benefici', () => {
  for (const favor of [NaN, Infinity, -1, Number.MAX_SAFE_INTEGER]) {
    const pc = { ...newPc(), id: 'w', classId: 'warlock' as const, spellcastTrait: 'presence' as const, traits: { ...newPc().traits, presence: 2 }, hf: { favor } }, rng = vi.fn()
    const result = applyDowntimeMoves([pc], ['w'], { w: [{ key: 'wounds' }, { key: 'tribute' }] }, 'short', {}, rng)
    expect(result.pcs).toBeUndefined(); expect(result.problem).toContain('Favore'); expect(rng).not.toHaveBeenCalled()
  }
})
