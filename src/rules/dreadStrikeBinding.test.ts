import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { safeDomainMechanic } from './domainMechanics.ts'

const card = { id: 'invented', name: 'Colpo Crudele', domain: 'Dread', level: 5, type: 'Spell' as const, recallCost: 2, source: 'import' as const, text: 'Descrizione originale di prova.' }
it('Colpo Crudele ha un collegamento proprio, non quello delle soglie di Carni Innaturali', () => {
  const p = { ...newPc(), domainCards: [{ id: 'o', card, inLoadout: true, tokens: 0, exhausted: false }] }
  const out = moveDomainCard(p, { kind: 'mechanic', cardId: 'o', enabled: true, confirmed: true })
  expect(out.pc?.domainCards[0].mechanic).toBe('dread-cruel-strike')
})
it('il collegamento della nuova carta sopravvive alla validazione, ma non una fonte differente', () => {
  expect(safeDomainMechanic(card, 'dread-cruel-strike')).toBe('dread-cruel-strike')
  expect(safeDomainMechanic({ ...card, level: 8 }, 'dread-cruel-strike')).toBeUndefined()
  expect(safeDomainMechanic(card, 'dread-unnatural-flesh')).toBeUndefined()
})
