import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcDomainCard, Weapon } from '../types.ts'
import { CORE_CARDS } from './coreCardRules.ts'
import { resolveCoreCardAction, sanitizeCoreCardState } from './coreCardActions.ts'
import { applyTemporaryConsumable } from './temporaryConsumables.ts'
import { settleRollAftermath } from './rollAftermath.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat } from '../types.ts'
import { effectiveThresholds } from './hopeFear.ts'

// Personaggi e oggetti inventati; carte riconosciute soltanto per identità
const flight: PcDomainCard = { id: 'flight', card: { id: 'raw-flight', name: CORE_CARDS.flight.names[0], domain: CORE_CARDS.flight.domain, level: CORE_CARDS.flight.level, type: CORE_CARDS.flight.type, recallCost: 0, text: '', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 }
const blade: Weapon = { id: 'w', name: 'Lama inventata', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '', source: 'custom' }
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Inventata', level: 5, hope: 6, traits: { agility: 2, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 1 }, primaryWeapon: blade, ...patch })
const withItem = (name: string, patch: Partial<PC> = {}) => hero({ items: [{ id: 'i', kind: 'consumable', name, text: '', quantity: 1 }], ...patch })
const base = { actorId: 'p', eventId: 'roll', reaction: false, trait: 'agility' as const, attack: false, success: undefined }

describe('dopo un tiro registrato', () => {
  it('Olio: il successo compone consumo e Corroso sul bersaglio; errori non consumano', () => {
    const pc = applyTemporaryConsumable(withItem('Olio di Melma Verde'), { itemId: 'i', confirmed: true, weaponId: 'w' }).pc!
    const combat: Combat = { id: 'c', name: 'Prova', environment: null, startedAt: 0, adversaries: [{ id: 'a', label: 'Guardia', template: { ...blankAdversary(), hp: 5, major: 10, severe: 20 }, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: '' }] }
    const request = { ...base, attack: true, success: true, weaponId: 'w', targetId: 'a' }
    const result = settleRollAftermath([pc], request, combat)
    expect(result.problem).toBeUndefined(); expect(result.pcs[0].effects).toEqual([])
    expect(effectiveThresholds(result.combat!.adversaries[0])).toEqual({ major: 8, severe: 18 })
    expect(settleRollAftermath(result.pcs, request, result.combat).combat).toBeUndefined()
    expect(result.combat?.resolvedEventIds).toHaveLength(1)
    expect(settleRollAftermath([pc], { ...request, targetId: 'missing' }, combat)).toMatchObject({ pcs: [pc], problem: expect.any(String) })
    expect(settleRollAftermath([pc], { ...request, success: false }, combat).combat).toBeUndefined()
    expect(settleRollAftermath([pc], { ...request, weaponId: 'other' }, combat).pcs[0].effects).toEqual(pc.effects)
  })
  it('un tiro azione consuma un gettone di Volare una sola volta per evento; una reazione no', () => {
    const flying = resolveCoreCardAction([hero({ domainCards: [flight] })], null, 0, { ownerId: 'p', cardId: 'flight', eventId: 'cast', confirmed: true, kind: 'FlightActivate', success: true }).pcs!
    const tokens = (pcs: PC[]) => sanitizeCoreCardState(pcs[0].coreCards, 'p').ongoing[0]?.tokens
    expect(tokens(flying)).toBe(2)
    const once = settleRollAftermath(flying, base).pcs
    expect(tokens(once)).toBe(1)
    expect(tokens(settleRollAftermath(once, base).pcs)).toBe(1)
    expect(tokens(settleRollAftermath(flying, { ...base, reaction: true }).pcs)).toBe(2)
  })

  it('la Pozione del Viaggiatore vale per un tiro di Agilità e poi scade', () => {
    const drunk = applyTemporaryConsumable(withItem('Pozione del Viaggiatore'), { itemId: 'i', confirmed: true }).pc!
    expect(settleRollAftermath([drunk], { ...base, trait: 'knowledge' }).pcs[0].effects).toEqual(drunk.effects)
    const after = settleRollAftermath([drunk], base)
    expect(after.pcs[0].effects).toEqual([])
    expect(after.notes[0]).toContain('Pozione del Viaggiatore')
  })

  it('Bevanda del Demiurgo e Olio di Melma Verde scadono soltanto con un attacco riuscito con l’arma giusta', () => {
    let pc = applyTemporaryConsumable(withItem('Bevanda del Demiurgo'), { itemId: 'i', confirmed: true }).pc!
    pc = applyTemporaryConsumable({ ...pc, items: [{ id: 'o', kind: 'consumable', name: 'Olio di Melma Verde', text: '', quantity: 1 }] }, { itemId: 'o', confirmed: true, weaponId: 'w' }).pc!
    expect(pc.effects).toHaveLength(2)
    expect(settleRollAftermath([pc], { ...base, attack: true, success: false, weaponId: 'w' }).pcs[0].effects).toHaveLength(2)
    const hit = settleRollAftermath([pc], { ...base, attack: true, success: true, weaponId: 'w' })
    expect(hit.pcs[0].effects).toEqual([])
    expect(hit.notes.join(' ')).toMatch(/1d8.*Corroso/)
    const otherWeapon = settleRollAftermath([pc], { ...base, attack: true, success: true, weaponId: 'other' })
    expect(otherWeapon.pcs[0].effects?.map((e) => e.name)).toEqual(['Olio di Melma Verde'])
  })
})
