import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PcEffect } from '../types.ts'
import { applyPcEvent, conditionsOf, conditionSources, spendPcCosts, safeEffects, safeResources } from './effects.ts'

const effect = (id: string, expires: PcEffect['expires'] = 'manual'): PcEffect => ({ id, name: id, source: 'Prova inventata', expires, conditions: ['vulnerable'] })
describe('effetti con fonte e durata', () => {
  it('Stress, annotazione e due effetti non si cancellano a vicenda', () => {
    const pc = { ...newPc(), stressMarked: 7, effects: [effect('uno', 'scene'), effect('due', 'longRest')] }
    expect(conditionSources(pc)).toHaveLength(3)
    const after = applyPcEvent({ ...pc, stressMarked: 6 }, 'scene')
    expect(conditionsOf(after)).toEqual(['vulnerable'])
    expect(conditionSources(after).map((s) => s.source)).toEqual(['due'])
    expect(conditionsOf(applyPcEvent(after, 'longRest'))).toEqual([])
    expect(conditionsOf(applyPcEvent({ ...after, conditions: ['vulnerable'] }, 'longRest'))).toEqual(['vulnerable'])
  })
  it('il riposo lungo termina anche gli effetti per riposo, non quelli manuali/sessione', () => {
    const pc = { ...newPc(), effects: [effect('breve', 'shortRest'), effect('lungo', 'longRest'), effect('manuale'), effect('sessione', 'session')] }
    expect(applyPcEvent(pc, 'shortRest').effects?.map((e) => e.id)).toEqual(['lungo', 'manuale', 'sessione'])
    expect(applyPcEvent(pc, 'longRest').effects?.map((e) => e.id)).toEqual(['manuale', 'sessione'])
    expect(applyPcEvent(pc, 'session').effects?.map((e) => e.id)).toEqual(['breve', 'lungo', 'manuale'])
  })
  it('maledizione e Stress restano indipendenti', () => {
    const pc = { ...newPc(), hf: { curse: 'petrified' as const }, stressMarked: 0 }
    expect(conditionsOf(pc)).toEqual(['restrained', 'vulnerable'])
    expect(conditionsOf({ ...pc, hf: {}, stressMarked: 7 })).toEqual(['vulnerable'])
  })
  it('spende un costo composto solo se tutte le risorse bastano', () => {
    const pc = { ...newPc(), hope: 2, resources: [{ id: 'uso', name: 'Carica inventata', source: 'GM', current: 1, max: 2, refresh: 'session' as const }] }
    expect(spendPcCosts(pc, { hope: 1, stress: 20, resources: { uso: 1 } }, 3).problem).toContain('Stress')
    expect(pc.hope).toBe(2)
    const result = spendPcCosts(pc, { hope: 1, stress: 1, armor: 1, resources: { uso: 1 } }, 3)
    expect(result.pc).toMatchObject({ hope: 1, stressMarked: 1, armorMarked: 1, resources: [{ current: 0 }] })
    expect(spendPcCosts(pc, { hope: -1 }, 3).problem).toBeTruthy()
    expect(spendPcCosts(pc, { hope: NaN }, 3).problem).toBeTruthy()
    expect(spendPcCosts(pc, { resources: { assente: 1 } }, 3).problem).toBeTruthy()
  })
  it('ogni risorsa ricarica soltanto nel suo contesto', () => {
    const pc = { ...newPc(), resources: (['rest', 'longRest', 'session', 'manual'] as const).map((refresh) => ({ id: refresh, name: refresh, source: 'GM', refresh, current: 0, max: 2 })) }
    expect(applyPcEvent(pc, 'shortRest').resources?.map((r) => r.current)).toEqual([2, 0, 0, 0])
    expect(applyPcEvent(pc, 'longRest').resources?.map((r) => r.current)).toEqual([2, 2, 0, 0])
    expect(applyPcEvent(pc, 'session').resources?.map((r) => r.current)).toEqual([0, 0, 2, 0])
  })
  it('l’import non accetta modificatori o quantità fuori scala', () => {
    expect(safeEffects([{ ...effect('a'), modifiers: { evasion: Infinity, damage: 1000 }, expires: 'codice' }])[0]).toMatchObject({ expires: 'manual', modifiers: { evasion: 0, damage: 20 } })
    expect(safeResources([{ id: 'x', name: 'Prova', max: 1000, current: -1 }])[0]).toMatchObject({ max: 100, current: 0, refresh: 'manual' })
  })
})
