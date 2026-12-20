import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { applyDowntimeMoves } from './downtime.ts'
it('due Tributi vengono preventivati insieme prima di qualsiasi recupero', () => {
  const p = { ...newPc(), id: 'p', classId: 'warlock' as const, spellcastTrait: 'presence' as const, traits: { ...newPc().traits, presence: 2 }, hf: { favor: Number.MAX_SAFE_INTEGER - 2 } }, rng = vi.fn()
  const choices = { p: [{ key: 'tribute' as const }, { key: 'tribute' as const }] }
  expect(applyDowntimeMoves([p], ['p'], choices, 'short', {}, rng).problem).toContain('Favore')
  const valid = { ...p, hf: { favor: Number.MAX_SAFE_INTEGER - 4 } }
  expect(applyDowntimeMoves([valid], ['p'], choices, 'short', {}, rng).pcs?.[0].hf?.favor).toBe(Number.MAX_SAFE_INTEGER)
  expect(rng).not.toHaveBeenCalled()
})
