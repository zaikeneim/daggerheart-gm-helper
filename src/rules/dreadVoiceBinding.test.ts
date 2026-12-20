import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcDomainCard } from '../types.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { activeDomainMechanic, domainMechanicFor, safeDomainMechanic } from './domainMechanics.ts'
import { sanitizePc } from './pcSheet.ts'

// Metadati identificativi verificati; descrizione originale di prova.
const card: PcDomainCard['card'] = { id: 'invented-voice', name: 'Voce del Terrore', domain: 'Dread', level: 1, type: 'Spell', recallCost: 0, source: 'import', text: 'Descrizione originale di prova.' }
const owned: PcDomainCard = { id: 'voice-owned', card, inLoadout: true, exhausted: false, tokens: 3 }
const mechanic = 'dread-voice-of-terror' as const
const hero = (): PC => ({ ...newPc(), id: 'voice-owner', hope: 4, stressMarked: 2, domainCards: [{ ...owned }] })

it('riconosce soltanto l’identità italiana verificata di Voce del Terrore', () => {
  expect(domainMechanicFor(card)).toBe(mechanic)
  expect(domainMechanicFor({ ...card, name: ' VOCE  DEL TERRORE ', domain: ' Terrore ' })).toBe(mechanic)
  for (const patch of [{ name: 'Voice of Terror' }, { name: 'Voce del Terrore diversa' }, { domain: 'Codex' }, { level: 2 }, { type: 'Ability' }, { name: 1 }, { domain: 1 }]) {
    expect(domainMechanicFor({ ...card, ...patch })).toBeUndefined()
    expect(safeDomainMechanic({ ...card, ...patch }, mechanic)).toBeUndefined()
  }
  expect(safeDomainMechanic(card, 'dread-cruel-strike')).toBeUndefined()
  expect(safeDomainMechanic(card, 'dread-unnatural-flesh')).toBeUndefined()
})

it('richiede opt-in confermato per la singola carta e sostituisce soltanto il suo uso generico', () => {
  const pc = hero()
  pc.domainCards = [{ ...owned, exhausted: true, usage: { max: 2, used: 2, refresh: 'rest', hopeCost: 2, stressCost: 1, armorCost: 0 } }, { ...owned, id: 'second-copy' }]
  expect(activeDomainMechanic(pc, mechanic)).toBeUndefined()
  expect(moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: false }).pc).toBeUndefined()
  const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
  expect(next.domainCards[0]).toMatchObject({ mechanic, exhausted: false, tokens: 3 })
  expect(next.domainCards[0].usage).toBeUndefined()
  expect(next.domainCards[1]).toEqual(pc.domainCards[1])
  expect({ ...next, domainCards: [] }).toEqual({ ...pc, domainCards: [] })
  expect(activeDomainMechanic(next, mechanic)?.id).toBe(owned.id)
})

it('riserva, ritiro permanente e uso generico escludono il collegamento attivo', () => {
  const pc = hero()
  for (const patch of [{ inLoadout: false }, { permanentVault: true }, { usage: { max: 1, used: 0, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }]) {
    expect(activeDomainMechanic({ ...pc, domainCards: [{ ...owned, mechanic, ...patch }] }, mechanic)).toBeUndefined()
  }
  expect(moveDomainCard({ ...pc, domainCards: [{ ...owned, permanentVault: true }] }, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc).toBeUndefined()
})

it('disattivare non ricarica risorse, segnalini o limiti generici', () => {
  const pc = { ...hero(), domainCards: [{ ...owned, mechanic }] }
  const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: false, confirmed: true }).pc!
  expect(next.domainCards[0]).toEqual({ ...pc.domainCards[0], mechanic: undefined })
  expect({ ...next, domainCards: [] }).toEqual({ ...pc, domainCards: [] })
  expect(activeDomainMechanic(next, mechanic)).toBeUndefined()
})

it('import conserva soltanto l’opt-in compatibile e non lo deduce da identità o testo', () => {
  const pc = hero()
  expect((sanitizePc(pc) as PC).domainCards[0].mechanic).toBeUndefined()
  expect((sanitizePc({ ...pc, domainCards: [{ ...owned, mechanic }] }) as PC).domainCards[0].mechanic).toBe(mechanic)
  for (const change of [{ card: { ...card, level: 2 } }, { mechanic: 'dread-cruel-strike' }, { usage: { max: 1, used: 0, refresh: 'rest', hopeCost: 0, stressCost: 0, armorCost: 0 } }]) {
    expect((sanitizePc({ ...pc, domainCards: [{ ...owned, mechanic, ...change }] }) as PC).domainCards[0].mechanic).toBeUndefined()
  }
})
