import { expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcDomainCard } from '../types.ts'
import { moveDomainCard } from './domainCardMoves.ts'
import { activeDomainMechanic, domainMechanicFor, safeDomainMechanic } from './domainMechanics.ts'
import { sanitizePc } from './pcSheet.ts'
import { applyPcEvent } from './effects.ts'

const card: PcDomainCard['card'] = { id: 'invented-trauma', name: 'Trauma Condiviso', domain: 'Dread', level: 3, type: 'Spell', recallCost: 1, source: 'import', text: 'Descrizione originale di prova.' }
const owned: PcDomainCard = { id: 'trauma', card, inLoadout: true, exhausted: false, tokens: 3 }
const mechanic = 'dread-shared-trauma' as const
const hero = (): PC => ({ ...newPc(), id: 'owner', domainCards: [{ ...owned }] })

it('riconosce le identità IT/EN verificate di Trauma Condiviso', () => {
  expect(domainMechanicFor(card)).toBe(mechanic)
  expect(domainMechanicFor({ ...card, name: ' TRAUMA  CONDIVISO ', domain: ' Terrore ' })).toBe(mechanic)
  expect(domainMechanicFor({ ...card, name: 'Shared Trauma' })).toBe(mechanic)
  expect(safeDomainMechanic({ ...card, name: 'Shared Trauma' }, mechanic)).toBe(mechanic)
  for (const patch of [{ name: 'Trauma Condiviso diverso' }, { domain: 'Codex' }, { level: 2 }, { type: 'Ability' }, { name: 1 }, { domain: 1 }]) {
    expect(domainMechanicFor({ ...card, ...patch })).toBeUndefined()
    expect(safeDomainMechanic({ ...card, ...patch }, mechanic)).toBeUndefined()
  }
  expect(safeDomainMechanic(card, 'dread-voice-of-terror')).toBeUndefined()
})

it('l’opt-in confermato sostituisce il solo uso generico senza toccare risorse del possessore', () => {
  const pc = hero()
  pc.resources = [{ id: 'dread:shared-trauma:use', name: 'Trauma Condiviso', source: 'Carta dominio', max: 1, current: 0, refresh: 'rest' }]
  pc.domainCards[0] = { ...owned, exhausted: true, usage: { max: 2, used: 2, refresh: 'rest', hopeCost: 2, stressCost: 1, armorCost: 0 } }
  expect(moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: false }).pc).toBeUndefined()
  const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
  expect(next.domainCards[0]).toMatchObject({ mechanic, exhausted: false, tokens: 3 })
  expect(next.domainCards[0].usage).toBeUndefined()
  expect(next.resources).toBe(pc.resources)
  expect(activeDomainMechanic(next, mechanic)?.id).toBe(owned.id)
})

it('riserva, ritiro e uso generico escludono il collegamento; il pagamento generico resta bloccato', () => {
  const pc = hero()
  for (const patch of [{ inLoadout: false }, { permanentVault: true }, { usage: { max: 1, used: 0, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }]) expect(activeDomainMechanic({ ...pc, domainCards: [{ ...owned, mechanic, ...patch }] }, mechanic)).toBeUndefined()
  const active = { ...pc, domainCards: [{ ...owned, mechanic }] }
  expect(moveDomainCard(active, { kind: 'use', cardId: owned.id }).pc).toBeUndefined()
  expect(moveDomainCard(active, { kind: 'resetUsage', cardId: owned.id, confirmed: true }).pc).toBeUndefined()
})

it('import conserva il binding valido senza ricavarlo dal testo e respinge identità o regole incompatibili', () => {
  const pc = hero()
  expect((sanitizePc(pc) as PC).domainCards[0].mechanic).toBeUndefined()
  expect((sanitizePc({ ...pc, domainCards: [{ ...owned, mechanic }] }) as PC).domainCards[0].mechanic).toBe(mechanic)
  for (const patch of [{ card: { ...card, level: 4 } }, { mechanic: 'dread-voice-of-terror' }, { usage: { max: 1, used: 0, refresh: 'rest', hopeCost: 0, stressCost: 0, armorCost: 0 } }]) expect((sanitizePc({ ...pc, domainCards: [{ ...owned, mechanic, ...patch }] }) as PC).domainCards[0].mechanic).toBeUndefined()
})

it('attivare Trauma conserva il consumo generico anche se il contatore dedicato non esiste ancora', () => {
  for (const patch of [{ exhausted: true }, { usage: { max: 2, used: 1, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }]) {
    const pc = hero(); pc.domainCards[0] = { ...owned, ...patch }
    const before = structuredClone(pc)
    const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
    expect(next.resources?.find((r) => r.id === 'dread:shared-trauma:use')).toMatchObject({ max: 1, current: 0, refresh: 'rest' })
    expect(next.domainCards[0]).toMatchObject({ mechanic, exhausted: false })
    expect(next.domainCards[0].usage).toBeUndefined()
    expect(pc).toEqual(before)
  }
})

it('un uso generico dopo la ricarica consuma nuovamente la riserva quando si riattiva Trauma', () => {
  const pc = hero()
  pc.resources = [{ id: 'dread:shared-trauma:use', name: 'Trauma Condiviso', source: 'Carta dominio', max: 1, current: 1, refresh: 'rest' }]
  pc.domainCards[0] = { ...owned, exhausted: true }
  const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
  expect(next.resources?.[0].current).toBe(0)
  expect(pc.resources[0].current).toBe(1)
})

it('non cancella il consumo generico quando non può conservarlo nella riserva dedicata', () => {
  const pc = hero()
  pc.resources = Array.from({ length: 100 }, (_, i) => ({ id: `manual-${i}`, name: 'Prova', source: 'GM', max: 1, current: 1, refresh: 'manual' as const }))
  pc.domainCards[0] = { ...owned, exhausted: true }
  const before = structuredClone(pc)
  const out = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true })
  expect(out.pc).toBeUndefined()
  expect(out.problem).toBeTruthy()
  expect(pc).toEqual(before)
})

it('attivare una copia inutilizzata conserva il consumo generico delle altre copie verificate', () => {
  for (const patch of [{ exhausted: true }, { usage: { max: 1, used: 1, refresh: 'rest' as const, hopeCost: 0, stressCost: 0, armorCost: 0 } }]) {
    const pc = hero()
    pc.domainCards.push({ ...owned, id: 'other-copy', inLoadout: false, ...patch })
    const next = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
    expect(next.resources?.find((r) => r.id === 'dread:shared-trauma:use')?.current).toBe(0)
    expect(next.domainCards[1]).toEqual({ ...pc.domainCards[1], exhausted: false, ...(pc.domainCards[1].usage ? { usage: { ...pc.domainCards[1].usage, used: 0 } } : {}) })
    expect(pc.domainCards[1]).toMatchObject(patch)
  }
})

it('le annotazioni migrate non consumano nuovamente la ricarica dopo un riposo breve', () => {
  for (const patch of [{ exhausted: true }, { usage: { max: 2, used: 1, refresh: 'longRest' as const, hopeCost: 2, stressCost: 1, armorCost: 0 } }]) {
    const pc = hero()
    pc.domainCards.push({ ...owned, id: 'other-copy', inLoadout: false, ...patch })
    const adopted = moveDomainCard(pc, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
    const rested = applyPcEvent(adopted, 'shortRest')
    const off = moveDomainCard(rested, { kind: 'mechanic', cardId: owned.id, enabled: false, confirmed: true }).pc!
    const next = moveDomainCard(off, { kind: 'mechanic', cardId: owned.id, enabled: true, confirmed: true }).pc!
    expect(next.resources?.find((r) => r.id === 'dread:shared-trauma:use')?.current).toBe(1)
    expect(next.domainCards[1]).toEqual(adopted.domainCards[1])
    if (patch.usage) expect(next.domainCards[1].usage).toEqual({ ...patch.usage, used: 0 })
  }
})
