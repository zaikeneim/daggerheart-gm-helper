import { cursedActionProblem } from './pcAction.ts'
import type { Combat, PC } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { spendHfCosts } from './hopeFearCosts.ts'
import { pcStats } from './equipment.ts'
import { markAdversaryStress } from './adversaryEffects.ts'
import { withEffects } from './effects.ts'
import { t } from '../i18n/i18n.ts'

export interface HumiliateContext { id: string; actorId: string; combatId?: string; reaction: boolean; roll: Pick<DualityResult, 'success' | 'withHope' | 'crit'> }
export interface HumiliateRequest { targetId: string; favor: number; confirmed: boolean; successConfirmed: boolean }
export interface HumiliateReport { favor: number; stress: number; hp: number; defeated: boolean }
const marker = (id: string) => `hf:humiliate:${id}`
export function canHumiliate(pc: PC): boolean {
  return subclassOf(pc, 'warlock') === "Patto dell'Ira" && classStage(pc, 'warlock') !== 'foundation' && !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax
}
export const humiliateUsed = (pc: PC, id: string) => !!pc.effects?.some((e) => e.id === marker(id))

/** Conseguenza del tiro già risolto, non un nuovo attacco o una nuova assegnazione di premi. */
export function resolveHumiliate(pcs: PC[], party: PC[], combat: Combat | null, context: HumiliateContext, request: HumiliateRequest): { pcs?: PC[]; combat?: Combat; report?: HumiliateReport; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.actorId)
  if (!owner || !party.some((p) => p.id === owner.id) || !canHumiliate(owner)) return fail(t('Serve il Patto dell’Ira con Specializzazione acquisita e un personaggio in grado di agire nel gruppo attivo.'))
  const blocked = cursedActionProblem(owner)
  if (blocked) return fail(blocked)
  if (!context.id || context.reaction || (!context.roll.withHope && !context.roll.crit) || (context.roll.success === false && !context.roll.crit)) return fail(t('Serve un tiro azione riuscito con Speranza: nessun costo applicato.'))
  if (!request.confirmed || (context.roll.success === undefined && !context.roll.crit && !request.successConfirmed)) return fail(t('Conferma successo, bersaglio e momento dell’effetto non ancora risolto.'))
  if (humiliateUsed(owner, context.id)) return fail(t('Umilia i Miei Nemici è già stato risolto per questo tiro.'))
  const enemy = combat?.adversaries.find((a) => a.id === request.targetId && !a.defeated)
  if (!combat || combat.id !== context.combatId || !enemy) return fail(t('Scontro o bersaglio non più disponibili: nessun costo applicato.'))
  if (!Number.isSafeInteger(request.favor) || request.favor < 1) return fail(t('Scegli una quantità positiva e intera di Favori.'))
  if (!Number.isSafeInteger(enemy.stressMarked) || !Number.isSafeInteger(enemy.template.stress) || enemy.stressMarked < 0 || enemy.stressMarked > enemy.template.stress) return fail(t('Stress del bersaglio non valido: verifica la scheda prima di risolvere.'))
  if (!Number.isSafeInteger(enemy.hpMarked) || !Number.isSafeInteger(enemy.template.hp) || enemy.hpMarked < 0 || enemy.hpMarked >= enemy.template.hp) return fail(t('PF o stato di sconfitta del bersaglio non validi: nessun costo applicato.'))
  const paid = spendHfCosts(owner, { favor: request.favor }, pcStats(owner).armorScore)
  if (!paid.pc) return fail(paid.problem ?? t('Favore insufficiente.'))
  const nextEnemy = markAdversaryStress(enemy, request.favor)
  // Un solo riferimento all'evento; nessuna accumulazione di segnalini storici o testo del manuale.
  const clean = { ...paid.pc, effects: paid.pc.effects?.filter((e) => !e.id.startsWith('hf:humiliate:')) }
  const nextOwner = withEffects(clean, [{ id: marker(context.id), name: t('Umilia i Miei Nemici · risolto'), source: 'Hope & Fear', conditions: [], expires: 'action' }])
  return {
    pcs: pcs.map((p) => p.id === owner.id ? nextOwner : p),
    combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? nextEnemy : a) },
    report: { favor: request.favor, stress: nextEnemy.stressMarked - enemy.stressMarked, hp: nextEnemy.hpMarked - enemy.hpMarked, defeated: nextEnemy.defeated },
  }
}
