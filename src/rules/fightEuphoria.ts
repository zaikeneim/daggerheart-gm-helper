import type { PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { parseDice } from './dice.ts'
import { weaponAttack, type pcStats } from './equipment.ts'
import { brawlerStrike } from './hopeFear.ts'

export function hasFightEuphoria(pc: PC | null | undefined): boolean {
  return !!pc && subclassOf(pc, 'brawler') === 'Juggernaut' && classStage(pc, 'brawler') === 'mastery'
}

/** HF IT p. 11: Competenza +1 solo alla base dell’arma di questo critico; premi gestiti dal chiamante. */
export function fightEuphoriaDamage(pc: PC | null | undefined, slot: string, stats: ReturnType<typeof pcStats>, crit: boolean, applied: boolean): { damage: string; weaponDice: number } | undefined {
  if (!pc || !hasFightEuphoria(pc) || crit !== true || applied !== true || !Number.isSafeInteger(stats.proficiency) || stats.proficiency < 1 || !Number.isSafeInteger(stats.proficiency + 1)) return undefined
  const proficiency = stats.proficiency + 1
  let damage: string | undefined
  if (slot === 'primary' || slot === 'secondary') {
    const weapon = slot === 'primary' ? pc.primaryWeapon : pc.secondaryWeapon
    if (!weapon || weapon.range !== 'Melee') return undefined
    damage = weaponAttack(pc, weapon, { ...stats, proficiency }).damage
  } else if (slot === 'brawler') {
    damage = brawlerStrike({ ...pc, proficiency })?.damage
  }
  const parsed = damage && parseDice(damage)
  if (!damage || !parsed) return undefined
  return { damage, weaponDice: parsed.dice.reduce((count, die) => count + Math.abs(die.count), 0) }
}
