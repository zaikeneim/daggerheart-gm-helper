import type { PC } from '../types.ts'
import { hopeMax } from '../store/core.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import type { Severity } from './damage.ts'
import { t } from '../i18n/i18n.ts'

export type NotOverYetChoice = 'hope' | 'stress'
export const hasNotOverYet = (pc: PC) => subclassOf(pc, 'brawler') === 'Juggernaut' && classStage(pc, 'brawler') === 'mastery'

/** La gravità resta distinta dai PF evitati; il premio non anticipa il pagamento delle protezioni. */
export function notOverYetProblem(pc: PC, severity: Severity, choice: NotOverYetChoice): string | undefined {
  if (!hasNotOverYet(pc) || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax) return t('Non è Ancora Finita richiede la Maestria Juggernaut acquisita e un destinatario in grado di agire prima del danno.')
  if (!['severe', 'massive'].includes(severity)) return t('Non è Ancora Finita richiede danno Grave dopo le riduzioni di gravità.')
  if (!['hope', 'stress'].includes(choice)) return t('Scegli un solo beneficio di Non è Ancora Finita: Speranza oppure Stress.')
  if (!Number.isSafeInteger(pc.hope) || pc.hope < 0 || !Number.isSafeInteger(hopeMax(pc)) || !Number.isSafeInteger(pc.stressMax) || pc.stressMax < 1 || !Number.isSafeInteger(pc.stressMarked) || pc.stressMarked < 0 || pc.stressMarked > pc.stressMax) return t('Tracciati di Non è Ancora Finita non validi: verifica la scheda.')
}
