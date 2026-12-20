import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { Campaign, PC, PcEffect } from '../types.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { emptyCampaign } from './campaign.ts'
import { newCompanion } from './companion.ts'
import { rollDuality } from './dice.ts'

const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, hope: 2, stressMax: 6, ...patch })
const outcome = (hope = 8, fear = 3) => rollDuality({ modifier: 0, advantage: 0, disadvantage: 0, difficulty: 5, table: { hope, fear } })
const wolf = (id: string, patch: Partial<PC> = {}): PC => hero(id, { stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: true }, ...patch })
const umbra: Campaign = { ...emptyCampaign(), frame: { id: 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } }
const effect = (expires: PcEffect['expires']): PcEffect => ({ id: expires, name: expires, source: 'Inventato', expires, conditions: [] })

describe('esito azione condiviso', () => {
  it('un critico solitario recupera Stress, rispetta il limite Speranza e non modifica le schede di ingresso', () => {
    const actor = hero('a', { scars: 2, hope: 4, stressMarked: 3 }), outsider = hero('b'), rng = vi.fn(() => 0)
    const result = settleActionOutcome([actor, outsider], ['a'], [], outcome(6, 6), rng)
    expect(result.problem).toBeUndefined()
    expect(result.pcs?.[0]).toMatchObject({ hope: 4, stressMarked: 2 })
    expect(result.pcs?.[1]).toBe(outsider)
    expect(actor).toMatchObject({ hope: 4, stressMarked: 3 })
    expect(result.fear).toBe(0)
    expect(rng).not.toHaveBeenCalled()
  })

  it('a Stress pieno il critico del lupo compensa lo Stress senza Furia o trabocco', () => {
    const actor = wolf('a', { stressMarked: 6, hpMarked: 2, scars: 7 }), rng = vi.fn(() => 0)
    const result = settleActionOutcome([actor], ['a'], [], outcome(6, 6), rng, umbra)
    expect(result.problem).toBeUndefined()
    expect(result.pcs?.[0]).toMatchObject({ stressMarked: 6, hpMarked: 2, hf: { wolfForm: true } })
    expect(result.notes).toEqual([])
    expect(rng).not.toHaveBeenCalled()
  })

  it('l’ultimo Stress di un’azione solitaria scatena una sola Furia con le Cicatrici incluse', () => {
    const actor = wolf('a', { scars: 3 }), rng = vi.fn(() => 0)
    const result = settleActionOutcome([actor], ['a'], [], outcome(), rng, umbra)
    expect(result.problem).toBeUndefined()
    expect(result.pcs?.[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
    expect(result.notes).toHaveLength(1)
    expect(result.notes?.[0]).toContain('Furia Ululante: 4 danni fisici')
    expect(result.notes?.[0]).toContain('+3 dalle Cicatrici incluso')
    expect(rng).toHaveBeenCalledTimes(1)
  })

  it('il trabocco all’ultimo PF termina la Forma Bestiale e prepara il legame del compagno', () => {
    const actor = wolf('a', { classId: 'ranger', subclass: 'Ferale', stressMarked: 6, hpMax: 6, hpMarked: 5,
      companion: { ...newCompanion(), upgrades: ['bonded', 'light'] }, hope: 6,
      beastform: { name: 'Inventata', formIds: ['inventata'], tier: 1, kind: 'standard', traitBonuses: {}, evasion: 0, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: false, since: 0 } })
    const result = settleActionOutcome([actor], ['a'], [], outcome(), () => 0)
    expect(result.pcs?.[0]).toMatchObject({ hope: 7, hpMarked: 6, stressMarked: 6, beastform: null, hf: { wolfForm: false }, classState: { companionBond: { used: false } } })
    expect(result.pcs?.[0].classState?.companionBond?.id).toMatch(/^coop-\d+-a$/)
    expect(result.notes?.[1]).toContain('ultimo PF')
    expect(actor.beastform).not.toBeNull()
    expect(actor.classState?.companionBond).toBeUndefined()
  })

  it('convalida anche il secondo attore prima di qualsiasi Furia o mutazione', () => {
    const pcs = [wolf('a', { scars: 2 }), wolf('b', { scars: 7 })], before = structuredClone(pcs), rng = vi.fn(() => 0)
    const result = settleActionOutcome(pcs, ['a', 'b'], [], outcome(), rng, umbra)
    expect(result.problem).toContain('Cicatrici')
    expect(result.pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    expect(pcs).toEqual(before)
  })

  it('le reazioni applicano soltanto il proprio evento Paura, senza Speranza o eventi azione', () => {
    const pcs = [hero('a', { effects: [effect('action'), effect('rollFear')] }), hero('b', { effects: [effect('action'), effect('rollFear')] }), hero('c', { effects: [effect('action'), effect('rollFear')] })]
    const result = settleActionOutcome(pcs, ['a'], [{ id: 'b', roll: outcome(2, 8) }, { id: 'c', roll: outcome() }], outcome())
    expect(result.pcs?.map((p) => p.hope)).toEqual([3, 2, 2])
    expect(result.pcs?.map((p) => p.effects?.map((e) => e.id))).toEqual([['rollFear'], ['action'], ['action', 'rollFear']])
    expect(result.fear).toBe(0)
  })

  it.each([['a'], ['a', 'b']])('con Paura genera una Paura per attore: %j', (...ids) => {
    const pcs = [hero('a'), hero('b'), hero('c')]
    const result = settleActionOutcome(pcs, ids, [{ id: 'c', roll: outcome(2, 8) }], outcome(2, 8))
    expect(result.fear).toBe(ids.length)
    expect(result.pcs?.map((p) => p.hope)).toEqual([2, 2, 2])
  })
})
