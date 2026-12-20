import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { rollDie, type DualityResult, type Rng } from './dice.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { withEffects } from './effects.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadTerrorPlan { actorId: string; combatId: string; cardId: string; targetId: string; spellcast: boolean; nearAtRoll: boolean }
export interface DreadTerrorPreparation { targetId: string; near: boolean; spellcast: boolean; reaction: boolean; applied: boolean; attack: boolean }
export interface DreadTerrorContext extends DreadTerrorPlan { id: string; reaction: boolean; roll: Pick<DualityResult, 'success' | 'crit' | 'withHope'> }
export interface DreadTerrorRequest { confirmed: boolean; successConfirmed: boolean; stressDie?: number; push: boolean }
export interface DreadTerrorReport { targetLabel: string; stressRoll: number; stress: number; hp: number; defeated: boolean; vulnerable: boolean; pushed: boolean }

const usedPrefix = 'dread:terrify:used:'
const marker = (id: string) => `${usedPrefix}${encodeURIComponent(id)}`
const capable = (pc: PC) => !pc.dead && !pc.unconscious && Number.isSafeInteger(pc.hpMax) && pc.hpMax > 0 && Number.isSafeInteger(pc.hpMarked) && pc.hpMarked >= 0 && pc.hpMarked < pc.hpMax
const validTarget = (a: AdversaryInstance) => !a.defeated && Number.isSafeInteger(a.template.hp) && a.template.hp > 0 && Number.isSafeInteger(a.hpMarked) && a.hpMarked >= 0 && a.hpMarked < a.template.hp && Number.isSafeInteger(a.template.stress) && a.template.stress >= 0 && Number.isSafeInteger(a.stressMarked) && a.stressMarked >= 0 && a.stressMarked <= a.template.stress

export const dreadTerrorUsed = (pc: PC, id: string): boolean => !!pc.effects?.some((e) => e.id === marker(id))

/** Scelta prima del tiro: il GM conferma la distanza, senza richiedere visibilità. */
export function prepareDreadTerror(pc: PC, combat: Combat | null, request: DreadTerrorPreparation): { plan?: DreadTerrorPlan; problem?: string } {
  const card = activeDomainMechanic(pc, 'dread-terrify')
  if (!capable(pc) || !card) return { problem: t('Serve Terrorizzare attivo in dotazione e un personaggio in grado di agire.') }
  if (request.spellcast !== true || request.reaction !== false || request.applied !== true || request.attack !== false) return { problem: t('Terrorizzare richiede il proprio Tiro Incantesimo, con Applica Speranza/Paura attivo.') }
  if (request.near !== true) return { problem: t('Conferma che il bersaglio sia entro Ravvicinata quando lanci Terrorizzare.') }
  const target = combat?.adversaries.find((a) => a.id === request.targetId)
  if (!combat?.id || !target || !validTarget(target)) return { problem: t('Scegli un avversario disponibile nello scontro, con PF e Stress validi.') }
  return { plan: { actorId: pc.id, combatId: combat.id, cardId: card.id, targetId: target.id, spellcast: true, nearAtRoll: true } }
}

/** Un solo pacchetto di Stress; spinta assistita senza simulare posizioni. */
export function resolveDreadTerror(pcs: PC[], party: PC[], combat: Combat | null, context: DreadTerrorContext, request: DreadTerrorRequest, rng: Rng = Math.random): { pcs?: PC[]; combat?: Combat; report?: DreadTerrorReport; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.actorId)
  const card = owner && activeDomainMechanic({ domainCards: owner.domainCards.filter((d) => d.id === context.cardId) }, 'dread-terrify')
  if (!owner || !capable(owner) || !party.some((p) => p.id === owner.id) || !card) return fail(t('Carta scelta, personaggio o gruppo non più disponibili.'))
  if (!context.id || context.spellcast !== true || context.nearAtRoll !== true || context.reaction !== false) return fail(t('Serve il Tiro Incantesimo di Terrorizzare preparato contro un bersaglio entro Ravvicinata.'))
  if (typeof context.roll.withHope !== 'boolean' || (context.roll.crit !== true && context.roll.success !== true && !(context.roll.success === undefined && request.successConfirmed === true))) return fail(t('Serve il successo di questo Tiro Incantesimo; senza Difficoltà, confermalo al tavolo.'))
  if (request.confirmed !== true || typeof request.push !== 'boolean') return fail(t('Conferma bersaglio, momento ed eventuale spinta lontano dall’incantatore.'))
  if (dreadTerrorUsed(owner, context.id)) return fail(t('Terrorizzare è già stato risolto per questo tiro.'))
  const target = combat?.adversaries.find((a) => a.id === context.targetId)
  if (!combat?.id || combat.id !== context.combatId || !target || !validTarget(target)) return fail(t('Scontro o bersaglio non più disponibili, oppure PF o Stress non validi.'))
  if (request.stressDie !== undefined && (!Number.isSafeInteger(request.stressDie) || request.stressDie < 1 || request.stressDie > 4)) return fail(t('Inserisci un d4 Stress intero da 1 a 4, oppure lascia vuoto per tirarlo.'))

  const stressRoll = request.stressDie ?? rollDie(4, rng)
  if (!Number.isSafeInteger(stressRoll) || stressRoll < 1 || stressRoll > 4) return fail(t('Il d4 Stress non ha prodotto un risultato valido.'))
  const vulnerable = !context.roll.withHope && !context.roll.crit
  let nextTarget = markAdversaryStress(target, stressRoll)
  if (vulnerable) nextTarget = withAdversaryEffect(nextTarget, { id: `dread:terrify:source:${encodeURIComponent(owner.id)}:${encodeURIComponent(card.id)}`, name: t('Terrorizzare · Vulnerabile temporaneo'), source: `${owner.name} · Carta dominio`, conditions: ['vulnerable'] })
  const clean = { ...owner, effects: owner.effects?.filter((e) => !e.id.startsWith(usedPrefix)) }
  const nextOwner = withEffects(clean, [{ id: marker(context.id), name: t('Terrorizzare · risolto'), source: 'Carta dominio', cardId: card.id, conditions: [], expires: 'action' }])
  return {
    pcs: pcs.map((p) => p.id === owner.id ? nextOwner : p),
    combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? nextTarget : a) },
    report: { targetLabel: target.label, stressRoll, stress: nextTarget.stressMarked - target.stressMarked, hp: nextTarget.hpMarked - target.hpMarked, defeated: nextTarget.defeated, vulnerable, pushed: request.push },
  }
}
