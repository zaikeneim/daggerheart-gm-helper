import { expect, it } from 'vitest'
import type { PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { domainMechanicFor, safeDomainMechanic, activeDomainMechanic } from './domainMechanics.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { sanitizePc } from './pcSheet.ts'

const card: PcDomainCard['card'] = { id: 'invented', name: 'Terrorizzare', domain: 'Dread', level: 3, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione originale inventata.' }
const owned: PcDomainCard = { id: 'owned', card, inLoadout: true, exhausted: false, tokens: 2 }
const mechanic = 'dread-terrify' as const
const hero = (): PC => ({ ...newPc(), domainCards: [{ ...owned }] })

it('Terrorizzare riconosce identità IT/EN, dominio, livello e tipo verificati', () => {
  expect(domainMechanicFor(card)).toBe(mechanic)
  expect(domainMechanicFor({ ...card, name: ' TERRORIZZARE ', domain: ' Terrore ' })).toBe(mechanic)
  expect(safeDomainMechanic({ ...card, name: 'Terrify' }, mechanic)).toBe(mechanic)
  for (const patch of [{ name: 'Terrorizzare altro' }, { domain: 'Codex' }, { level: 1 }, { type: 'Ability' }]) expect(safeDomainMechanic({ ...card, ...patch }, mechanic)).toBeUndefined()
  expect(safeDomainMechanic(card, 'dread-voice-of-terror')).toBeUndefined()
})

it('opt-in richiede conferma, sostituisce solo l’uso generico scelto e non paga risorse', () => {
  const pc = hero(); pc.domainCards = [{ ...owned, exhausted: true, usage: { max: 1, used: 1, refresh: 'rest', hopeCost: 1, stressCost: 1, armorCost: 0 } }, { ...owned, id: 'copy' }]
  expect(moveDomainCard(pc, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: false }).pc).toBeUndefined()
  const next = moveDomainCard(pc, { kind: 'mechanic', cardId: 'owned', enabled: true, confirmed: true }).pc!
  expect(next.domainCards[0]).toMatchObject({ mechanic, exhausted: false, tokens: 2 })
  expect(next.domainCards[0].usage).toBeUndefined(); expect(next.domainCards[1]).toEqual(pc.domainCards[1])
  expect({ ...next, domainCards: [] }).toEqual({ ...pc, domainCards: [] })
})

it('l’import conserva solo opt-in compatibili e non attiva una carta riconosciuta', () => {
  const pc = hero()
  expect((sanitizePc(pc) as PC).domainCards[0].mechanic).toBeUndefined()
  expect((sanitizePc({ ...pc, domainCards: [{ ...owned, mechanic }] }) as PC).domainCards[0].mechanic).toBe(mechanic)
  for (const patch of [{ card: { ...card, level: 2 } }, { mechanic: 'unknown' }, { usage: { max: 1, used: 0, refresh: 'rest', hopeCost: 0, stressCost: 0, armorCost: 0 } }]) expect((sanitizePc({ ...pc, domainCards: [{ ...owned, mechanic, ...patch }] }) as PC).domainCards[0].mechanic).toBeUndefined()
})

it('riserva, ritiro permanente e disattivazione escludono l’automatismo senza ricariche', () => {
  const pc = { ...hero(), domainCards: [{ ...owned, mechanic }] }
  for (const patch of [{ inLoadout: false }, { permanentVault: true }, { mechanic: undefined }]) expect(activeDomainMechanic({ ...pc, domainCards: [{ ...owned, mechanic, ...patch }] }, mechanic)).toBeUndefined()
  const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: false, confirmed: true }).pc!
  expect(next.domainCards[0]).toEqual({ ...owned, mechanic: undefined })
  expect({ ...next, domainCards: [] }).toEqual({ ...pc, domainCards: [] })
})
