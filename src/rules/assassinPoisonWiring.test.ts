import { expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { availableAttackMoments, type AttackMomentContext } from './attackMoments.ts'
import { rollDamage, rollDuality } from './dice.ts'
import { resetAdversaryScene } from './adversaryPools.ts'
import { resolveEnemyExperience } from './combatReactions.ts'

const pc = (): PC => ({ ...newPc(), id: 'p', classId: 'assassin', subclass: 'Gilda degli Avvelenatori', hf: { toxins: 3 } })
const fight = (): Combat => ({ id: 'c', name: 'Prova originale', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Guardia inventata', template: { ...blankAdversary(), hp: 5, stress: 3, experiences: [{ name: 'Addestramento inventato', bonus: 2 }] }, hpMarked: 0, stressMarked: 0, defeated: false, acted: false, tokens: 0, conditions: [], notes: '' }] })
const context = (): AttackMomentContext => ({ id: 'attack', ownerId: 'p', combatId: 'c', targetId: 'a', roll: rollDuality({ modifier: 2, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 3 } }), damage: rollDamage('d6+2', false, () => 0)!, magic: false, weaponId: 'w', weaponDice: 1, used: [] })

it('offre la risoluzione dei veleni dopo il colpo con arma dell’Avvelenatore', () => {
  expect(availableAttackMoments(pc(), context()).some((choice) => String(choice.id) === 'assassin-poison')).toBe(true)
})
it('fine scena rimuove Seme e Spina ma non Marchio, Viticcio o altre fonti', () => {
  const c = fight()
  c.adversaries[0].marks = [{ kind: 'blighted', pcId: 'p' }, { kind: 'reactionPoison', pcId: 'p' }, { kind: 'attackPoison', pcId: 'p' }, { kind: 'markedForDeath', pcId: 'p' }]
  c.adversaries[0].effects = [{ id: 'other', name: 'Causa inventata', source: 'GM', conditions: ['restrained'] }]
  const out = resetAdversaryScene(c).adversaries[0]
  expect(out.marks?.map((m) => m.kind)).toEqual(['attackPoison', 'markedForDeath'])
  expect(out.effects).toEqual(c.adversaries[0].effects)
  expect(c.adversaries[0].marks).toHaveLength(4)
})
it('Spina impone due d20 e tiene il minore nella reazione con Esperienza, non somma ATT', () => {
  const c = fight(); c.adversaries[0].marks = [{ kind: 'reactionPoison', pcId: 'p' }]
  c.adversaries[0].template.atk = 99
  const rng = vi.fn().mockReturnValueOnce(0.9).mockReturnValueOnce(0.1)
  const out = resolveEnemyExperience([pc()], c, 4, { eventId: 'e', enemyId: 'a', experienceIndex: 0, purpose: 'reaction', confirmed: true, difficulty: 10 }, rng)
  expect(out.roll).toMatchObject({ total: 5, modifier: 2, success: false })
  expect(rng).toHaveBeenCalledTimes(2); expect(out.fear).toBe(3)
  expect(out.combat?.adversaries[0].acted).toBe(false)
})
