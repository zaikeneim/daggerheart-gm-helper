import type { AdversaryTemplate, Tier } from '../types.ts'
import { IMPROVISED_STATS } from './constants.ts'

const HIGH_DAMAGE = new Set(['Bruiser', 'Solo', 'Leader', 'Horde'])

/**
 * Porta un avversario a un altro tier sostituendo le statistiche con quelle
 * "improvvisate" del manuale. Le caratteristiche restano da rivedere a mano.
 */
export function scaleAdversary(a: AdversaryTemplate, tier: Tier, id: string): AdversaryTemplate {
  const s = IMPROVISED_STATS[tier]
  const jump = tier - a.tier
  const bigJump = a.tier <= 2 && tier >= 3
  const isMinion = a.type === 'Minion'
  const damage = isMinion ? scaleFlat(a.damage, jump) : HIGH_DAMAGE.has(a.type) ? s.damageHigh : s.damageLow
  return {
    ...a,
    id,
    name: `${a.name} (R${tier})`,
    tier,
    source: 'custom',
    atk: s.atk + Math.sign(a.atk - IMPROVISED_STATS[a.tier].atk),
    atkDice: undefined,
    difficulty: s.difficulty + Math.sign(a.difficulty - IMPROVISED_STATS[a.tier].difficulty),
    major: a.major === null ? null : s.major,
    severe: a.severe === null ? null : s.severe,
    hp: isMinion ? 1 : a.hp + (bigJump ? 2 : 0),
    stress: a.stress + (bigJump ? 1 : 0),
    damage,
    hordeDamage: a.hordeDamage ? halfDamage(s.damageLow) : undefined,
    minionThreshold: isMinion && a.minionThreshold ? Math.max(1, a.minionThreshold + jump * 3) : a.minionThreshold,
  }
}

function scaleFlat(damage: string, jump: number): string {
  const n = parseInt(damage, 10)
  if (Number.isNaN(n)) return damage
  return String(Math.max(1, n + jump * 3))
}

function halfDamage(expr: string): string {
  const m = expr.match(/^(\d+)d(\d+)\+?(\d+)?$/)
  if (!m) return expr
  const count = Math.max(1, Math.ceil(parseInt(m[1], 10) / 2))
  const mod = m[3] ? Math.ceil(parseInt(m[3], 10) / 2) : 0
  return `${count}d${m[2]}${mod ? `+${mod}` : ''}`
}
