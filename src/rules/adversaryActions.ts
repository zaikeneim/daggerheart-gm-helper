import type { AdversaryInstance, Combat } from '../types.ts'
import { applyEvolution, evolutionFeature, evolutionProblem, type AdversaryEvolution } from './adversaryPools.ts'
import { colossusOf, reconcileColossi } from './colossusCombat.ts'
import { weredragonFeatureProblem } from './weredragon.ts'
import { tickBeastPoison } from './beastformFeatures.ts'
import { t } from '../i18n/i18n.ts'

export function activationLimit(a: AdversaryInstance): number {
  const explicit = a.template.activationLimit
  if (Number.isSafeInteger(explicit) && explicit! >= 1 && explicit! <= 20) return explicit!
  const name = a.template.features.map((f) => f.name).find((s) => /^(?:inesorabile|relentless)\s*\(\d+\)/i.test(s))
  return name ? Math.max(1, Math.min(20, Number(name.match(/\((\d+)\)/)?.[1]) || 1)) : 1
}
export const isSlow = (a: AdversaryInstance) => a.template.slow ?? a.template.features.some((f) => /^(?:lento|slow)\b/i.test(f.name))
export const activationCount = (a: AdversaryInstance) => Math.max(0, a.activations ?? Number(a.acted))
export const gmActivationCount = (c: Combat) => c.gmActivations ?? c.adversaries.reduce((n, a) => n + activationCount(a), 0)
export const hasOpenSpotlight = (c: Combat, id: string) => c.spotlightOwnerId === id && !!c.adversaries.find((a) => a.id === id)?.activationOpen
export interface AdversaryActionRequest {
  mode: 'spotlight' | 'action' | 'reaction' | 'passive'; fear?: number; stress?: number; featureName?: string
  groupIds?: string[]; confirmed?: boolean; overrideReason?: string
  poolId?: string; poolCost?: number; evolution?: AdversaryEvolution
}
export interface AdversaryActionResult { combat?: Combat; fear?: number; spent?: number; prepared?: boolean; note?: string; problem?: string }

/** Paura dei riflettori, costo della caratteristica e Stress pagati insieme, mai oltre disponibilità. */
export function resolveAdversaryAction(combat: Combat, fear: number, id: string, request: AdversaryActionRequest): AdversaryActionResult {
  const actor = combat.adversaries.find((a) => a.id === id && (!a.defeated || request.evolution))
  if (!actor) return { problem: t('Avversario non disponibile.') }
  const locked = weredragonFeatureProblem(actor, request.featureName)
  if (locked) return { problem: locked }
  if (['action', 'reaction'].includes(request.mode) && colossusOf(combat, id)?.brokenIds.includes(id)) return { problem: t('Segmento Spezzato: non può usare azioni o reazioni finché il GM non rimuove Spezzato.') }
  if (!['spotlight', 'action', 'reaction', 'passive'].includes(request.mode) || [request.fear ?? 0, request.stress ?? 0].some((n) => !Number.isSafeInteger(n) || n < 0)) return { problem: t('Costi non validi.') }
  if (request.mode === 'spotlight' && (request.evolution || (request.poolCost ?? 0) > 0)) return { problem: t('Riflettori non esegue una caratteristica: usa azione o reazione per Accumulo ed Evoluzione.') }
  const poolCost = request.poolCost ?? 0, pool = combat.pools?.find((p) => p.id === request.poolId)
  if (!Number.isSafeInteger(poolCost) || poolCost < 0 || (poolCost > 0 && !request.poolId) || (request.poolId && (!pool || !pool.memberIds.includes(id) || !request.confirmed || pool.value < poolCost))) return { problem: t('Accumulo non disponibile per questo avversario, conferma assente o gettoni insufficienti.') }
  if (request.mode !== 'spotlight' && actor.template.features.some((f) => f.name === request.featureName && evolutionFeature(f)) && !request.evolution) return { problem: t('Conferma e configura l’Evoluzione, non soltanto i costi.') }
  if (request.evolution) {
    const problem = evolutionProblem(actor, request.evolution, !!request.confirmed)
    if (problem) return { problem }
  }
  const override = !!request.overrideReason?.trim(), open = hasOpenSpotlight(combat, id)
  const activate = request.mode === 'spotlight' || (request.mode === 'action' && !open)
  if (request.mode === 'spotlight' && open && !override) return { problem: t('Riflettori già disponibili: usa un’azione prima di una nuova attivazione.') }
  if (activate && activationCount(actor) >= activationLimit(actor) && !override) return { problem: t('Limite di attivazioni raggiunto in questo turno GM.') }
  const preparing = activate && isSlow(actor) && !actor.slowReady
  if (preparing && request.mode !== 'spotlight') return { problem: t('Lento: usa prima Riflettori per preparare l’avversario. Nessun costo della caratteristica pagato.') }
  const groupIds = request.groupIds ?? []
  if (groupIds.length && (request.mode !== 'action' || actor.template.type !== 'Minion' || !request.confirmed || new Set(groupIds).size !== groupIds.length || !groupIds.includes(id))) return { problem: t('Attacco in Massa: conferma gregari e portata, includendo chi inizia.') }
  if (groupIds.some((key) => { const a = combat.adversaries.find((p) => p.id === key); return !a || a.defeated || a.template.id !== actor.template.id || (key !== id && activationCount(a) >= activationLimit(a)) })) return { problem: t('Un gregario è sconfitto, diverso o non può più essere reso protagonista.') }
  const spotlightCost = activate && gmActivationCount(combat) > 0 ? 1 : 0
  const cost = spotlightCost + (request.fear ?? 0)
  if (cost > fear) return { problem: t('Servono {cost} Paure ({spotlightCost} riflettori + {fear} caratteristica/Esperienza).', { cost, spotlightCost, fear: request.fear ?? 0 }) }
  if ((request.stress ?? 0) > actor.template.stress - actor.stressMarked) return { problem: t('Stress dell’avversario insufficiente: nessun costo pagato.') }
  const others = groupIds.filter((key) => key !== id)
  let adversaries = combat.adversaries.map((a) => {
    if (a.id === id) return { ...a, acted: a.acted || activate, activations: activationCount(a) + Number(activate), activationOpen: request.mode === 'reaction' || request.mode === 'passive' ? a.activationOpen : request.mode === 'spotlight' && !preparing, slowReady: preparing ? true : activate && isSlow(a) ? false : a.slowReady, stressMarked: a.stressMarked + (request.stress ?? 0) }
    if (others.includes(a.id)) return { ...a, acted: true, activations: activationCount(a) + 1, activationOpen: false }
    return activate ? { ...a, activationOpen: false } : a
  })
  if (request.evolution) adversaries = adversaries.map((a) => a.id === id ? applyEvolution(a, request.evolution!) : a)
  if (request.mode === 'action' || request.mode === 'reaction') adversaries = adversaries.map((a) => a.id === id || others.includes(a.id) ? tickBeastPoison(a) : a)
  return { combat: reconcileColossi(combat, { ...combat, adversaries, ...(request.poolId ? { pools: combat.pools!.map((p) => p.id === request.poolId ? { ...p, value: p.value - poolCost } : p) } : {}), gmActivations: gmActivationCount(combat) + Number(activate) + others.length, spotlightOwnerId: request.mode === 'reaction' || request.mode === 'passive' ? combat.spotlightOwnerId : request.mode === 'spotlight' && !preparing ? id : null }), fear: fear - cost, spent: cost, prepared: preparing,
    note: t('{label}: {preparing}, {spotlightCost} Paura riflettori + {fear} Paura capacità/Esperienza, {stress} Stress{pool}{evolution}{override}', { label: actor.label, preparing: preparing ? t('prepara Lento') : request.featureName ?? request.mode, spotlightCost, fear: request.fear ?? 0, stress: request.stress ?? 0, pool: pool ? t(', {poolCost} gettoni {name}', { poolCost, name: pool.name }) : '', evolution: request.evolution ? t('; Evoluzione 1/scena: libera {healHp} PF e {clearStress} Stress{template}', { healHp: request.evolution.healHp, clearStress: request.evolution.clearStress, template: request.evolution.template ? t(', scheda {name}', { name: request.evolution.template.name }) : '' }) : '', override: override ? t(' · eccezione GM: {trim}', { trim: request.overrideReason!.trim() }) : '' }) }
}

/** Il gettone Lento sopravvive al cambio di turno; non i riflettori o il loro conteggio. */
export function resetGmTurn(combat: Combat): Combat {
  return { ...combat, gmActivations: 0, spotlightOwnerId: null, adversaries: combat.adversaries.map((a) => ({ ...a, acted: false, activations: 0, activationOpen: false })) }
}
