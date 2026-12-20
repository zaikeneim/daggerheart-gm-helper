import { describe, expect, it, vi } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { prepareCooperation, settleCooperation, type CooperativeActor } from './cooperation.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const hero = (id: string, hope = 6): PC => ({ ...newPc(), id, name: id, classId: 'wizard', subclass: '', hope, primaryWeapon: { id: `w${id}`, name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Very Far', damage: 'd8+2', damageType: 'phy', burden: 2, feature: '' } })
const actor = (id: string, selected = true): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, lineOfSightWeaponId: selected ? `w${id}` : undefined, table: { hope: 8, fear: 2, advantageDie: 4 } })

describe('Linea di Tiro nella cooperazione', () => {
  it('il Combinato prepara entrambi i costi e vantaggi, poi applica un solo esito', () => {
    const pcs = [hero('p'), hero('q')], before = structuredClone(pcs), c = campaign()
    const draft = prepareCooperation(pcs, { mode: 'tag', actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, undefined, c).draft!
    expect(draft.pcs.map((p) => p.hope)).toEqual([1, 4]); expect(draft.rolls.every((r) => r.advantageApplied === 4)).toBe(true); expect(pcs).toEqual(before)
    expect(settleCooperation(draft, pcs, 1, undefined, {}, c).pcs?.map((p) => p.hope)).toEqual([2, 5])
  })
  it('costo cumulativo del Combinato e riserva del partner sono controllati prima di tutti i dadi', () => {
    for (const pcs of [[hero('p', 4), hero('q')], [hero('p'), hero('q', 1)]]) {
      const before = structuredClone(pcs), rng = vi.fn()
      expect(prepareCooperation(pcs, { mode: 'tag', actors: [actor('p'), actor('q')], difficulty: 10, confirmed: true }, rng, campaign()).draft).toBeUndefined()
      expect(rng).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
    }
  })
  it('lo svantaggio annulla la fonte senza eliminare il costo, mentre un vantaggio netto richiede il d6 fisico', () => {
    const pcs = [hero('p'), hero('q')], a = actor('p'); a.disadvantage = 1; a.table = { hope: 8, fear: 2 }
    const result = prepareCooperation(pcs, { mode: 'tag', actors: [a, actor('q', false)], difficulty: 10, confirmed: true }, undefined, campaign())
    expect(result.draft?.rolls[0].advantageApplied).toBe(0); expect(result.draft?.pcs[0].hope).toBe(1)
    a.disadvantage = 0
    const rng = vi.fn()
    expect(prepareCooperation(pcs, { mode: 'tag', actors: [a, actor('q', false)], difficulty: 10, confirmed: true }, rng, campaign()).draft).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })
  it('Aiuto e Gruppo accettano solo il vero attacco del leader', () => {
    const pcs = [hero('p'), hero('q')]
    for (const mode of ['help', 'group'] as const) {
      const result = prepareCooperation(pcs, { mode, actors: [actor('p'), { ...actor('q', false), helpValue: 3 }], difficulty: 10, confirmed: true }, undefined, campaign())
      expect(result.draft?.pcs[0].hope).toBe(4)
      expect(prepareCooperation(pcs, { mode, actors: [actor('p', false), actor('q')], difficulty: 10, confirmed: true }, undefined, campaign()).draft).toBeUndefined()
    }
  })
  it('arma cambiata, modello diverso e dichiarazione malformata non attivano il privilegio', () => {
    const pcs = [hero('p'), hero('q')], req = { mode: 'tag' as const, actors: [actor('p'), actor('q', false)], difficulty: 10, confirmed: true }
    expect(prepareCooperation([{ ...pcs[0], primaryWeapon: { ...pcs[0].primaryWeapon!, id: 'other' } }, pcs[1]], req, undefined, campaign()).draft).toBeUndefined()
    expect(prepareCooperation(pcs, req, undefined, emptyCampaign()).draft).toBeUndefined()
    expect(prepareCooperation(pcs, { ...req, actors: [{ ...actor('p'), lineOfSightWeaponId: 4 as unknown as string }, actor('q', false)] }, undefined, campaign()).draft).toBeUndefined()
  })
  it('senza scelta non cambia costi o dadi; una modifica alle schede invalida la bozza selezionata', () => {
    const pcs = [hero('p'), hero('q')], c = campaign(), req = { mode: 'tag' as const, actors: [actor('p', false), actor('q', false)], difficulty: 10, confirmed: true }
    const plain = prepareCooperation(pcs, req, undefined, c).draft!
    expect(plain.pcs.map((p) => p.hope)).toEqual([3, 6]); expect(plain.rolls.every((r) => r.advantageApplied === 0)).toBe(true)
    const selected = prepareCooperation(pcs, { ...req, actors: [actor('p'), actor('q')] }, undefined, c).draft!
    expect(settleCooperation(selected, [{ ...pcs[0], hope: 4 }, pcs[1]], 0, undefined, {}, c).pcs).toBeUndefined()
  })
})
