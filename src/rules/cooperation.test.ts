import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { applyPcEvent } from './effects.ts'
import { combinedDamage, helpSides, prepareCooperation, settleCooperation, tagCost, tagUses, type CooperativeActor, type CooperationRequest } from './cooperation.ts'

const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Inventato ${id}`, hope: 4, traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, ...patch })
const actor = (id: string, hope = 8, fear = 3): CooperativeActor => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, table: { hope, fear } })
const request = (mode: CooperationRequest['mode'], actors: CooperativeActor[] = [actor('a'), actor('b')]): CooperationRequest => ({ mode, actors, difficulty: 12, confirmed: true })

describe('cooperazione: costi, esito unico e risorse', () => {
  it('Aiuto paga ciascun aiutante e tiene il massimo, non la somma dei dadi', () => {
    const pcs = [hero('a'), hero('b'), hero('c', { classId: 'bard', subclass: 'Oratore', subclassStage: 'mastery' })]
    const req = request('help', [actor('a'), { ...actor('b'), helpValue: 4 }, { ...actor('c'), helpValue: 9 }])
    const draft = prepareCooperation(pcs, req).draft!
    expect(draft.rolls[0]).toMatchObject({ total: 20, advantageApplied: 9, success: true })
    expect(pcs.map((p) => p.hope)).toEqual([4, 4, 4])
    const final = settleCooperation(draft, pcs)
    expect(final.pcs!.map((p) => p.hope)).toEqual([5, 3, 3])
    expect(final.fear).toBe(0)
  })
  it('nessun dado né pagamento parziale con un aiutante senza Speranza', () => {
    const rng = vi.fn(() => 0.5), pcs = [hero('a'), hero('b'), hero('c', { hope: 0 })]
    expect(prepareCooperation(pcs, request('help', [actor('a'), actor('b'), actor('c')]), rng).problem).toMatch(/Speranza/)
    expect(rng).not.toHaveBeenCalled()
    expect(pcs[1].hope).toBe(4)
  })
  it('il dado Aiuto non richiede Dualità fittizi e il bonus aggiorna anche l’esito', () => {
    const result = prepareCooperation([hero('a'), hero('b')], request('help', [actor('a', 3, 8), { ...actor('b'), table: { hope: 0, fear: 0 }, helpValue: 5 }]))
    expect(result.draft?.rolls[0]).toMatchObject({ total: 16, success: true, outcome: 'successFear' })
  })
  it('Eloquente condivide davvero il contatore della sessione con il riposo', () => {
    const bard = hero('b', { classId: 'bard', subclass: 'Oratore', subclassStage: 'specialization', hope: 0 })
    const pcs = [hero('a'), bard], req = request('help', [actor('a'), { ...actor('b'), freeHelp: true, helpValue: 4 }])
    const result = settleCooperation(prepareCooperation(pcs, req).draft!, pcs)
    expect(result.pcs![1]).toMatchObject({ hope: 0, resources: [{ id: 'core:eloquent', current: 0, refresh: 'session' }] })
    expect(prepareCooperation(result.pcs!, req).problem).toMatch(/Eloquente/)
    expect(prepareCooperation(result.pcs!.map((p) => applyPcEvent(p, 'session')), req).draft).toBeDefined()
  })
  it('d8 del Primordiale solo aiutando un incantesimo, d10 dell’Oratore a maestria', () => {
    const p = hero('b', { classId: 'sorcerer', subclass: 'Potere Primordiale', subclassStage: 'specialization' })
    expect(helpSides(p, true)).toBe(8); expect(helpSides(p, false)).toBe(6)
    expect(helpSides({ ...p, multiclass: undefined, subclassStage: 'foundation' }, true)).toBe(6)
    expect(helpSides(hero('c', { classId: 'bard', subclass: 'Oratore', subclassStage: 'mastery' }), true)).toBe(10)
  })
  it.each(['standard', 'evolved', 'hybrid'] as const)('Compagno della forma %s usa d8 solo mentre il privilegio è presente', (kind) => {
    const beastform: NonNullable<PC['beastform']> = { name: 'Forma inventata', formIds: ['inventata'], tier: 1, kind, traitBonuses: {}, evasion: 0, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [{ name: 'Compagno', text: '' }], fragile: false, since: 0 }
    const helper = hero('b', { classId: 'druid', beastform })
    expect(helpSides(helper, false)).toBe(8)
    expect(helpSides(helper, true)).toBe(8)
    expect(helpSides({ ...helper, beastform: { ...beastform, features: [{ name: 'Companion', text: '' }] } }, false)).toBe(8)
    expect(helpSides({ ...helper, beastform: { ...beastform, name: 'Animale Domestico', features: [] } }, false)).toBe(6)
    expect(helpSides({ ...helper, beastform: null }, false)).toBe(6)
    expect(helpSides({ ...helper, classId: 'bard', subclass: 'Oratore', subclassStage: 'mastery' }, false)).toBe(10)
  })
  it('Aiuto della forma con Compagno accetta il d8 e paga soltanto il normale costo dell’aiutante', () => {
    const beastform: NonNullable<PC['beastform']> = { name: 'Forma inventata', formIds: ['inventata'], tier: 1, kind: 'hybrid', traitBonuses: {}, evasion: 0, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [{ name: 'Compagno', text: '' }], fragile: false, since: 0 }
    const pcs = [hero('a'), hero('b', { classId: 'druid', beastform })]
    const req = request('help', [actor('a', 3, 8), { ...actor('b'), helpValue: 8 }])
    const rng = vi.fn(() => 0)
    const draft = prepareCooperation(pcs, req, rng).draft!
    expect(draft.rolls[0]).toMatchObject({ total: 19, advantageApplied: 8, success: true })
    expect(draft.costs).toEqual([`${pcs[1].name}: 1 Speranza`])
    expect(draft.pcs[1].hope).toBe(3)
    expect(pcs[1].hope).toBe(4)
    expect(rng).not.toHaveBeenCalled()
    expect(settleCooperation(draft, pcs).pcs![1].hope).toBe(3)
    expect(prepareCooperation([pcs[0], { ...pcs[1], beastform: { ...beastform, features: [] } }], req, rng).problem).toMatch(/fra 1 e 6/)
    expect(rng).not.toHaveBeenCalled()
  })
  it('vantaggio e svantaggio si annullano prima di applicare Aiuto', () => {
    const req = request('help', [{ ...actor('a'), disadvantage: 1, table: { hope: 8, fear: 3, advantageDie: 6 } }, { ...actor('b'), helpValue: 4 }])
    const r = prepareCooperation([hero('a'), hero('b')], req).draft!.rolls[0]
    expect(r).toMatchObject({ total: 11, advantageApplied: 0, success: false })
  })
  it('Gruppo: reazioni +1/−1, solo il leader ottiene Speranza o genera Paura', () => {
    const pcs = [hero('a'), hero('b'), hero('c')]
    const draft = prepareCooperation(pcs, request('group', [actor('a', 3, 8), actor('b', 10, 2), actor('c', 1, 2)])).draft!
    expect(draft.rolls[0].total).toBe(11)
    expect(settleCooperation(draft, pcs).pcs!.map((p) => p.hope)).toEqual([4, 4, 4])
    expect(settleCooperation(draft, pcs).fear).toBe(1)
  })
  it('Combinato: un esito per entrambi, Paura per partecipante e limite dell’iniziatore', () => {
    const pcs = [hero('a'), hero('b')], draft = prepareCooperation(pcs, request('tag', [actor('a', 10, 2), actor('b', 2, 10)])).draft!
    const fear = settleCooperation(draft, pcs, 1), hope = settleCooperation(draft, pcs, 0)
    expect(fear.fear).toBe(2); expect(fear.pcs!.map((p) => p.hope)).toEqual([1, 4])
    expect(hope.pcs!.map((p) => p.hope)).toEqual([2, 5])
    expect(tagUses(fear.pcs![0])).toBe(0); expect(tagUses(fear.pcs![1])).toBe(1)
    expect(prepareCooperation(fear.pcs!, request('tag')).problem).toMatch(/esaurito/)
    expect(prepareCooperation(fear.pcs!, request('tag', [actor('b'), actor('a')])).draft).toBeDefined()
  })
  it('Maestro del Coraggio: due iniziative; costo 2 per un alleato che lo coinvolge', () => {
    const master = hero('b', { classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'mastery' })
    expect(tagCost(hero('a'), master)).toBe(2); expect(tagCost(master, hero('a'))).toBe(3)
    expect(tagUses(master)).toBe(2)
    const pcs = [hero('a', { hope: 2 }), master], draft = prepareCooperation(pcs, request('tag')).draft!
    expect(draft.pcs[0].hope).toBe(0)
  })
  it('risultati obsoleti e doppia conferma non possono riscrivere le risorse', () => {
    const pcs = [hero('a'), hero('b')], draft = prepareCooperation(pcs, request('tag')).draft!
    const result = settleCooperation(draft, pcs)
    expect(settleCooperation(draft, result.pcs!).problem).toMatch(/cambiate/)
    expect(settleCooperation(draft, [hero('a', { hope: 3 }), pcs[1]]).pcs).toBeUndefined()
  })
  it('danno combinato somma i due tiri e applica il critico a ciascuno', () => {
    expect(combinedDamage(['d6+1', 'd8+2'], true, 'mag', () => 0)).toMatchObject({ total: 19, type: 'mag' })
    expect(combinedDamage(['d6', 'non dadi'], false, 'phy')).toBeNull()
  })
})
