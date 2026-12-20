import type { Combat, PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './leveling.ts'
import { MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { outcomeOf, rollDie, type DualityResult, type Rng } from './dice.ts'

export const isSlayer = (pc: PC) => subclassOf(pc, 'warrior') === 'Chiamata dello Sterminatore'
export const martialTrainer = (pc: PC) => isSlayer(pc) && classStage(pc, 'warrior') === 'mastery' && !pc.dead && !pc.unconscious
export const slayerPool = (pc: PC) => Math.max(0, Math.trunc(pc.classState?.slayerDice ?? 0))
/** Competenza generale, non gli incrementi limitati ai soli danni (es. Dominio di Fuoco). */
export const slayerCapacity = (pc: PC) => Math.max(1, Math.min(30, Math.trunc(pc.proficiency + (pc.effects ?? []).reduce((n, e) => n + (e.modifiers?.proficiency ?? 0), 0))))
export function addSlayerDie(pc: PC): PC {
  const max = isSlayer(pc) ? slayerCapacity(pc) : 30
  return slayerPool(pc) >= max ? pc : { ...pc, classState: { ...pc.classState, slayerDice: slayerPool(pc) + 1 } }
}
export function cashSlayerDice(pc: PC): PC {
  const count = slayerPool(pc)
  return count ? { ...pc, hope: Math.min(Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc), pc.hope + count), classState: { ...pc.classState, slayerDice: 0 } } : pc
}
/** Il rilancio cambia solo i Dualità: non duplica vantaggio, aiuti o dadi risorsa. */
export function rerollFocusDice(roll: DualityResult, values?: [number, number], rng: Rng = Math.random): DualityResult {
  const [hope, fear] = values ?? [rollDie(roll.hopeSides ?? 12, rng), rollDie(roll.fearSides ?? 12, rng)]
  const crit = hope === fear, withHope = crit || hope > fear
  const total = hope + fear + roll.modifier + roll.advantageApplied + roll.extra
  const success = roll.difficulty === undefined ? undefined : crit || total >= roll.difficulty
  return { ...roll, hope, fear, total, crit, withHope, success, outcome: success === undefined ? undefined : outcomeOf(success, withHope, crit) }
}
export function focusTarget(pc: PC, combat: Combat | null | undefined) {
  return combat?.adversaries.find((a) => a.id === pc.classState?.rangerFocus?.targetId && !a.defeated)
}
