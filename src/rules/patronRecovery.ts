import { cursedActionProblem } from './pcAction.ts'
import type { PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { patronDieSides, spellcastTraitOf } from './hopeFear.ts'
import { hfUseAvailable, spendHfCosts, spendHfUse } from './hopeFearCosts.ts'
import { pcStats } from './equipment.ts'
import { rollDie, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export const DEATHLESS_EMBRACE = 'deathless-embrace'
export function patronTribute(pc: PC) {
  const trait = spellcastTraitOf(pc)
  return { trait, gain: Math.max(0, trait ? pcStats(pc).traits[trait] : 0) }
}
export interface PatronRecoveryRequest { confirmed: boolean; favor: number; values?: number[] }
/** Un Favore per dado, recupero per risultato >= 4. Nessun premio ordinario di tiro. */
export function resolvePatronRecovery(pc: PC, request: PatronRecoveryRequest, rng: Rng = Math.random): { pc?: PC; rolls?: number[]; healed?: number; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (subclassOf(pc, 'warlock') !== "Patto dell'Infinito" || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || !request.confirmed) return { problem: t('Abbraccio richiede il Patto dell’Infinito acquisito, un personaggio in grado di agire e la conferma.') }
  if (!hfUseAvailable(pc, DEATHLESS_EMBRACE)) return { problem: t('Abbraccio già utilizzato: si ricarica al riposo, non al cambio di sessione.') }
  if (!Number.isSafeInteger(request.favor) || request.favor < 1 || request.favor > 200) return { problem: t('Scegli 1–200 Favori. Duecento dadi sono un limite tecnico, non una regola del privilegio.') }
  const sides = patronDieSides(pc)
  if (request.values && (request.values.length !== request.favor || request.values.some((v) => !Number.isInteger(v) || v < 1 || v > sides))) return { problem: t('Servono esattamente {favor} risultati validi di d{sides}. Nessun dado o costo applicato.', { favor: request.favor, sides }) }
  const payment = spendHfCosts(pc, { favor: request.favor }, pcStats(pc).armorScore)
  if (!payment.pc) return { problem: payment.problem }
  const rolls = request.values ?? Array.from({ length: request.favor }, () => rollDie(sides, rng))
  const healed = Math.min(pc.hpMarked, rolls.filter((n) => n >= 4).length)
  const result = spendHfUse({ ...payment.pc, hpMarked: pc.hpMarked - healed }, DEATHLESS_EMBRACE, t('Abbraccio del Senzamorte'), 'rest')
  return { pc: result, healed, rolls: [...rolls] }
}
