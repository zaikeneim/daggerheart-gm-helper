import type { Combat, PC } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { spendPcCosts, withEffects } from './effects.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadStrikeContext { id: string; actorId: string; combatId?: string; initialTargetId?: string; damage: number; roll: Pick<DualityResult, 'success' | 'crit'> }
export interface DreadStrikeRequest { targetId: string; confirmed: boolean; dealtHp: boolean }
const prefix = (id: string) => `dread:cruel-strike:${encodeURIComponent(id)}:`
const marker = (id: string, targetId: string) => `${prefix(id)}${encodeURIComponent(targetId)}`
export const dreadStrikeApplied = (pc: PC, id: string) => !!pc.effects?.some((e) => e.id.startsWith(prefix(id)))
export const dreadStrikeUsed = (pc: PC, id: string, targetId: string) => !!pc.effects?.some((e) => e.id === marker(id, targetId))

/** Conseguenza assistita dopo PF effettivi: non infligge di nuovo danni o premi del tiro. */
export function resolveDreadStrike(pcs: PC[], party: PC[], combat: Combat | null, fear: number, context: DreadStrikeContext, request: DreadStrikeRequest): { pcs?: PC[]; fear?: number; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.actorId), card = owner && activeDomainMechanic(owner, 'dread-cruel-strike')
  if (!owner || !card || !party.some((p) => p.id === owner.id) || owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) return fail(t('Carta, personaggio o gruppo non più disponibili.'))
  const blocked = cursedActionProblem(owner)
  if (blocked) return fail(blocked)
  if (!context.id || !combat || context.combatId !== combat.id || !combat.adversaries.some((a) => a.id === request.targetId)) return fail(t('Scontro o bersaglio non più disponibili.'))
  if (!Number.isSafeInteger(context.damage) || context.damage <= 0 || (context.roll.success === false && !context.roll.crit)) return fail(t('Serve il danno di un attacco riuscito.'))
  if (!request.confirmed || !request.dealtHp) return fail(t('Conferma che questo bersaglio abbia realmente subito PF da questo attacco e che il costo non sia già stato risolto.'))
  if (dreadStrikeUsed(owner, context.id, request.targetId)) return fail(t('Colpo Crudele è già risolto per questo attacco e bersaglio.'))
  if (!Number.isSafeInteger(fear) || fear < 1 || fear > 12) return fail(t('Serve almeno 1 Paura del GM da ridurre.'))
  if (!Number.isSafeInteger(owner.hope) || owner.hope < 1) return fail(t('Serve 1 Speranza disponibile.'))
  const payment = spendPcCosts(owner, { hope: 1 }, 0)
  if (!payment.pc) return fail(payment.problem)
  const clean = { ...payment.pc, effects: payment.pc.effects?.filter((e) => !e.id.startsWith('dread:cruel-strike:') || e.id.startsWith(prefix(context.id))) }
  const next = withEffects(clean, [{ id: marker(context.id, request.targetId), name: t('Colpo Crudele · bersaglio risolto'), source: 'Carta dominio', cardId: card.id, expires: 'action', conditions: [] }])
  return { pcs: pcs.map((p) => p.id === owner.id ? next : p), fear: fear - 1 }
}
