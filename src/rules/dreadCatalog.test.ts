import { expect, it } from 'vitest'
import { DREAD_ADVANCED_CARDS, advancedDomainMechanicFor } from './dreadCatalog.ts'
import { activeDomainMechanic, domainMechanicFor, safeDomainMechanic } from './domainMechanics.ts'
import { newPc } from '../store/core.ts'
import type { DomainCard, PcDomainCard } from '../types.ts'

it.each(Object.entries(DREAD_ADVANCED_CARDS))('%s richiede nome, dominio, livello e tipo; nessuna adesione implicita', (key, known) => {
  const card: DomainCard = { id: 'c', name: known.name, domain: 'Terrore', level: known.level, type: known.type, recallCost: known.recall, text: 'Testo inventato', source: 'custom' }
  const binding = domainMechanicFor(card)!
  expect(binding).toBe(key)
  expect(safeDomainMechanic(card, key)).toBe(key)
  expect(advancedDomainMechanicFor({ ...card, domain: 'custom' })).toBeUndefined()
  const legacyAbility = key === 'dread-savor-anguish' || key === 'dread-invoke-torment'
  expect(advancedDomainMechanicFor({ ...card, type: known.type === 'Spell' ? 'Ability' : 'Spell' })).toBe(legacyAbility ? key : undefined)
  expect(advancedDomainMechanicFor({ ...card, level: 0 })).toBeUndefined()
  const owned: PcDomainCard = { id: 'owned', card, inLoadout: true, exhausted: false, tokens: 0 }
  const pc = { ...newPc(), domainCards: [owned] }
  expect(activeDomainMechanic(pc, binding)).toBeUndefined()
  expect(activeDomainMechanic({ ...pc, domainCards: [{ ...owned, mechanic: binding }] }, binding)?.id).toBe('owned')
  expect(activeDomainMechanic({ ...pc, domainCards: [{ ...owned, mechanic: binding, inLoadout: false }] }, binding)).toBeUndefined()
})
