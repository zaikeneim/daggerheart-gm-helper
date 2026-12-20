import type { PC } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { outcomeOf } from './dice.ts'
import { MAX_FEAR, MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { activeCoreCard } from './coreCardRules.ts'
import { resolveCoreCardAction } from './coreCardActions.ts'
import { hfHopeFeatureUsed, type HfFailureContext, type HfOutcomeTracks } from './hfHopeFeatures.ts'
import { clearShaken, shaken } from './rollConditions.ts'
import { nauseated } from './terraIds.ts'
import { t } from '../i18n/i18n.ts'

export interface CoreMasteryRollResult { pcs?: PC[]; fear?: number; roll?: DualityResult; note?: string; problem?: string }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const id = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 160
const int = (value: unknown, min = 0, max = 100000): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max

function validTracks(value: unknown, pc: PC, hopeMax: number): value is HfOutcomeTracks {
  return object(value) && int(value.hope, 0, hopeMax) && int(value.stressMarked, 0, pc.stressMax) && int(value.hpMarked, 0, pc.hpMax) && typeof value.wolfForm === 'boolean'
}
function validRoll(value: unknown): value is DualityResult {
  if (!object(value) || ![12, 20].includes(value.hopeSides === undefined ? 12 : value.hopeSides as number) || ![12, 20].includes(value.fearSides === undefined ? 12 : value.fearSides as number)) return false
  if (!int(value.hope, 1, (value.hopeSides as number | undefined) ?? 12) || !int(value.fear, 1, (value.fearSides as number | undefined) ?? 12) || !int(value.modifier, -100000) || !int(value.extra, -100000) || !int(value.advantageApplied, -6, 6) || !int(value.total, -300000, 300000)) return false
  if (!Array.isArray(value.advantageDice) || value.advantageDice.length > 100 || value.advantageDice.some((die) => !int(die, 1, 6)) || Math.abs(value.advantageApplied) !== (value.advantageDice.length ? Math.max(...value.advantageDice) : 0)) return false
  if (value.total !== value.hope + value.fear + value.modifier + value.extra + value.advantageApplied || value.crit !== (value.hope === value.fear) || value.withHope !== (value.hope >= value.fear)) return false
  if (value.difficulty === undefined) return value.success === undefined && value.outcome === undefined
  if (!int(value.difficulty)) return false
  const success = value.crit === true || value.total >= value.difficulty
  return value.success === success && value.outcome === outcomeOf(success, value.withHope as boolean, value.crit as boolean)
}
function validPc(pc: unknown): pc is PC {
  if (!object(pc) || !id(pc.id) || !Array.isArray(pc.domainCards) || pc.domainCards.length > 100 || pc.domainCards.some((card) => !object(card) || !id(card.id) || !object(card.card)) || new Set(pc.domainCards.map((card) => card.id)).size !== pc.domainCards.length) return false
  if (pc.effects !== undefined && (!Array.isArray(pc.effects) || pc.effects.length > 100 || pc.effects.some((effect) => !object(effect) || typeof effect.id !== 'string' || typeof effect.name !== 'string' || typeof effect.source !== 'string' || !Array.isArray(effect.conditions)))) return false
  if (pc.resources !== undefined && (!Array.isArray(pc.resources) || pc.resources.length > 100 || pc.resources.some((resource) => !object(resource) || typeof resource.id !== 'string' || typeof resource.name !== 'string' || typeof resource.source !== 'string' || !['manual', 'scene', 'rest', 'longRest', 'session'].includes(String(resource.refresh)) || !int(resource.max) || !int(resource.current, 0, resource.max)) || new Set(pc.resources.map((resource) => resource.id)).size !== pc.resources.length)) return false
  if (pc.coreCards !== undefined) {
    if (!object(pc.coreCards) || !Array.isArray(pc.coreCards.ongoing) || !Array.isArray(pc.coreCards.summons) || !Array.isArray(pc.coreCards.resolvedEvents) || pc.coreCards.resolvedEvents.length > 200 || pc.coreCards.resolvedEvents.some((event) => typeof event !== 'string' || !event.trim() || event.length > 240)) return false
  }
  return true
}

/**
 * Rettifica lo stesso tiro, senza nuovi dadi o eventi azione. eventId identifica il comando UI;
 * la ricevuta del motore resta legata al tiro originale anche se il comando viene ripresentato.
 */
export function resolveCoreMasteryArcana(pcs: PC[], fear: number, context: HfFailureContext, eventId: string, confirmed: boolean): CoreMasteryRollResult {
  const fail = (problem: string): CoreMasteryRollResult => ({ problem })
  if (!Array.isArray(pcs) || !pcs.length || pcs.some((pc) => !validPc(pc)) || new Set(pcs.map((pc) => pc.id)).size !== pcs.length || !int(fear, 0, MAX_FEAR) || !object(context) || !id(context.id) || !id(context.actorId) || !int(context.rollStamp, 1, Number.MAX_SAFE_INTEGER) || !id(eventId) || confirmed !== true || context.applied !== true || typeof context.reaction !== 'boolean') return fail(t('Conferma il tiro corrente, il personaggio e l’evento della rettifica.'))
  const actor = pcs.find((pc) => pc.id === context.actorId)
  if (!actor || actor.dead || actor.unconscious || !int(actor.hpMax, 1) || !int(actor.hpMarked, 0, actor.hpMax - 1) || !int(actor.stressMax) || !int(actor.stressMarked, 0, actor.stressMax) || !int(actor.scars) || !int(actor.hope)) return fail(t('Personaggio o tracce non disponibili per la rettifica.'))
  if (!validRoll(context.roll)) return fail(t('Il tiro originale non è coerente con dadi, modificatori ed esito registrati.'))
  if (hfHopeFeatureUsed(actor, context.id)) return fail(t('Questo tiro è già stato rettificato da un altro privilegio.'))
  const card = activeCoreCard(actor, 'arcanaTouched')
  if (!card) return fail(t('Padronanza dell’Arcano non è in dotazione.'))
  let hopeMax: number
  try { hopeMax = Math.max(0, MAX_HOPE - actor.scars) + companionHopeBonus(actor) } catch { return fail(t('Limite della Speranza non verificabile.')) }
  if (!int(hopeMax) || !int(actor.hope, 0, hopeMax) || !validTracks(context.outcomeBefore, actor, hopeMax) || !validTracks(context.outcomeAfter, actor, hopeMax) || !int(context.fearGained, 0, 1)) return fail(t('Mancano le tracce originali delle conseguenze ordinarie.'))
  const before = context.outcomeBefore, after = context.outcomeAfter, original = context.roll, courage = context.courageGain ?? 0
  if (!int(courage, 0, hopeMax) || courage > 0 && (original.withHope || original.success !== false) || actor.stressMarked !== after.stressMarked || actor.hpMarked !== after.hpMarked || !!actor.hf?.wolfForm !== after.wolfForm) return fail(t('Le conseguenze del tiro sono cambiate: rettifica automatica non disponibile.'))
  const hopeGained = after.hope - before.hope
  if ((!original.crit && !int(hopeGained, 0, 1)) || (context.reaction || !original.withHope) && hopeGained !== 0 || (context.reaction || original.withHope) && context.fearGained !== 0 || !original.crit && actor.hope < hopeGained + courage || fear < context.fearGained) return fail(t('Premi ordinari non coerenti con l’esito originale.'))
  if (context.reaction && (before.stressMarked !== after.stressMarked || before.hpMarked !== after.hpMarked || before.wolfForm !== after.wolfForm)) return fail(t('Una reazione non applica recuperi o costi Stress ordinari.'))
  // Un critico resta identico dopo lo scambio: conserva anche eventuali benefici contestuali già risolti.
  if (!original.crit && !context.reaction) {
    const oldStress = before.wolfForm && original.withHope ? 1 : 0
    const expectedStress = Math.min(actor.stressMax, before.stressMarked + oldStress)
    const expectedHp = Math.min(actor.hpMax, before.hpMarked + Math.max(0, before.stressMarked + oldStress - actor.stressMax))
    const expectedWolf = before.wolfForm && !(oldStress > 0 && expectedStress >= actor.stressMax)
    if (after.stressMarked !== expectedStress || after.hpMarked !== expectedHp || after.wolfForm !== expectedWolf) return fail(t('Le tracce includono conseguenze ulteriori: conserva la risoluzione del tavolo.'))
    if (original.withHope && hopeGained === 0 && before.hope < hopeMax && !nauseated(actor)) return fail(t('La Speranza originale è stata sostituita o Scosso è già stato rimosso: manca la fonte da ripristinare.'))
    if (!original.withHope && before.wolfForm && before.stressMarked + 1 >= actor.stressMax) return fail(t('Il nuovo esito richiederebbe Furia Ululante: risolvi questa conseguenza al tavolo prima della rettifica.'))
  }
  const restored: PC = original.crit ? actor : {
    ...actor, hope: actor.hope - hopeGained - courage, stressMarked: before.stressMarked, hpMarked: before.hpMarked,
    ...(before.wolfForm !== after.wolfForm ? { hf: { ...actor.hf, wolfForm: before.wolfForm } } : {}),
  }
  const base = pcs.map((pc) => pc.id === actor.id ? restored : pc)
  let changed: ReturnType<typeof resolveCoreCardAction>
  try {
    changed = resolveCoreCardAction(base, null, fear, { ownerId: actor.id, cardId: card.id, kind: 'MasteryArcanaSwap', hopeDie: original.hope, fearDie: original.fear, eventId: `${context.id}:arcana-swap`, confirmed: true }, () => { throw new Error(t('Rettifica senza RNG')) })
  } catch { return fail(t('Impossibile risolvere la rettifica senza ulteriori dadi; nessun utilizzo consumato.')) }
  if (!changed.pcs || !changed.reaction?.duality || changed.fear === undefined) return fail(changed.problem ?? t('Padronanza dell’Arcano non disponibile.'))
  const duality = changed.reaction.duality, crit = duality.hope === duality.fear, withHope = crit || duality.hope > duality.fear
  const roll: DualityResult = { ...original, hope: duality.hope, fear: duality.fear, crit, withHope, ...(original.success === undefined ? {} : { outcome: outcomeOf(original.success, withHope, crit) }) }
  let result = changed.pcs
  if (!original.crit && !context.reaction && withHope) {
    result = result.map((pc) => {
      if (pc.id !== actor.id) return pc
      const rewarded = shaken(pc) ? clearShaken(pc) : nauseated(pc) ? pc : { ...pc, hope: Math.min(hopeMax, pc.hope + 1) }
      return before.wolfForm ? { ...rewarded, stressMarked: rewarded.stressMarked + 1 } : rewarded
    })
  }
  const nextFear = original.crit ? changed.fear : Math.max(0, Math.min(MAX_FEAR, changed.fear - context.fearGained + (!context.reaction && !withHope ? 1 : 0)))
  return { pcs: result, fear: nextFear, roll, note: t('{name}: Padronanza dell’Arcano, Dualità scambiati; riconciliate soltanto le conseguenze ordinarie del tiro originale. Costi del tiro conservati, nessun nuovo evento azione.', { name: actor.name }) }
}
