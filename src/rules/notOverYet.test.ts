import { describe, expect, it, vi } from 'vitest'
import type { Combat, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { pcStats } from './equipment.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Juggernaut inventato', classId: 'brawler', subclass: 'Juggernaut', subclassStage: 'mastery', coreRules: 'manual', level: 8, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, hope: 3, scars: 0, armor: null, armorMarked: 0, effects: [], resources: [], hf: {}, ...patch })
const request = (pc = hero(), patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'hit', pcId: pc.id, amount: pcStats(pc).severe, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, protection: { notOverYet: 'hope', confirmed: true }, ...patch })
const fight = (): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template: { ...blankAdversary(), hp: 6 }, hpMarked: 0, stressMarked: 0, tokens: 0, acted: false, defeated: false, conditions: [], notes: '' }] })
const run = (pc = hero(), req = request(pc), combat: Combat | null = null, rng = vi.fn(() => 0.5)) => resolveIncomingDamage([pc], combat, req, () => 'id', rng)

describe('Non è Ancora Finita nel danno guidato', () => {
  it('offre un solo premio per danno Grave, anche ambientale e fuori dallo scontro', () => {
    for (const choice of ['hope', 'stress'] as const) {
      const pc = hero(), rng = vi.fn(() => 0.5), before = structuredClone(pc)
      const out = run(pc, request(pc, { protection: { notOverYet: choice, confirmed: true } }), null, rng)
      expect(out.problem).toBeUndefined()
      expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, hope: choice === 'hope' ? 4 : 3, stressMarked: choice === 'stress' ? 1 : 2, resources: [] })
      expect(out.note).toContain('Non è Ancora Finita'); expect(pc).toEqual(before); expect(rng).not.toHaveBeenCalled()
    }
  })
  it('anteprima e mancata selezione non assegnano premi', () => {
    const pc = hero(), before = structuredClone(pc), req = request(pc)
    const plan = planIncomingDamage([pc], null, req).plan!
    expect(plan.target).toMatchObject({ hpMarked: 1, hope: 3, stressMarked: 2 })
    expect(pc).toEqual(before)
    expect(run(pc, { ...req, protection: {} }).pcs?.[0]).toMatchObject({ hpMarked: 4, hope: 3, stressMarked: 2 })
  })
  it('richiede Maestria acquisita; livello, multiclasse e sottoclasse diversa non la sostituiscono', () => {
    for (const pc of [hero({ subclassStage: 'foundation', level: 10 }), hero({ subclassStage: 'specialization' }), hero({ subclass: 'Artista Marziale' }), hero({ classId: 'wizard', subclass: '', multiclass: { classId: 'brawler', subclass: 'Juggernaut', spellcastTrait: '' } }), hero({ dead: true }), hero({ unconscious: true }), hero({ hpMarked: 6 })]) expect(run(pc).pcs).toBeUndefined()
  })
  it('Armatura e resistenza eliminano l’innesco se il danno scende sotto Grave', () => {
    const pc = hero({ armor: { id: 'armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseScore: 3, baseMajor: 4, baseSevere: 9, feature: '' } })
    for (const patch of [{ useArmor: true }, { resistance: 'resistant' as const }, { resistance: 'immune' as const }, { amount: 0 }, { amount: 1 }]) expect(run(pc, request(pc, patch)).pcs).toBeUndefined()
    expect(run(pc, request(pc, { useArmor: true, direct: true })).pcs?.[0].hope).toBe(4)
  })
  it('ridurre solo PF conserva la gravità, anche evitando tutti i PF', () => {
    const pc = hero()
    for (const hpReduction of [1, 3]) {
      const out = run(pc, request(pc, { hpReduction }))
      expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4 - hpReduction, hope: 4 })
    }
  })
  it('include danno Massiccio e l’ultimo PF senza richiedere tre caselle libere', () => {
    const pc = hero({ hpMarked: 5 })
    expect(run(pc).pcs?.[0]).toMatchObject({ hpMarked: 6, hope: 4 })
    expect(run(hero(), request(hero(), { amount: pcStats(hero()).severe * 2, massiveRule: true })).pcs?.[0]).toMatchObject({ hpMarked: 5, hope: 4 })
  })
  it('rispetta le Cicatrici e non porta lo Stress sotto zero', () => {
    expect(run(hero({ hope: 4, scars: 2 })).pcs?.[0].hope).toBe(4)
    const pc = hero({ stressMarked: 0 })
    expect(run(pc, request(pc, { protection: { notOverYet: 'stress', confirmed: true } })).pcs?.[0].stressMarked).toBe(0)
  })
  it('non finanzia Occhio per Occhio con lo Stress recuperato dopo il danno', () => {
    const pc = hero({ stressMarked: 6 }), rng = vi.fn(() => 0.5)
    const req = request(pc, { enemyId: 'a', melee: true, protection: { eyeForEye: true, notOverYet: 'stress', confirmed: true } })
    expect(run(pc, req, fight(), rng).pcs).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })
  it('recuperare Stress non annulla la Furia già causata dal costo di Occhio per Occhio', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: true } }), rng = vi.fn(() => 0.5)
    const req = request(pc, { enemyId: 'a', melee: true, protection: { eyeForEye: true, notOverYet: 'stress', confirmed: true } })
    const out = run(pc, req, fight(), rng)
    expect(out.pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 5, hf: { wolfForm: false } })
    expect(out.combat?.adversaries[0].hpMarked).toBe(3)
    expect(out.note).toContain('Furia Ululante'); expect(rng).toHaveBeenCalledTimes(4)
  })
  it('il recupero segue anche la Furia dell’ingresso in Forma di Lupo', () => {
    const pc = hero({ stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: false } }), rng = vi.fn(() => 0.5)
    const out = run(pc, request(pc, { wolf: true, protection: { notOverYet: 'stress', confirmed: true } }), null, rng)
    expect(out.pcs?.[0]).toMatchObject({ stressMarked: 5, hf: { wolfForm: false } }); expect(rng).toHaveBeenCalledTimes(4)
  })
  it('ricontrolla il destinatario effettivo dopo Protettore Fedele', () => {
    const pc = hero({ hpMarked: 4 }), guardian = hero({ id: 'g', classId: 'guardian', subclass: 'Valoroso' })
    const out = resolveIncomingDamage([pc, guardian], null, request(pc, { protection: { redirectId: 'g', notOverYet: 'hope', confirmed: true } }), () => 'id')
    expect(out.pcs).toBeUndefined(); expect(guardian.stressMarked).toBe(2)
  })
  it('evento consumato non duplica il premio; un nuovo danno Grave può concederlo di nuovo', () => {
    const first = run(hero(), request(), fight()), pc = first.pcs![0]
    expect(run(pc, request(pc), first.combat).pcs).toBeUndefined()
    expect(run(pc, request(pc, { id: 'next' }), first.combat).pcs?.[0].hope).toBe(5)
  })
  it('scelta, conferma e tracciati malformati falliscono prima del danno o dei dadi', () => {
    const rng = vi.fn(() => 0.5)
    for (const pc of [hero({ hope: NaN }), hero({ stressMarked: -1 }), hero({ scars: NaN })]) expect(run(pc, request(pc), null, rng).pcs).toBeUndefined()
    expect(run(hero(), request(hero(), { protection: { notOverYet: 'both' as 'hope', confirmed: true } }), null, rng).pcs).toBeUndefined()
    expect(run(hero(), request(hero(), { protection: { notOverYet: 'hope' } }), null, rng).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
})
