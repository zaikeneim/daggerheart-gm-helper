import type { PC } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { spendPcCosts, withEffects } from './effects.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadRecoveryContext { id: string; actorId: string; roll: Pick<DualityResult, 'withHope' | 'crit'> }
const marker = (id: string) => `dread:unnatural-flesh:${id}`
export const dreadRecoveryUsed = (pc: PC, id: string) => !!pc.effects?.some((e) => e.id === marker(id))
/** Tiro azione o reazione: soltanto il costo della carta, senza ripetere premi e conseguenze. */
export function recoverDreadArmor(pcs: PC[], party: PC[], context: DreadRecoveryContext, confirmed: boolean): { pcs?: PC[]; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.actorId), card = owner && activeDomainMechanic(owner, 'dread-unnatural-flesh')
  if (!owner || !party.some((p) => p.id === owner.id) || !card || owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) return fail(t('Carta, personaggio o gruppo non più disponibili.'))
  const blocked = cursedActionProblem(owner)
  if (blocked) return fail(blocked)
  if (!confirmed || !context.id || context.roll.withHope || context.roll.crit) return fail(t('Conferma il tiro con Paura e il recupero non ancora applicato.'))
  if (dreadRecoveryUsed(owner, context.id)) return fail(t('Il recupero è già stato risolto per questo tiro.'))
  if (!Number.isSafeInteger(owner.armorMarked) || owner.armorMarked < 1) return fail(t('Serve almeno una Casella Armatura segnata.'))
  if (!Number.isSafeInteger(owner.hope) || owner.hope < 2) return fail(t('Servono 2 Speranze disponibili.'))
  const paid = spendPcCosts(owner, { hope: 2 }, 0)
  if (!paid.pc) return fail(paid.problem)
  const clean = { ...paid.pc, armorMarked: paid.pc.armorMarked - 1, effects: paid.pc.effects?.filter((e) => !e.id.startsWith('dread:unnatural-flesh:')) }
  const next = withEffects(clean, [{ id: marker(context.id), name: t('Carni Innaturali · recupero risolto'), source: 'Carta dominio', cardId: card.id, expires: 'action', conditions: [] }])
  return { pcs: pcs.map((p) => p.id === owner.id ? next : p) }
}
