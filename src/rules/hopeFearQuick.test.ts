import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { applyPcEvent } from './effects.ts'
import { hfUses, learnMartialStance, martialStanceLimit, resolveHfQuick } from './hopeFearQuick.ts'
const pc = (patch: Partial<PC> = {}): PC => ({ ...newPc(), classId: 'brawler', subclass: 'Artista Marziale', ...patch })
describe('procedure HF con costi e ricariche', () => {
  it('concentrazione: un uso per riposo, né sessione né rifiuto lo ricaricano', () => {
    const p = pc({ traits: { ...newPc().traits, instinct: 2 }, hf: { focus: 6 } })
    const rng = vi.fn(() => 0)
    expect(resolveHfQuick(p, { kind: 'refocus', confirmed: false }, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    const done = resolveHfQuick(p, { kind: 'refocus', confirmed: true }, rng).pc!
    expect(done.hf?.focus).toBe(1)
    expect(resolveHfQuick(done, { kind: 'refocus', confirmed: true }).pc).toBeUndefined()
    expect(hfUses(applyPcEvent(done, 'session'), 'refocus')).toBe(0)
    expect(hfUses(applyPcEvent(done, 'shortRest'), 'refocus')).toBe(1)
  })
  it('i costi volontari insufficienti non traboccano in PF e non tirano dadi', () => {
    const p = pc({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori', stressMarked: 6, stressMax: 6 })
    const rng = vi.fn(() => 0)
    expect(resolveHfQuick(p, { kind: 'toxins', confirmed: true }, rng).problem).toContain('Stress')
    expect(rng).not.toHaveBeenCalled()
    const done = resolveHfQuick({ ...p, stressMarked: 5 }, { kind: 'toxins', confirmed: true }, rng).pc!
    expect(done).toMatchObject({ stressMarked: 6, hpMarked: 0, hf: { subclassTokens: 2 } })
  })
  it('ultimo Stress del Licantropo causa Furia senza riattivare la forma', () => {
    const p = pc({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori', stressMarked: 5, stressMax: 6, hf: { transformation: 'werewolf', wolfForm: true } })
    const done = resolveHfQuick(p, { kind: 'toxins', confirmed: true }, () => 0)
    expect(done.pc?.hf?.wolfForm).toBe(false)
    expect(done.note).toContain('Furia Ululante')
  })
  it('fase iniziale per sessione, avanzamento per riposo, passaggio 6→1 e costo unico', () => {
    const p = pc({ classId: 'witch', subclass: 'Strega Lunare', subclassStage: 'mastery', hope: 2 })
    const started = resolveHfQuick(p, { kind: 'phase-roll', confirmed: true }, () => 0.99).pc!
    expect(started.hf?.lunarPhase).toBe(6)
    expect(resolveHfQuick(started, { kind: 'phase-roll', confirmed: true }).pc).toBeUndefined()
    const shifted = resolveHfQuick(started, { kind: 'phase-shift', confirmed: true }).pc!
    expect(shifted).toMatchObject({ hope: 1, hf: { lunarPhase: 1 } })
    expect(resolveHfQuick(shifted, { kind: 'phase-shift', confirmed: true }).pc).toBeUndefined()
    expect(hfUses(applyPcEvent(shifted, 'shortRest'), 'phase-shift')).toBe(1)
    const nextSession = applyPcEvent(shifted, 'session')
    expect(nextSession.hf?.lunarPhase).toBeNull()
    expect(resolveHfQuick(nextSession, { kind: 'phase-roll', confirmed: true }, () => 0).pc?.hf?.lunarPhase).toBe(1)
  })
  it('Maestria non disponibile dalla secondaria e Mantello non ripagabile mentre attivo', () => {
    const p = pc({ classId: 'wizard', subclassStage: 'mastery', multiclass: { classId: 'witch', subclass: 'Strega Lunare', spellcastTrait: 'instinct' } })
    expect(resolveHfQuick(p, { kind: 'phase-roll', confirmed: true }).pc).toBeUndefined()
    const w = pc({ classId: 'warlock', subclass: "Patto dell'Infinito", hf: { favor: 1 } })
    const done = resolveHfQuick(w, { kind: 'mantle', confirmed: true }).pc!
    expect(done.hf).toMatchObject({ mantle: true, favor: 0 })
    expect(resolveHfQuick(done, { kind: 'mantle', confirmed: true }).pc).toBeUndefined()
  })
  it('pose conosciute, rango, Focus e alternativa di Maestria verificati prima dei costi', () => {
    const p = pc({ hf: { stances: ['reliable'], focus: 1 } })
    expect(resolveHfQuick(p, { kind: 'stance', stance: 'anchored', confirmed: true }).pc).toBeUndefined()
    expect(resolveHfQuick(p, { kind: 'stance', stance: 'reliable', payment: 'stress', confirmed: true }).pc).toBeUndefined()
    expect(resolveHfQuick(p, { kind: 'stance', stance: 'reliable', confirmed: true }).pc?.hf).toMatchObject({ focus: 0, activeStance: 'reliable' })
    const done = resolveHfQuick({ ...p, subclassStage: 'mastery' }, { kind: 'stance', stance: 'reliable', payment: 'stress', confirmed: true }).pc!
    expect(done.stressMarked).toBe(1)
    expect(done.hf?.focus).toBe(1)
  })
  it('due pose iniziali di rango 1, una per livello successivo; la multiclasse parte quando acquisita', () => {
    let p = pc({ level: 2 })
    expect(learnMartialStance(p, 'anchored', true).pc).toBeUndefined()
    p = learnMartialStance(p, 'favored', true).pc!
    p = learnMartialStance(p, 'reliable', true).pc!
    p = learnMartialStance(p, 'anchored', true).pc!
    expect(learnMartialStance(p, 'quick', true).pc).toBeUndefined()
    expect(learnMartialStance(p, 'honed', true).pc).toBeUndefined()
    expect(martialStanceLimit({ ...p, classId: 'wizard', level: 7, multiclass: { classId: 'brawler', subclass: 'Artista Marziale', spellcastTrait: 'knowledge' }, advancements: [{ id: 'multiclass', tier: 3, level: 5 }] })).toBe(4)
  })
  it('Comunione e attraversamento richiedono fonte e ricarica corretti', () => {
    const p = pc({ classId: 'witch', subclass: 'Strega Liminale', spellcastTrait: 'knowledge', traits: { ...newPc().traits, knowledge: 2 } })
    const done = resolveHfQuick(p, { kind: 'communion', confirmed: true }, () => 0.9)
    expect(done.rolls).toEqual([6, 6])
    expect(hfUses(applyPcEvent(done.pc!, 'shortRest'), 'communion')).toBe(0)
    expect(hfUses(applyPcEvent(done.pc!, 'longRest'), 'communion')).toBe(1)
    expect(resolveHfQuick(pc(), { kind: 'ghost-pass', confirmed: true }).pc).toBeUndefined()
    expect(resolveHfQuick(pc({ hf: { transformation: 'ghost' } }), { kind: 'ghost-pass', confirmed: true }).pc?.stressMarked).toBe(2)
  })
  it('dadi fisici verificati prima di costi e RNG, senza ritirare i valori registrati', () => {
    const p = pc({ traits: { ...newPc().traits, instinct: 2 } }), rng = vi.fn(() => 0)
    expect(resolveHfQuick(p, { kind: 'refocus', confirmed: true, values: [2, 5] }, rng).pc?.hf?.focus).toBe(5)
    expect(resolveHfQuick(p, { kind: 'refocus', confirmed: true, values: [7, 2] }, rng).pc).toBeUndefined()
    const poisoner = pc({ classId: 'assassin', subclass: 'Gilda degli Avvelenatori' })
    expect(resolveHfQuick(poisoner, { kind: 'toxins', confirmed: true, values: [] }, rng).pc).toBeUndefined()
    expect(poisoner.stressMarked).toBe(0)
    expect(rng).not.toHaveBeenCalled()
  })
})
