import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import type { Combat, PC } from '../types.ts'
import { pcStats } from './equipment.ts'
import { effectiveThresholds } from './hopeFear.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { afterTerraDamage, clearNauseaOnHp, frozen, nauseated, resolveTerranamancy, terraWindDisadvantage, thawFrozen, type TerraRequest } from './terranamancer.ts'
import type { DualityResult } from './dice.ts'

/** Avversario e PG inventati; l'avversario ha la caratteristica Terranamante. */
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, coreRules: 'manual', hope: 3, stressMax: 6, stressMarked: 0, hpMax: 6, hpMarked: 0, effects: [], armor: null, ...patch })
const fight = (tier = 2, stressMarked = 0): Combat => ({ id: 'c', name: 'Scontro inventato', startedAt: 1, environment: null, adversaries: [{ id: 'e', label: 'Druido corrotto', template: { ...blankAdversary(), tier: tier as 1, hp: 8, stress: 3, difficulty: 13, major: 6, severe: 12, features: [{ name: 'Terranamante', kind: 'Passive', text: 'Testo inventato.' }] }, hpMarked: 0, stressMarked, conditions: [], defeated: false, acted: false, tokens: 0, notes: '' }] })
const cast = (pcs: PC[], combat: Combat, patch: Partial<TerraRequest> & Pick<TerraRequest, 'spell'>) => resolveTerranamancy(pcs, combat, { id: `t-${patch.spell}`, enemyId: 'e', confirmed: true, targetIds: pcs.map((p) => p.id), affectedIds: [], ...patch }, () => 0)

describe('Terranamante', () => {
  it('Calore: 1 Stress all’avversario; chi fallisce segna 1 Stress e subisce danni magici diretti per rango', () => {
    const pcs = [hero('a'), hero('b')], done = cast(pcs, fight(), { spell: 'heat', affectedIds: ['a'], values: [6, 5] })
    expect(done.combat?.adversaries[0].stressMarked).toBe(1)
    // 11 danni diretti: soglie della scheda senza armatura
    expect(done.pcs?.[0]).toMatchObject({ stressMarked: 1 }); expect(done.pcs?.[0].hpMarked).toBeGreaterThan(0)
    expect(done.pcs?.[1]).toEqual(pcs[1])
    expect(cast(pcs, fight(2, 3), { spell: 'heat', affectedIds: ['a'] }).problem).toContain('Stress')
    expect(cast(pcs, fight(), { spell: 'heat', affectedIds: ['a'], values: [6] }).problem).toContain('2 d6')
  })
  it('Crescita: Trattenuto; Ghiaccio: Congelato con −1 Competenza finché non si spende 1 Speranza', () => {
    const grown = cast([hero('a')], fight(), { spell: 'growth', affectedIds: ['a'], values: [3, 3] })
    expect(grown.pcs?.[0].effects?.[0].conditions).toEqual(['restrained']); expect(grown.pcs?.[0].hpMarked).toBe(0)
    const iced = cast([hero('a', { proficiency: 2 })], fight(), { spell: 'ice', affectedIds: ['a'], values: [4, 4] }).pcs![0]
    expect(frozen(iced)).toBe(true); expect(pcStats(iced).proficiency).toBe(1)
    const thawed = thawFrozen(iced).pc!
    expect(frozen(thawed)).toBe(false); expect(thawed.hope).toBe(2)
    expect(thawFrozen({ ...iced, hope: 0 }).problem).toBeTruthy()
  })
  it('Veleno: Nauseato blocca la Speranza degli esiti finché il PG non subisce PF', () => {
    const sick = cast([hero('a')], fight(), { spell: 'poison', affectedIds: ['a'], values: [1, 1] }).pcs![0]
    expect(nauseated(sick)).toBe(true)
    const roll = { hope: 9, fear: 3, total: 14, modifier: 2, extra: 0, advantageDice: [], advantageApplied: 0, withHope: true, crit: false, success: true, difficulty: 10 } as DualityResult
    const before = sick.hope
    expect(settleActionOutcome([sick], ['a'], [], roll, () => 0).pcs?.[0].hope).toBe(before)
    expect(nauseated(clearNauseaOnHp([sick], 'a', 1)[0])).toBe(false)
    expect(nauseated(clearNauseaOnHp([sick], 'a', 0)[0])).toBe(true)
  })
  it('Vento: svantaggio agli attacchi contro l’avversario finché non subisce danni; Pietra: soglie +rango fino a un danno Grave', () => {
    const windy = cast([hero('a')], fight(), { spell: 'wind', affectedIds: [], values: [] }).combat!.adversaries[0]
    expect(terraWindDisadvantage(windy)).toBe(1)
    expect(terraWindDisadvantage(afterTerraDamage(windy, 1, false))).toBe(0)
    const stoneCast = cast([], fight(3), { spell: 'stone', targetIds: [] })
    expect(stoneCast.problem).toBeUndefined()
    const stone = stoneCast.combat!.adversaries[0]
    expect(effectiveThresholds(stone)).toEqual({ major: 9, severe: 15 })
    expect(effectiveThresholds(afterTerraDamage(stone, 2, false))).toEqual({ major: 9, severe: 15 })
    expect(effectiveThresholds(afterTerraDamage(stone, 3, true))).toEqual({ major: 6, severe: 12 })
  })
  it('Acqua: chi è colpito segna Stress pari al rango; un effetto per evento e solo per un Terranamante', () => {
    const combat = fight(3), done = cast([hero('a')], combat, { spell: 'water', affectedIds: ['a'] })
    expect(done.pcs?.[0].stressMarked).toBe(3)
    expect(resolveTerranamancy(done.pcs!, done.combat!, { id: 't-water', enemyId: 'e', spell: 'water', confirmed: true, targetIds: ['a'], affectedIds: ['a'] }).problem).toBeTruthy()
    const plain = fight(); plain.adversaries[0].template.features = []
    expect(cast([hero('a')], plain, { spell: 'water', affectedIds: ['a'] }).problem).toBeTruthy()
  })
})
