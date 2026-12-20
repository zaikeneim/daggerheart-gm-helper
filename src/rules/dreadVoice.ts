import type { AdversaryInstance, Combat, PC } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { withEffects } from './effects.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadVoicePlan {
  actorId: string
  combatId: string
  cardId: string
  targetId: string
  spellcast: boolean
  visibleAtRoll: boolean
}
export interface DreadVoicePreparation { targetId: string; visible: boolean; spellcast: boolean; reaction: boolean; applied: boolean; attack: boolean }
export interface DreadVoiceContext extends DreadVoicePlan { id: string; reaction: boolean; roll: Pick<DualityResult, 'success' | 'crit'> }
export interface DreadVoiceRequest { confirmed: boolean; successConfirmed: boolean }
export interface DreadVoiceReport { stress: number; hp: number; defeated: boolean; targetLabel: string }

const usedPrefix = 'dread:voice-of-terror:used:'
const marker = (id: string) => `${usedPrefix}${encodeURIComponent(id)}`
const capable = (pc: PC) => !pc.dead && !pc.unconscious && Number.isSafeInteger(pc.hpMax) && pc.hpMax > 0 && Number.isSafeInteger(pc.hpMarked) && pc.hpMarked >= 0 && pc.hpMarked < pc.hpMax
const validTarget = (a: AdversaryInstance) => !a.defeated && Number.isSafeInteger(a.template.hp) && a.template.hp > 0 && Number.isSafeInteger(a.hpMarked) && a.hpMarked >= 0 && a.hpMarked < a.template.hp && Number.isSafeInteger(a.template.stress) && a.template.stress >= 0 && Number.isSafeInteger(a.stressMarked) && a.stressMarked >= 0 && a.stressMarked <= a.template.stress

export const dreadVoiceUsed = (pc: PC, id: string): boolean => !!pc.effects?.some((e) => e.id === marker(id))

/** Scelta esplicita prima del tiro: conserva solo identità, bersaglio e presupposti. */
export function prepareDreadVoice(pc: PC, combat: Combat | null, request: DreadVoicePreparation): { plan?: DreadVoicePlan; problem?: string } {
  const card = activeDomainMechanic(pc, 'dread-voice-of-terror')
  if (!capable(pc) || !card) return { problem: t('Serve Voce del Terrore attiva in dotazione e un personaggio in grado di agire.') }
  if (request.spellcast !== true || request.reaction !== false || request.applied !== true || request.attack !== false) return { problem: t('Voce del Terrore richiede il proprio Tiro Incantesimo, con Applica Speranza/Paura attivo.') }
  if (request.visible !== true) return { problem: t('Conferma che il bersaglio sia visibile quando lanci Voce del Terrore.') }
  const target = combat?.adversaries.find((a) => a.id === request.targetId)
  if (!combat?.id || !target || !validTarget(target)) return { problem: t('Scegli un avversario disponibile nello scontro, con PF e Stress validi.') }
  return { plan: { actorId: pc.id, combatId: combat.id, cardId: card.id, targetId: target.id, spellcast: true, visibleAtRoll: true } }
}

/** Un’unica conseguenza sul bersaglio fissato; nessun nuovo tiro, costo o premio. */
export function resolveDreadVoice(pcs: PC[], party: PC[], combat: Combat | null, context: DreadVoiceContext, request: DreadVoiceRequest): { pcs?: PC[]; combat?: Combat; report?: DreadVoiceReport; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.actorId)
  const card = owner && activeDomainMechanic({ domainCards: owner.domainCards.filter((d) => d.id === context.cardId) }, 'dread-voice-of-terror')
  if (!owner || !capable(owner) || !party.some((p) => p.id === owner.id) || !card) return fail(t('Carta scelta, personaggio o gruppo non più disponibili.'))
  if (!context.id || context.spellcast !== true || context.visibleAtRoll !== true || context.reaction !== false) return fail(t('Serve il Tiro Incantesimo di Voce del Terrore preparato contro un bersaglio visibile.'))
  if (context.roll.crit !== true && context.roll.success !== true && !(context.roll.success === undefined && request.successConfirmed === true)) return fail(t('Serve il successo di questo Tiro Incantesimo; senza Difficoltà, confermalo al tavolo.'))
  if (request.confirmed !== true) return fail(t('Conferma bersaglio, momento ed effetto non ancora risolto.'))
  if (dreadVoiceUsed(owner, context.id)) return fail(t('Voce del Terrore è già stata risolta per questo tiro.'))
  const target = combat?.adversaries.find((a) => a.id === context.targetId)
  if (!combat?.id || combat.id !== context.combatId || !target || !validTarget(target)) return fail(t('Scontro o bersaglio non più disponibili, oppure PF o Stress non validi.'))

  const nextTarget = withAdversaryEffect(markAdversaryStress(target, 1), {
    id: `dread:voice-of-terror:source:${encodeURIComponent(owner.id)}:${encodeURIComponent(card.id)}`,
    name: t('Voce del Terrore · Trattenuto temporaneo'),
    source: `${owner.name} · Carta dominio`,
    conditions: ['restrained'],
  })
  const clean = { ...owner, effects: owner.effects?.filter((e) => !e.id.startsWith(usedPrefix)) }
  const nextOwner = withEffects(clean, [{ id: marker(context.id), name: t('Voce del Terrore · risolta'), source: 'Carta dominio', cardId: card.id, conditions: [], expires: 'action' }])
  return {
    pcs: pcs.map((p) => p.id === owner.id ? nextOwner : p),
    combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? nextTarget : a) },
    report: { stress: nextTarget.stressMarked - target.stressMarked, hp: nextTarget.hpMarked - target.hpMarked, defeated: nextTarget.defeated, targetLabel: target.label },
  }
}
