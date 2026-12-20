import { expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { availableAttackMoments } from './attackMoments.ts'
import { rollDamage, rollDuality } from './dice.ts'

const pc = (): PC => ({ ...newPc(), id: 'p', classId: 'brawler', subclass: 'Artista Marziale', subclassStage: 'specialization', multiclass: { classId: 'sorcerer', subclass: 'Potere Primordiale', spellcastTrait: 'instinct' } })
const ctx = () => ({ id: 'hit', ownerId: 'p', roll: rollDuality({ modifier: 3, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope: 10, fear: 2 } }), damage: rollDamage('2d20+3', false, () => 0)!, magic: true, damageType: 'mag', weaponDice: 0, used: [], primalEligible: false })

it('Cannone non è un incantesimo o un’arma magica per Manipolare, pur infliggendo danni magici', () => {
  expect(availableAttackMoments(pc(), ctx()).filter((c) => c.id.startsWith('primal-'))).toEqual([])
})
it('il contesto precedente di un’arma magica conserva le scelte del Primordiale', () => {
  const { primalEligible: _flag, ...context } = ctx()
  expect(availableAttackMoments(pc(), { ...context, weaponId: 'magic-weapon' }).filter((c) => c.id.startsWith('primal-'))).toHaveLength(2)
})
it('escludere Manipolare non converte il danno magico in fisico né esclude Infusione', () => {
  const owner: PC = { ...pc(), classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'mastery', multiclass: undefined, classState: { infused: true } }
  const choices = availableAttackMoments(owner, ctx()).map((c) => c.id)
  expect(choices).toContain('infused-damage'); expect(choices).not.toContain('primal-double'); expect(ctx().damageType).toBe('mag')
})
