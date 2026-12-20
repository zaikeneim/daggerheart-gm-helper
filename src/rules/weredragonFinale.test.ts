import { expect, it } from 'vitest'
import { emptyCampaign } from './campaign.ts'
import { emptyWeredragon, resolveWeredragon, weredragonFeatureProblem, type WeredragonRequest } from './weredragon.ts'
import { resolveAdversaryAction } from './adversaryActions.ts'
import { applyEvolution, resetAdversaryScene } from './adversaryPools.ts'
import type { AdversaryInstance, Campaign, Combat } from '../types.ts'

const enemy = (id: string): AdversaryInstance => ({ id, label: id, template: { id: 'invented', name: 'Inventato', tier: 1, type: 'Solo', hp: 6, stress: 4, difficulty: 10, major: 8, severe: 16, atk: 1, attackName: 'Attacco', range: 'Melee', damage: 'd6', damageType: 'phy', experiences: [], features: [], motives: '', description: '', source: 'custom' }, hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' })
const combat = (): Combat => ({ id: 'combat', name: 'Inventato', adversaries: [enemy('boss')], environment: null, startedAt: 1 })
const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }, weredragon: { ...emptyWeredragon(), scene: { id: 'scene', combatId: 'combat', bossIds: ['boss'], allyHope: 1, allyReady: true, appearance: 2, rewarded: ['p'] } } })
const request = (patch: Partial<Extract<WeredragonRequest, { kind: 'finale' }>> = {}): WeredragonRequest => ({ kind: 'finale', active: true, confirmed: true, secret: true, ally: true, defensive: true, offensive: true, reason: '', ...patch })

it('finale richiede tutte le rivelazioni e Forlorne sola, senza modifiche parziali', () => {
  for (const patch of [{ secret: false }, { ally: false }, { defensive: false }, { offensive: false }, { confirmed: false }]) expect(resolveWeredragon(campaign(), [], combat(), request(patch)).problem).toBeTruthy()
  const fight = combat(); fight.adversaries.push(enemy('other'))
  expect(resolveWeredragon(campaign(), [], fight, request()).problem).toContain('da sola')
  expect(fight.adversaries[0].weredragonFinale).toBeUndefined()
  fight.adversaries[1].defeated = true
  const result = resolveWeredragon(campaign(), [], fight, request())
  expect(result.combat?.adversaries[0].weredragonFinale).toBe(true)
  expect(result.state?.scene).toEqual(campaign().weredragon!.scene)
  expect(resolveWeredragon({ ...campaign(), weredragon: result.state }, [], result.combat!, request()).problem).toContain('già registrato')
})

it.each(['Nutrirsi di Paure', 'Terrificante', 'Feed on Fear', 'Terrifying'])('caratteristica %s non paga risorse nel finale, anche dopo cambio forma', (name) => {
  const fight = resolveWeredragon(campaign(), [], combat(), request()).combat!
  fight.adversaries[0] = applyEvolution(fight.adversaries[0], { healHp: 0, clearStress: 0, template: { ...enemy('new').template, id: 'new-form' } })
  const before = structuredClone(fight)
  expect(resolveAdversaryAction(fight, 4, 'boss', { mode: 'reaction', featureName: name, fear: 2, stress: 1 }).problem).toContain('non sono disponibili')
  expect(fight).toEqual(before)
  expect(resolveAdversaryAction(fight, 4, 'boss', { mode: 'action', featureName: 'Attacco inventato', stress: 1 }).combat).toBeDefined()
})

it('uscita motivata ripristina solo le caratteristiche; fine scena rimuove il vincolo', () => {
  const fight = resolveWeredragon(campaign(), [], combat(), request()).combat!
  expect(resolveWeredragon(campaign(), [], fight, request({ active: false })).problem).toContain('perché')
  const exited = resolveWeredragon(campaign(), [], fight, request({ active: false, reason: 'Lascia il luogo' })).combat!
  expect(weredragonFeatureProblem(exited.adversaries[0], 'Terrificante')).toBeNull()
  expect(weredragonFeatureProblem(resetAdversaryScene(fight).adversaries[0], 'Terrificante')).toBeNull()
  expect(weredragonFeatureProblem({ ...enemy('copy'), weredragonFinale: false }, 'Terrificante')).toBeNull()
})
