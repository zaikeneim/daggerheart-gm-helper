import type { D20Result } from './dice.ts'

/** Piagato dall’Ombra: conta il dado tenuto, mai il totale con ATT o dadi extra. */
export function applyShadowBlight(roll: D20Result, confirmed: boolean): D20Result {
  if (!confirmed || roll.kept < 18 || roll.kept > 20) return roll
  return { ...roll, crit: true, ...(roll.target !== undefined ? { success: true } : {}) }
}
