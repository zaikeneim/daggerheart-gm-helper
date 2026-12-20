import { describe, expect, it, vi } from 'vitest'
import type { Campaign, Combat, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { prepareOpportunity, resolveOpportunity, rollOpportunityDamage, type OpportunityRequest } from './combatReactions.ts'

const campaign = (id = 'imp-frame-l-era-di-umbra'): Campaign => ({ ...emptyCampaign(), frame: { id, name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const weapon: Weapon = { id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Strength', range: 'Melee', damage: 'd6', damageType: 'phy', burden: 1, feature: '' }
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Guerriero inventato', classId: 'warrior', primaryWeapon: weapon, scars: 3, hope: 3, stressMarked: 2, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), id: 't', type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 6 }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, acted: false, defeated: false, notes: '' }] })
const request = (patch: Partial<OpportunityRequest> = {}): OpportunityRequest => ({ eventId: 'event', pcId: 'p', enemyId: 'a', trait: 'knowledge', modifier: 0, advantage: 0, disadvantage: 0, confirmed: true, table: { hope: 8, fear: 7 }, ...patch })

describe('Cicatrici Umbra nell’Attacco di Opportunità', () => {
  it('aggiunge il bonus alla base una volta, prima delle soglie, senza premi ordinari', () => {
    const pcs = [hero()], c = fight(), frame = campaign(), before = structuredClone([pcs, c, frame])
    const draft = prepareOpportunity(pcs, c, request(), undefined, frame).draft!
    expect(draft.umbraScars).toBe(3)
    const result = resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 4, resistance: 'none' }, frame)
    expect(result.combat?.adversaries[0].hpMarked).toBe(2)
    expect(result.note).toContain('7 danni'); expect(result.note).toContain('+3 dalle Cicatrici incluso')
    expect(result.pcs).toEqual(pcs); expect([pcs, c, frame]).toEqual(before)
    expect(resolveOpportunity(result.pcs!, result.combat!, draft, { benefits: ['damage'], damage: 4, resistance: 'none' }, frame).problem).toContain('già')
  })
  it('resistenza dimezza anche le Cicatrici; immunità annulla il totale', () => {
    const pcs = [hero()], c = fight(), frame = campaign(), draft = prepareOpportunity(pcs, c, request(), undefined, frame).draft!
    const resistant = resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 8, resistance: 'resistant' }, frame)
    expect(resistant.combat?.adversaries[0].hpMarked).toBe(2)
    expect(resistant.note).toContain('6 danni')
    expect(resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 8, resistance: 'immune' }, frame).combat?.adversaries[0].hpMarked).toBe(0)
  })
  it('un critico conserva due effetti senza massimo critico né accumulo sui rilanci della base', () => {
    const pcs = [hero()], c = fight(), frame = campaign(), draft = prepareOpportunity(pcs, c, request({ table: { hope: 6, fear: 6 } }), undefined, frame).draft!
    const base = rollOpportunityDamage(draft, () => 0)!
    expect(base.bonusFromCrit).toBe(0); expect(rollOpportunityDamage(draft, () => 0)).toEqual(base)
    expect(draft.umbraScars).toBe(3)
    const result = resolveOpportunity(pcs, c, draft, { benefits: ['damage', 'stop'], damage: 4, resistance: 'none' }, frame)
    expect(result.combat?.adversaries[0].hpMarked).toBe(2); expect(result.pcs).toEqual(pcs)
  })
  it('fermare o seguire non infligge danni dalle Cicatrici', () => {
    const pcs = [hero()], c = fight(), frame = campaign(), draft = prepareOpportunity(pcs, c, request(), undefined, frame).draft!
    for (const benefit of ['stop', 'follow'] as const) {
      const result = resolveOpportunity(pcs, c, draft, { benefits: [benefit], resistance: 'none' }, frame)
      expect(result.combat?.adversaries[0].hpMarked).toBe(0); expect(result.note).not.toContain('Cicatrici')
    }
  })
  it('altro modello e zero Cicatrici conservano il danno ordinario', () => {
    for (const [pc, frame] of [[hero(), campaign('other')], [hero({ scars: 0 }), campaign('the-age-of-umbra')]] as const) {
      const pcs = [pc], c = fight(), draft = prepareOpportunity(pcs, c, request(), undefined, frame).draft!
      expect(draft.umbraScars).toBe(0)
      expect(resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 4, resistance: 'none' }, frame).combat?.adversaries[0].hpMarked).toBe(1)
    }
  })
  it('Cicatrici non valide bloccano prima dei dadi; senza arma resta possibile fermare', () => {
    const rng = vi.fn(() => 0.5), c = fight(), frame = campaign()
    for (const scars of [-1, 1.5, 7, NaN]) expect(prepareOpportunity([hero({ scars })], c, request({ table: undefined }), rng, frame).problem).toContain('Cicatrici')
    expect(rng).not.toHaveBeenCalled()
    const pcs = [hero({ primaryWeapon: null })], draft = prepareOpportunity(pcs, c, request(), rng, frame).draft!
    expect(draft.damage).toBeNull(); expect(draft.umbraScars).toBe(0)
    expect(resolveOpportunity(pcs, c, draft, { benefits: ['stop'], resistance: 'none' }, frame).combat).toBeDefined()
  })
  it('cambio del modello, del PG o contesto omesso invalida il risultato preparato', () => {
    const pcs = [hero()], c = fight(), frame = campaign(), draft = prepareOpportunity(pcs, c, request(), undefined, frame).draft!
    const resolution = { benefits: ['damage'] as const, damage: 4, resistance: 'none' as const }
    for (const changed of [campaign('other'), undefined]) expect(resolveOpportunity(pcs, c, draft, { ...resolution, benefits: [...resolution.benefits] }, changed).problem).toContain('cambiata')
    expect(resolveOpportunity([hero({ scars: 2 })], c, draft, { ...resolution, benefits: [...resolution.benefits] }, frame).problem).toContain('cambiata')
  })
  it('il totale con Cicatrici determina i gregari aggiuntivi, senza un bonus per ciascun gregario', () => {
    const pcs = [hero()], c = fight(), frame = campaign()
    c.adversaries[0].template = { ...c.adversaries[0].template, type: 'Minion', hp: 1, minionThreshold: 5 }
    c.adversaries.push({ ...c.adversaries[0], id: 'b' }, { ...c.adversaries[0], id: 'd' })
    const draft = prepareOpportunity(pcs, c, request(), undefined, frame).draft!
    const result = resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 4, resistance: 'none', additionalMinions: ['b'] }, frame)
    expect(result.combat?.adversaries.map((a) => a.defeated)).toEqual([true, true, false])
    expect(resolveOpportunity(pcs, c, draft, { benefits: ['damage'], damage: 4, resistance: 'none', additionalMinions: ['b', 'd'] }, frame).problem).toContain('troppi')
  })
})
