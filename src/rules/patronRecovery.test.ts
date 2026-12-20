import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { applyPcEvent } from './effects.ts'
import { DEATHLESS_EMBRACE, patronTribute, resolvePatronRecovery } from './patronRecovery.ts'
import { hfUseAvailable } from './hopeFearCosts.ts'
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), classId: 'warlock', subclass: "Patto dell'Infinito", hpMarked: 3, hf: { favor: 3 }, ...patch })
describe('Abbraccio del Senzamorte', () => {
  it('un Favore per dado e un PF per risultato almeno 4, senza altri premi', () => {
    const p = pc(), rng = vi.fn()
    const r = resolvePatronRecovery(p, { confirmed: true, favor: 3, values: [3, 4, 6] }, rng)
    expect(r.pc).toMatchObject({ hpMarked: 1, hope: p.hope, stressMarked: p.stressMarked, hf: { favor: 0 } })
    expect(r.healed).toBe(2); expect(r.rolls).toEqual([3, 4, 6]); expect(rng).not.toHaveBeenCalled()
    expect(p.hpMarked).toBe(3); expect(p.hf?.favor).toBe(3)
  })
  it('il dado è d6 prima del livello 5 e d8 dal livello 5', () => {
    expect(resolvePatronRecovery(pc({ level: 4 }), { confirmed: true, favor: 1, values: [8] }).pc).toBeUndefined()
    expect(resolvePatronRecovery(pc({ level: 5 }), { confirmed: true, favor: 1, values: [8] }).pc?.hpMarked).toBe(2)
    expect(resolvePatronRecovery(pc({ level: 5 }), { confirmed: true, favor: 1 }, () => 0.99).rolls).toEqual([8])
  })
  it('cura soltanto i PF segnati e consuma l’uso anche se nessun dado cura', () => {
    expect(resolvePatronRecovery(pc({ hpMarked: 1 }), { confirmed: true, favor: 3, values: [4, 5, 6] }).healed).toBe(1)
    const failed = resolvePatronRecovery(pc(), { confirmed: true, favor: 1, values: [3] }).pc!
    expect(failed.hpMarked).toBe(3); expect(failed.hf?.favor).toBe(2); expect(hfUseAvailable(failed, DEATHLESS_EMBRACE)).toBe(false)
  })
  it('costo, dado e conferma errati non consumano né tirano', () => {
    const p = pc(), rng = vi.fn()
    for (const request of [{ confirmed: false, favor: 1 }, { confirmed: true, favor: 4 }, { confirmed: true, favor: 0 }, { confirmed: true, favor: 201 }, { confirmed: true, favor: 1.5 }, { confirmed: true, favor: 2, values: [4] }, { confirmed: true, favor: 1, values: [7] }]) expect(resolvePatronRecovery(p, request, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled(); expect(p.hf?.favor).toBe(3)
  })
  it('la Base in multiclasse dà il recupero ma non altre capacità della primaria', () => {
    const p = pc({ classId: 'wizard', subclass: 'Scuola della Guerra', subclassStage: 'mastery', multiclass: { classId: 'warlock', subclass: "Patto dell'Infinito", spellcastTrait: 'presence' } })
    expect(resolvePatronRecovery(p, { confirmed: true, favor: 1, values: [4] }).healed).toBe(1)
    expect(resolvePatronRecovery({ ...p, multiclass: undefined }, { confirmed: true, favor: 1, values: [4] }).pc).toBeUndefined()
  })
  it('l’uso si ricarica con breve/lungo, non con una nuova sessione', () => {
    const used = resolvePatronRecovery(pc(), { confirmed: true, favor: 1, values: [4] }).pc!
    expect(resolvePatronRecovery(used, { confirmed: true, favor: 1, values: [4] }).pc).toBeUndefined()
    expect(hfUseAvailable(applyPcEvent(used, 'session'), DEATHLESS_EMBRACE)).toBe(false)
    for (const event of ['shortRest', 'longRest'] as const) expect(hfUseAvailable(applyPcEvent(used, event), DEATHLESS_EMBRACE)).toBe(true)
  })
  it('non si usa da morto, privo di sensi o all’ultimo PF; un altro Patto non lo concede', () => {
    const rng = vi.fn()
    for (const changed of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { subclass: "Patto dell'Ira" }]) expect(resolvePatronRecovery(pc(changed), { confirmed: true, favor: 1 }, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
})
it('il Tributo usa il tratto registrato con i modificatori attivi e non crea Favori con un valore negativo', () => {
  const p = pc({ spellcastTrait: 'presence', traits: { ...newPc().traits, presence: 2 }, effects: [{ id: 'original', name: 'Bonus originale', source: 'Prova', expires: 'manual', conditions: [], modifiers: { traits: { presence: 1 } } }] })
  expect(patronTribute(p)).toEqual({ trait: 'presence', gain: 3 })
  expect(patronTribute(pc({ spellcastTrait: 'presence', traits: { ...newPc().traits, presence: -1 } })).gain).toBe(0)
})
