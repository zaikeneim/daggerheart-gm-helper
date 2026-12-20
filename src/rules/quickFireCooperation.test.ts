import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { prepareCooperation, type CooperativeActor } from './cooperation.ts'
import type { PC, Weapon } from '../types.ts'

const weapon = (id: string, category: 'primary' | 'secondary'): Weapon => ({ id, name: id, category, tier: 1, trait: 'agility', range: 'Close', damage: 'd6', damageType: 'phy', burden: 1, feature: '', source: 'custom' })
const hero = (id: string, hope = 6): PC => ({ ...newPc(), id, name: id, hope, primaryWeapon: weapon(`${id}-main`, 'primary'), secondaryWeapon: weapon(`${id}-off`, 'secondary') })
const actor = (id: string, quick = true): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, table: { hope: 8, fear: 3 }, ...(quick ? { quickFire: { primaryId: `${id}-main`, secondaryId: `${id}-off` } } : {}) })
const campaign = () => ({ ...emptyCampaign(), frame: { id: 'colossus-of-the-drylands' } as never })

it('Combinato somma Tiro Rapido ai costi dell’iniziatore, senza pubblicare pagamenti nella preparazione', () => {
  const pcs = [hero('a'), hero('b')], before = structuredClone(pcs)
  const draft = prepareCooperation(pcs, { mode: 'tag', actors: [actor('a'), actor('b')], difficulty: 11, confirmed: true }, undefined, campaign()).draft!
  expect(draft.pcs.map((p) => p.hope)).toEqual([1, 4])
  expect(draft.costs.filter((note) => note.includes('Tiro Rapido'))).toHaveLength(2)
  expect(pcs).toEqual(before)
})

it('Speranza del risultato non finanzia il costo; il partner incapace blocca ogni dado', () => {
  const rng = vi.fn(() => 0.5), pcs = [hero('a', 4), hero('b')]
  expect(prepareCooperation(pcs, { mode: 'tag', actors: [actor('a'), actor('b')], difficulty: 11, confirmed: true }, rng, campaign()).problem).toContain('Speranza')
  expect(rng).not.toHaveBeenCalled()
  pcs[0].hope = 6; pcs[1].hope = 1
  expect(prepareCooperation(pcs, { mode: 'tag', actors: [actor('a'), actor('b')], difficulty: 11, confirmed: true }, rng, campaign()).problem).toContain('Speranze')
  expect(rng).not.toHaveBeenCalled()
})

it.each(['help', 'group'] as const)('%s esclude il dado Aiuto o la reazione del gregario', (mode) => {
  const rng = vi.fn(() => 0.5)
  expect(prepareCooperation([hero('a'), hero('b')], { mode, actors: [actor('a', false), actor('b')], difficulty: 11, confirmed: true }, rng, campaign()).problem).toContain('Tiro Rapido')
  expect(rng).not.toHaveBeenCalled()
})

it('cambio di arma rifiuta la dichiarazione precedente prima dei dadi', () => {
  const rng = vi.fn(() => 0.5), pcs = [hero('a'), hero('b')]
  pcs[0].primaryWeapon = weapon('changed', 'primary')
  expect(prepareCooperation(pcs, { mode: 'tag', actors: [actor('a'), actor('b', false)], difficulty: 11, confirmed: true }, rng, campaign()).problem).toBeTruthy()
  expect(rng).not.toHaveBeenCalled()
})
