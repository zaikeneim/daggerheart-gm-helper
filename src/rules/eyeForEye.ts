import { cursedActionProblem } from './pcAction.ts'
import type { Combat, PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { hfUseAvailable, spendHfCosts, spendHfUse } from './hopeFearCosts.ts'
import { t } from '../i18n/i18n.ts'

export const EYE_FOR_EYE = 'juggernaut-eye-for-eye'
export const hasEyeForEye = (pc: PC) => subclassOf(pc, 'brawler') === 'Juggernaut' && classStage(pc, 'brawler') !== 'foundation'
export interface EyeForEyeResponse { enemyId: string; hp: number }

export function eyeForEyeUseProblem(pc: PC): string | undefined {
  if (pc.resources !== undefined && (!Array.isArray(pc.resources) || pc.resources.some((r) => !r || typeof r !== 'object'))) return t('Risorse di Occhio per Occhio non valide: verifica la scheda.')
  const uses = pc.resources?.filter((r) => r.id === `hf:${EYE_FOR_EYE}`) ?? []
  if (uses.length > 1 || uses.some((r) => r.max !== 1 || ![0, 1].includes(r.current) || r.refresh !== 'rest')) return t('Contatore di Occhio per Occhio non valido: verifica la scheda.')
  return hfUseAvailable(pc, EYE_FOR_EYE) ? undefined : t('Occhio per Occhio è già stato usato: serve un riposo.')
}

/** Il costo segue il danno: non aumenta retroattivamente le soglie di Carni Innaturali. Anteprima senza RNG. */
export function prepareEyeForEye(pc: PC, combat: Combat | null, enemyId: string | undefined, melee: boolean | undefined, hp: number): { pc?: PC; response?: EyeForEyeResponse; note?: string; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  const fail = (problem: string) => ({ problem })
  if (!hasEyeForEye(pc) || pc.dead || pc.unconscious || !Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax) return fail(t('Occhio per Occhio richiede la Specializzazione Juggernaut acquisita e un destinatario in grado di agire prima del danno.'))
  if (!Number.isSafeInteger(hp) || hp <= 0) return fail(t('Occhio per Occhio richiede almeno un PF realmente perso dal destinatario.'))
  const enemies = combat?.adversaries.filter((a) => a.id === enemyId) ?? [], enemy = enemies[0]
  if (melee !== true || !enemyId || enemies.length !== 1 || enemy.defeated || !Number.isSafeInteger(enemy.template.hp) || enemy.template.hp < 1 || !Number.isSafeInteger(enemy.hpMarked) || enemy.hpMarked < 0 || enemy.hpMarked >= enemy.template.hp) return fail(t('Scegli l’avversario che causa il danno e confermalo in Mischia con il destinatario di Occhio per Occhio.'))
  const useProblem = eyeForEyeUseProblem(pc)
  if (useProblem) return fail(useProblem)
  const payment = spendHfCosts(pc, { stress: 1 }, 0)
  if (!payment.pc) return fail(payment.problem ?? t('Stress insufficiente per Occhio per Occhio.'))
  let paid = spendHfUse(payment.pc, EYE_FOR_EYE, t('Occhio per Occhio'), 'rest')
  if (paid.hf?.transformation === 'werewolf' && paid.hf.wolfForm && paid.stressMarked === paid.stressMax) paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
  const lost = Math.min(hp, pc.hpMax - pc.hpMarked)
  return { pc: paid, response: { enemyId: enemy.id, hp: lost }, note: t('Occhio per Occhio: {lost} PF realmente persi, 1 Stress e utilizzo per riposo; {label} deve segnare {lost2} PF', { lost, label: enemy.label, lost2: lost }) }
}
