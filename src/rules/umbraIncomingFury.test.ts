import { describe, expect, it, vi } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { newCompanion } from './companion.ts'
import { protectCompanion, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const campaign = (id = 'imp-frame-l-era-di-umbra'): Campaign => ({ ...emptyCampaign(), frame: { id, name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const wolf = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Lupo inventato', level: 5, coreRules: 'manual', classId: 'warrior', subclass: '', scars: 3, hpMarked: 0, hpMax: 6, stressMarked: 5, stressMax: 6, hf: { transformation: 'werewolf', wolfForm: false }, ...patch })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'hit', pcId: 'p', amount: 10, damageType: 'phy', resistance: 'none', useArmor: false, direct: false, wolf: true, ...patch })
const resolve = (pcs = [wolf()], req = request(), frame = campaign(), rng = () => 0) => resolveIncomingDamage(pcs, null, req, () => 'id', rng, frame)
const ranger = (patch: Partial<PC> = {}) => wolf({ classId: 'ranger', subclass: 'Ferale', subclassStage: 'mastery', companion: { ...newCompanion(), stressMarked: 2 }, hf: { transformation: 'werewolf', wolfForm: true }, ...patch })

describe('Cicatrici Umbra nella Furia da danno e protezione del compagno', () => {
  it('ingresso con ultimo Stress: rango d20 più un solo bonus fisso, senza d10 della forma', () => {
    const rng = vi.fn(() => 0), pcs = [wolf()], before = structuredClone(pcs)
    const result = resolve(pcs, request(), campaign(), rng)
    expect(result.problem).toBeUndefined(); expect(result.note).toContain('Furia Ululante: 6 danni fisici')
    expect(result.note).toContain('+3 dalle Cicatrici incluso prima delle resistenze')
    expect(result.pcs?.[0]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
    expect(rng).toHaveBeenCalledTimes(3); expect(pcs).toEqual(before)
  })
  it('il protettore paga e usa le proprie Cicatrici, senza sommare quelle del destinatario originale', () => {
    const original = wolf({ hpMarked: 4, scars: 5 }), protector = wolf({ id: 'g', name: 'Protettore inventato', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery', scars: 2, hf: { transformation: 'werewolf', wolfForm: true } })
    const result = resolve([original, protector], request({ wolf: false, protection: { redirectId: 'g', confirmed: true } }))
    expect(result.note).toContain('Protettore inventato: Furia Ululante: 5 danni fisici')
    expect(result.pcs?.[0]).toMatchObject({ hpMarked: 4, stressMarked: 5 }); expect(result.pcs?.[1]).toMatchObject({ stressMarked: 6, hf: { wolfForm: false } })
  })
  it('convalida tutti i lupi coinvolti prima del primo dado', () => {
    const original = wolf({ hpMarked: 4 }), protector = wolf({ id: 'g', classId: 'guardian', subclass: 'Valoroso', subclassStage: 'mastery', hf: { transformation: 'werewolf', wolfForm: true } })
    const healer = wolf({ id: 'd', classId: 'druid', subclass: 'Custode del Rinnovamento', subclassStage: 'mastery', scars: 7, hf: { transformation: 'werewolf', wolfForm: true }, beastform: { name: 'Bestia inventata', formIds: [], tier: 1, kind: 'standard', traitBonuses: {}, evasion: 0, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: false, since: 0 } })
    const rng = vi.fn(() => 0), pcs = [original, protector, healer], before = structuredClone(pcs)
    const result = resolve(pcs, request({ amount: 100, wolf: false, protection: { redirectId: 'g', renewalId: 'd', confirmed: true } }), campaign(), rng)
    expect(result.problem).toContain('Cicatrici'); expect(rng).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
  })
  it('Amico Fedele: danno del Ranger, costo unico e compagno preservato', () => {
    const pc = ranger(), rng = vi.fn(() => 0), before = structuredClone(pc)
    const result = protectCompanion(pc, true, rng, campaign())
    expect(result.note).toContain('Furia Ululante: 6 danni fisici'); expect(result.note).toContain('+3 dalle Cicatrici incluso')
    expect(result.pc).toMatchObject({ stressMarked: 6, hf: { wolfForm: false }, companion: { stressMarked: 2, away: false } })
    expect(result.pc?.companion).toEqual(pc.companion); expect(pc).toEqual(before); expect(rng).toHaveBeenCalledTimes(3)
    expect(protectCompanion(result.pc!, true, rng, campaign()).pc).toBeUndefined(); expect(rng).toHaveBeenCalledTimes(3)
  })
  it('Cicatrici non valide bloccano entrambi i percorsi prima di dadi, costi e uso', () => {
    for (const scars of [-1, 1.5, 7, NaN]) {
      const rng = vi.fn(() => 0)
      expect(resolve([wolf({ scars })], request(), campaign(), rng).problem).toContain('Cicatrici')
      expect(protectCompanion(ranger({ scars }), true, rng, campaign()).problem).toContain('Cicatrici')
      expect(rng).not.toHaveBeenCalled()
    }
  })
  it('altro modello e chiamanti senza campagna mantengono il danno ordinario', () => {
    expect(resolve([wolf()], request(), campaign('other')).note).toContain('3 danni fisici')
    expect(resolveIncomingDamage([wolf()], null, request(), () => 'id', () => 0).note).toContain('3 danni fisici')
    expect(protectCompanion(ranger(), true, () => 0).note).toContain('3 danni fisici')
    expect(protectCompanion(ranger(), true, () => 0, campaign('other')).note).not.toContain('Cicatrici')
  })
  it('senza Furia non convalida Cicatrici estranee né tira dadi', () => {
    const rng = vi.fn(() => 0)
    expect(resolve([wolf({ stressMarked: 4, scars: 7 })], request(), campaign(), rng).pcs?.[0].hf?.wolfForm).toBe(true)
    expect(protectCompanion(ranger({ stressMarked: 4, scars: 7 }), true, rng, campaign()).pc?.stressMarked).toBe(5)
    expect(rng).not.toHaveBeenCalled()
  })
  it('sei Cicatrici e rango quattro: bonus aggiunto una volta, anche sull’ultimo PF', () => {
    const result = resolve([wolf({ level: 10, scars: 6, hpMarked: 5 })], request({ amount: 100 }), campaign(), () => 0.999)
    expect(result.pcs?.[0].hpMarked).toBe(6); expect(result.note).toContain('Furia Ululante: 86 danni fisici')
    expect(result.note).toContain('+6 dalle Cicatrici incluso')
  })
})
