import type { Combat, PC } from '../types.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { classAction } from './classActions.ts'
import { spendPcCosts } from './pcCosts.ts'
import { addSlayerDie, focusTarget, isSlayer, rerollFocusDice, slayerCapacity, slayerPool } from './coreTactics.ts'
import { outcomeOf, rollDamage, rollDie, type DualityResult, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export interface TacticOptions {
  targetId: string
  focusNew: boolean
  focusRetry: boolean
  dominant: boolean
  storeSlayer: boolean
  slayerAttack: number
  rerollOnes: boolean
  slayerValues?: number[]
  retryValues?: [number, number]
}
export const NO_TACTICS: TacticOptions = { targetId: '', focusNew: false, focusRetry: false, dominant: false, storeSlayer: false, slayerAttack: 0, rerollOnes: false }

export function rollTacticDamage(expr: string, count: number, crit: boolean, rerollOnes: boolean, rng: Rng = Math.random) {
  const result = rollDamage(expr, crit, rng)
  if (!result || !rerollOnes || count < 1) return result
  // I d6 della riserva sono l'ultimo termine aggiunto, distinti dagli altri dadi dell'arma.
  const rolls = result.rolls.map((v, i) => i >= result.rolls.length - count && v === 1 ? rollDie(6, rng) : v)
  return { ...result, rolls, total: Math.max(0, rolls.reduce((a, b) => a + b, 0) + result.modifier + result.bonusFromCrit) }
}

/** Preflight prima di qualsiasi costo (comprese Esperienze e A Raccolta). */
export function prepareTacticRoll(pc: PC, options: TacticOptions, combat: Combat | null, attack: boolean, reaction: boolean, otherHope: number, rng: Rng = Math.random, sides = { hope: 12, fear: 12 }): { pc?: PC; bonus: number; problem?: string } {
  const fail = (problem: string) => ({ bonus: 0, problem })
  const ranger = options.focusNew || options.focusRetry || options.dominant
  const target = combat?.adversaries.find((a) => a.id === options.targetId && !a.defeated)
  if (ranger && (!attack || reaction || !hasClass(pc, 'ranger') || !target)) return fail(t('Focus richiede un attacco azione e un bersaglio disponibile nello scontro.'))
  if (options.focusRetry && focusTarget(pc, combat)?.id !== target?.id) return fail(t('Il bersaglio non è il Focus attuale.'))
  if (options.dominant && (subclassOf(pc, 'ranger') !== 'Apripista' || classStage(pc, 'ranger') !== 'mastery' || focusTarget(pc, combat)?.id !== target?.id)) return fail(t('Predatore Dominante richiede Maestria e il Focus attuale.'))
  if (options.slayerAttack && (!attack || reaction)) return fail(t('I Dadi dello Sterminatore si spendono su attacchi o danni, non su altre azioni/reazioni.'))
  if (options.retryValues && (options.retryValues.length !== 2 || options.retryValues.some((v, i) => !Number.isInteger(v) || v < 1 || v > (i === 0 ? sides.hope : sides.fear)))) return fail(t('Il rilancio Focus richiede due valori validi per le facce dei Dualità del tiro.'))
  const cost = Number(options.focusNew) + Number(options.dominant)
  if (!Number.isSafeInteger(otherHope) || otherHope < 0 || pc.hope < cost + otherHope) return fail(t('Speranza insufficiente per tattica ed Esperienze insieme.'))
  const paid = spendPcCosts(pc, { hope: cost }, 0)
  if (!paid.pc) return fail(paid.problem)
  let next = paid.pc
  let bonus = 0
  if (options.slayerAttack) {
    const spent = classAction([next], next.id, { kind: 'slayerSpend', count: options.slayerAttack, values: options.slayerValues, rerollOnes: options.rerollOnes }, () => 'unused', rng)
    if (spent.problem) return fail(spent.problem)
    next = spent.pcs![0]; bonus = spent.value ?? 0
  }
  return { pc: next, bonus }
}
export function finishTacticRoll(pc: PC, options: TacticOptions, combat: Combat | null, input: DualityResult, rollId: string, reaction: boolean, rng: Rng = Math.random, convertFearToHope = false) {
  let next = pc, roll = input, retried = false, replaceHope = false
  const target = combat?.adversaries.find((a) => a.id === options.targetId && !a.defeated)
  if (options.focusRetry && input.success === false && target && focusTarget(pc, combat)?.id === target.id) {
    next = { ...next, classState: { ...next.classState, rangerFocus: null } }
    roll = rerollFocusDice(input, options.retryValues, rng); retried = true
  }
  const hopeConverted = convertFearToHope && !roll.withHope && !roll.crit
  if (hopeConverted) roll = { ...roll, withHope: true, outcome: roll.success === undefined ? undefined : outcomeOf(roll.success, true, false) }
  if (options.focusNew && roll.success && target) next = { ...next, classState: { ...next.classState, rangerFocus: { targetId: target.id, label: target.label } } }
  if (options.storeSlayer && !reaction && roll.withHope && isSlayer(next) && slayerPool(next) < slayerCapacity(next)) {
    next = addSlayerDie(next)
    next = { ...next, classState: { ...next.classState, slayerRewardId: rollId } }; replaceHope = true
  }
  return { pc: next, roll, retried, replaceHope, hopeConverted, fearReduction: options.dominant && roll.success ? 1 : 0 }
}
