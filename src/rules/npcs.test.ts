import { describe, expect, it } from 'vitest'
import { NPC_FEATURE_IDEAS } from '../data/npcs.ts'
import { activateFeature, dieLabel, newFeature, newNpc, restoreNpc, stepDown } from './npcs.ts'

describe('caratteristiche dei PNG', () => {
  it('il dado d’uso cala fino a esaurirsi', () => {
    expect([12, 10, 8, 6, 4].map(stepDown)).toEqual([10, 8, 6, 4, 0])
    let f = newFeature('f', { ...NPC_FEATURE_IDEAS[0], dieMax: 6 })
    const first = activateFeature(f, () => 0.99)!
    expect(first.roll).toBe(6)
    f = first.feature
    expect(f.die).toBe(4)
    f = activateFeature(f, () => 0)!.feature
    expect(dieLabel(f)).toBe('esaurita')
    expect(activateFeature(f)).toBeNull()
  })

  it('senza dado non si esaurisce; il riposo lungo ripristina', () => {
    const free = newFeature('g')
    expect(activateFeature(free)).toEqual({ roll: null, feature: free })
    const npc = { ...newNpc('n', 'Ida'), features: [{ ...newFeature('h', NPC_FEATURE_IDEAS[1]), die: 0 }] }
    expect(restoreNpc(npc).features[0].die).toBe(8)
  })
})
