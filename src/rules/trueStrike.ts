import { cursedActionProblem } from './pcAction.ts'
import type { PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { outcomeOf, type DualityResult } from './dice.ts'
import { effectsOf, spendPcCosts } from './effects.ts'
import { confirmFirstStrike } from './firstStrike.ts'
import { t } from '../i18n/i18n.ts'

export interface TrueStrikeContext { id: string; ownerId: string; acquiredAtRoll: boolean; roll: DualityResult; courageGain?: number }
export interface TrueStrikeRequest { confirmed: boolean; failedConfirmed?: boolean }

const spentId = 'hf:true-strike:spent'
export const canTrueStrike = (pc: PC): boolean => subclassOf(pc, 'assassin') === 'Gilda dei Carnefici' && classStage(pc, 'assassin') === 'mastery'
export const trueStrikeSpent = (pc: PC): boolean => effectsOf(pc).some((effect) => effect.id === spentId)

/** Rettifica il fallimento già registrato: nessun nuovo tiro, premio o effetto ordinario di Dualità. */
export function resolveTrueStrike(pc: PC, context: TrueStrikeContext, request: TrueStrikeRequest): { pc?: PC; roll?: DualityResult; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!request.confirmed) return { problem: t('Conferma Colpo Preciso e il costo di 1 Speranza.') }
  if (!canTrueStrike(pc) || context.acquiredAtRoll !== true || context.ownerId !== pc.id || typeof context.id !== 'string' || !context.id.trim() || trueStrikeSpent(pc)) return { problem: t('Colpo Preciso non disponibile per questo attacco o già usato prima del prossimo riposo lungo.') }
  if (pc.dead || pc.unconscious || !Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax) return { problem: t('Il PG non è in grado di usare Colpo Preciso.') }
  const roll = context.roll, courageGain = context.courageGain ?? 0
  const hopeSides = roll.hopeSides ?? 12, fearSides = roll.fearSides ?? 12
  if (![0, 1].includes(courageGain) || ![roll.hope, roll.fear, roll.extra, roll.modifier, roll.advantageApplied, roll.total, hopeSides, fearSides].every(Number.isSafeInteger) || ![12, 20].includes(hopeSides) || fearSides < 1 || roll.hope < 1 || roll.hope > hopeSides || roll.fear < 1 || roll.fear > fearSides || !Array.isArray(roll.advantageDice) || roll.advantageDice.some((die) => !Number.isSafeInteger(die) || die < 1) || (roll.difficulty !== undefined && (!Number.isSafeInteger(roll.difficulty) || roll.difficulty < 1)) || typeof roll.withHope !== 'boolean') return { problem: t('Tiro o beneficio di Coraggio non valido: nessuna risorsa spesa.') }
  if (roll.crit !== false || (roll.success !== false && !(roll.success === undefined && request.failedConfirmed === true))) return { problem: t('Colpo Preciso richiede un attacco fallito, confermato dal GM se manca la Difficoltà; non un critico.') }
  const payment = spendPcCosts(pc, { hope: 1 + courageGain }, 0)
  if (!payment.pc) return { problem: payment.problem }
  const paid = confirmFirstStrike(payment.pc, context.id)
  return {
    pc: { ...paid, effects: [...effectsOf(paid), { id: spentId, name: t('Colpo Preciso · uso consumato'), source: 'Gilda dei Carnefici', expires: 'longRest', conditions: [] }] },
    roll: { ...roll, success: true, outcome: outcomeOf(true, roll.withHope, false) },
  }
}
