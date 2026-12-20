import type { PC } from '../types.ts'
import { hfOf } from './hopeFear.ts'
import { t } from '../i18n/i18n.ts'

/** Il consenso riguarda il destinatario della cura, anche quando la mossa è di un alleato. */
export function reanimatedRestProblem(pcs: PC[], targetIds: string[], remains: Record<string, boolean> = {}): string | undefined {
  for (const id of new Set(targetIds)) {
    const target = pcs.find((p) => p.id === id)
    if (!target || target.dead || hfOf(target).transformation !== 'reanimated') continue
    if (!Number.isSafeInteger(target.hpMarked) || target.hpMarked < 0) return t('{name}: PF non validi prima del recupero del Rianimato.', { name: target.name })
    if (target.hpMarked > 0 && remains[id] !== true) return t('{name}: conferma l’accesso a resti recenti per recuperare PF durante il riposo.', { name: target.name })
  }
}
