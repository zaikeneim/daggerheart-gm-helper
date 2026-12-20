import type { Campaign, PC } from '../types.ts'
import type { Rng } from './dice.ts'
import { howlingRampage } from './hopeFear.ts'
import { prepareUmbraScarDamage } from './umbraScars.ts'

/** Convalida prima dei dadi dell'azione, quando questa può causare Furia. */
export function prepareFuryBonus(pc: PC, campaign?: Campaign, possible = !!pc.hf?.wolfForm): { bonus: number; problem?: string } {
  if (!possible || !campaign) return { bonus: 0 }
  const prepared = prepareUmbraScarDamage(pc, campaign, '0')
  return { bonus: prepared.bonus ?? 0, problem: prepared.problem }
}

/** Il totale è pronto per le resistenze; bersagli e applicazione restano al GM. */
export function rollFuryDamage(pc: PC, bonus: number, rng: Rng = Math.random) {
  const roll = howlingRampage(pc, rng), total = roll.total + bonus
  const note = `${pc.name}: Furia Ululante: ${total} danni fisici (${roll.rolls.join('+')}${bonus ? ` + ${bonus} Cicatrici` : ''}) a tutte le creature entro Prossima; termina Forma di Lupo, risolvi i bersagli con il GM${bonus ? `; La Forza dell’Odio: +${bonus} dalle Cicatrici incluso prima delle resistenze, non aggiungerlo nuovamente` : ''}`
  return { ...roll, total, note }
}
