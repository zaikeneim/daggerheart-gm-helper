import { expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { activateDreadState, dreadStateActive } from './dreadStates.ts'
import { prepareCooperation, settleCooperation, type CooperationRequest } from './cooperation.ts'

it('Avatar paga prima del Combinato e delle Esperienze; l’esito non finanzia il costo', () => {
  const p: PC = { ...newPc(), id: 'p', hope: 3, classId: 'wizard', domainCards: [{ id: 'avatar', card: { id: 'raw', name: 'Avatar del Terrore', domain: 'Terrore', level: 10, type: 'Spell', recallCost: 2, text: 'Descrizione inventata', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0, mechanic: 'dread-dread-avatar' }] }
  const avatar = activateDreadState([p], [p], p.id, 'dread-dread-avatar', { confirmed: true, fear: 3 }).pcs![0], q = { ...newPc(), id: 'q', hope: 4 }
  const request: CooperationRequest = { mode: 'tag', confirmed: true, difficulty: 5, actors: ['p', 'q'].map((id) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 2 } })) }
  const rng = vi.fn(() => 0)
  expect(prepareCooperation([avatar, q], request, rng).problem).toContain('Speranza')
  expect(rng).not.toHaveBeenCalled()
  const rich = { ...avatar, hope: 4 }, draft = prepareCooperation([rich, q], request, rng).draft!
  expect(draft.pcs[0].hope).toBe(0); expect(rich.hope).toBe(4)
  const settled = settleCooperation(draft, [rich, q], 0, rng).pcs!
  const help: CooperationRequest = { ...request, mode: 'help', actors: request.actors.map((a) => ({ ...a, helpValue: 3 })) }
  const second = prepareCooperation(settled, help, rng).draft!
  expect(second.pcs[0].hope).toBe(0); expect(dreadStateActive(second.pcs[0], 'dread-dread-avatar')).toBe(true)
  const noHope = prepareCooperation([{ ...second.pcs[0], hope: 0 }, second.pcs[1]], help, rng).draft!
  expect(dreadStateActive(noHope.pcs[0], 'dread-dread-avatar')).toBe(false)
})
