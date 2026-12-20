import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC } from '../types.ts'
import { corePower } from './corePowers.ts'
import { effectiveDifficulty } from './hopeFear.ts'
import { resolveEnemyExperience } from './combatReactions.ts'

const bard = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'b', name: 'Bardo inventato', classId: 'bard', hope: 3, ...patch })
const combat = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Avversario inventato', template: { ...blankAdversary(), id: 't', difficulty: 14, experiences: [{ name: 'Vigilante inventato', bonus: 2 }] }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] })
const use = { powerId: 'bard-hope', enemyId: 'a', confirmed: true }

it('Sceneggiata paga 3 Speranze e modifica soltanto la Difficoltà effettiva dell’istanza', () => {
  const p = bard(), c = combat(), result = corePower([p], 'b', use, Math.random, c)
  expect(result.pcs?.[0].hope).toBe(0)
  expect(effectiveDifficulty(result.combat!.adversaries[0])).toBe(12)
  expect(result.combat!.adversaries[0].template.difficulty).toBe(14)
  expect(c.adversaries[0].effects).toBeUndefined()
  expect(p.hope).toBe(3)
})
it('annullamento, Paura al posto di Speranza e avversario assente non spendono nulla', () => {
  const rng = vi.fn()
  expect(corePower([bard()], 'b', { ...use, confirmed: false }, rng, combat()).pcs).toBeUndefined()
  expect(corePower([bard({ hope: 2 })], 'b', use, rng, combat()).pcs).toBeUndefined()
  expect(corePower([bard()], 'b', { ...use, enemyId: 'missing' }, rng, combat()).pcs).toBeUndefined()
  expect(corePower([bard({ classId: 'warrior', multiclass: { classId: 'bard', subclass: 'Oratore', spellcastTrait: 'presence' } })], 'b', use, rng, combat()).pcs).toBeUndefined()
  expect(rng).not.toHaveBeenCalled()
})
it('due Bardi: Distratto non si cumula con sé stesso; togliere una fonte conserva l’altra e Vulnerabile', () => {
  const p = bard(), other = bard({ id: 'd', name: 'Altro inventato' })
  const first = corePower([p, other], 'b', use, Math.random, combat())
  const second = corePower(first.pcs!, 'd', use, Math.random, first.combat)
  const a = { ...second.combat!.adversaries[0], conditions: ['vulnerable' as const] }
  expect(a.effects).toHaveLength(2); expect(effectiveDifficulty(a)).toBe(12)
  expect(effectiveDifficulty({ ...a, effects: a.effects!.slice(1) })).toBe(12)
  expect(effectiveDifficulty({ ...a, effects: [] })).toBe(14)
  expect(a.conditions).toEqual(['vulnerable'])
})
it('l’Esperienza su una richiesta usa la Difficoltà effettiva, senza mutare quella del modello', () => {
  const c = corePower([bard()], 'b', use, Math.random, combat()).combat!
  const result = resolveEnemyExperience([bard()], c, 4, { eventId: 'request', purpose: 'difficulty', enemyId: 'a', experienceIndex: 0, confirmed: true, pcId: 'b', trait: 'agility', publicReason: 'Prova inventata', modifier: 0 })
  expect(result.problem).toBeUndefined()
  expect(result.request?.difficulty).toBe(14)
  expect(c.adversaries[0].template.difficulty).toBe(14)
})
