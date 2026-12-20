import type { Campaign, PC, TraitKey } from '../types.ts'
import { outcomeOf, rollDie, rollDuality, type DualityResult, type Rng } from './dice.ts'
import { nimbleFingers } from './hfHeritage.ts'
import { spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface HfOutcomeTracks { hope: number; stressMarked: number; hpMarked: number; wolfForm: boolean }
export interface HfFailureContext {
  id: string; actorId: string; rollStamp: number; roll: DualityResult; reaction: boolean; applied: boolean
  outcomeBefore: HfOutcomeTracks; outcomeAfter: HfOutcomeTracks; courageGain?: number
  /** Paura realmente aggiunta dall'esito precedente, anche con riserva GM già al massimo. */
  fearGained: number
  /** Tratto del tiro: Dita Agili vale solo per i tiri di Astuzia. */
  trait?: TraitKey | 'none'
}
export interface HfFailureRequest {
  ownerId: string; kind: 'witch-charm' | 'patron-boon' | 'nimble-fingers'; confirmed: boolean; rangeConfirmed: boolean
  /** Dita Agili rilancia soltanto il dado Speranza: Paura e d6 non servono. */
  table?: { hope: number; fear?: number; advantageDie?: number }
}
export const hfOutcomeTracks = (pc: PC): HfOutcomeTracks => ({ hope: pc.hope, stressMarked: pc.stressMarked, hpMarked: pc.hpMarked, wolfForm: !!pc.hf?.wolfForm })
const prefix = 'hf:hope-feature:'
export const hfHopeFeatureUsed = (pc: PC, id: string): boolean => !!pc.effects?.some((e) => e.id === `${prefix}${encodeURIComponent(id)}`)
export const HF_ROLL_FEATURE_COST: Record<HfFailureRequest['kind'], number> = { 'witch-charm': 3, 'patron-boon': 3, 'nimble-fingers': 2 }
/** Senza tiro indicato si assume un fallimento, come nei primi chiamanti. */
export function hfHopeFeatureOwners(pcs: PC[], actorId: string, reaction: boolean, roll?: Pick<DualityResult, 'success' | 'crit'>, trait?: TraitKey | 'none'): { id: string; kind: HfFailureRequest['kind']; name: string }[] {
  const failed = !roll || roll.success === false && !roll.crit
  return pcs.filter((p) => !p.dead && !p.unconscious && p.hpMarked < p.hpMax && !cursedActionProblem(p)).flatMap<{ id: string; kind: HfFailureRequest['kind']; name: string }>((p) => [
    ...(failed && p.classId === 'witch' && !reaction ? [{ id: p.id, kind: 'witch-charm' as const, name: t('Fascino della Strega') }] : []),
    ...(failed && p.classId === 'warlock' && p.id === actorId ? [{ id: p.id, kind: 'patron-boon' as const, name: t('Dono del Patrono') }] : []),
    ...(p.id === actorId && trait === 'finesse' && nimbleFingers(p) ? [{ id: p.id, kind: 'nimble-fingers' as const, name: t('Dita Agili') }] : []),
  ])
}

/** Rettifica lo stesso evento: revoca solo le conseguenze ordinarie realmente applicate, mai i costi del tiro. */
export function resolveHfHopeFeature(pcs: PC[], party: PC[], context: HfFailureContext, request: HfFailureRequest, rng: Rng = Math.random, campaign?: Campaign): { pcs?: PC[]; roll?: DualityResult; fearDelta?: number; note?: string; problem?: string } {
  const actor = pcs.find((p) => p.id === context.actorId), owner = pcs.find((p) => p.id === request.ownerId)
  const nimble = request.kind === 'nimble-fingers'
  if (!actor || !owner || !context.id || !context.applied || (!nimble && (context.roll.success !== false || context.roll.crit)) || request.confirmed !== true || request.rangeConfirmed !== true || !party.some((p) => p.id === actor.id) || !hfHopeFeatureOwners(party, actor.id, context.reaction, context.roll, context.trait).some((p) => p.id === owner.id && p.kind === request.kind)) return { problem: t('Conferma il tiro fallito corrente, il possessore, la portata e il consenso prima della rettifica.') }
  if (pcs.filter((p) => p.id === actor.id).length !== 1 || pcs.filter((p) => p.id === owner.id).length !== 1 || hfHopeFeatureUsed(actor, context.id)) return { problem: t('Questo evento è già stato rettificato o la scheda non è univoca.') }
  const before = context.outcomeBefore, after = context.outcomeAfter
  if (!before || !after || [before.hope, before.stressMarked, before.hpMarked, after.hope, after.stressMarked, after.hpMarked].some((v) => !Number.isSafeInteger(v) || v < 0) || typeof before.wolfForm !== 'boolean' || typeof after.wolfForm !== 'boolean' || !Number.isSafeInteger(context.fearGained) || context.fearGained < 0 || context.fearGained > 1) return { problem: t('Mancano le tracce originali delle conseguenze: risolvi la rettifica al tavolo.') }
  const courageGain = context.courageGain ?? 0
  if (!Number.isSafeInteger(courageGain) || courageGain < 0 || actor.hope < after.hope - before.hope + courageGain || actor.stressMarked !== after.stressMarked || actor.hpMarked !== after.hpMarked || !!actor.hf?.wolfForm !== after.wolfForm) return { problem: t('Le conseguenze del tiro sono cambiate: non è possibile revocarle automaticamente.') }
  const hopeSides = context.roll.hopeSides ?? 12, fearSides = context.roll.fearSides ?? 12
  if (![12, 20].includes(hopeSides) || ![12, 20].includes(fearSides) || request.table && (!Number.isInteger(request.table.hope) || request.table.hope < 1 || request.table.hope > hopeSides || !nimble && (!Number.isInteger(request.table.fear) || request.table.fear! < 1 || request.table.fear! > fearSides || !Number.isInteger(request.table.advantageDie) || request.table.advantageDie! < 1 || request.table.advantageDie! > 6))) return { problem: t('Completa i Dualità del rilancio e il d6 del vantaggio con risultati validi.') }
  if ((actor.effects?.length ?? 0) >= 100 && !actor.effects?.some((e) => e.id.startsWith(prefix))) return { problem: t('Libera uno spazio effetti per conservare la ricevuta del tiro.') }
  const restored: PC = { ...actor, hope: actor.hope - (after.hope - before.hope) - courageGain, stressMarked: before.stressMarked, hpMarked: before.hpMarked, ...(before.wolfForm !== after.wolfForm ? { hf: { ...actor.hf, wolfForm: before.wolfForm } } : {}) }
  const payer = owner.id === actor.id ? restored : owner
  const paid = spendPcCosts(payer, { hope: HF_ROLL_FEATURE_COST[request.kind] }, pcStats(payer).armorScore)
  if (!paid.pc) return { problem: paid.problem }
  let next = pcs.map((p) => p.id === actor.id ? restored : p).map((p) => p.id === owner.id ? paid.pc! : p)
  const oldFear = context.fearGained
  let roll: DualityResult
  if (request.kind === 'witch-charm') roll = { ...context.roll, withHope: false, crit: false, success: true, outcome: outcomeOf(true, false, false) }
  else if (nimble) {
    // Dita Agili: nuovo dado Speranza, stesso dado Paura, stessi modificatori e vantaggio già applicati
    const hope = request.table?.hope ?? rollDie(hopeSides, rng), crit = hope === context.roll.fear, withHope = crit || hope > context.roll.fear
    const total = hope + context.roll.fear + context.roll.modifier + context.roll.advantageApplied + context.roll.extra
    const success = context.roll.difficulty === undefined ? undefined : crit || total >= context.roll.difficulty
    roll = { ...context.roll, hope, total, crit, withHope, success, outcome: success === undefined ? undefined : outcomeOf(success, withHope, crit) }
  } else {
    // Il rilancio rinnova Dualità e vantaggio; i risultati degli altri bonus già pagati restano quelli del tiro originario.
    roll = rollDuality({ modifier: context.roll.modifier + context.roll.extra, hopeDie: hopeSides, fearDie: fearSides, advantage: 1, disadvantage: 0, difficulty: context.roll.difficulty, table: request.table && { hope: request.table.hope, fear: request.table.fear!, advantageDie: request.table.advantageDie } }, rng)
    roll = { ...roll, modifier: context.roll.modifier, extra: context.roll.extra }
  }
  const settled = settleActionOutcome(next, context.reaction ? [] : [actor.id], context.reaction ? [{ id: actor.id, roll }] : [], roll, rng, campaign)
  if (!settled.pcs) return { problem: settled.problem }
  next = settled.pcs.map((p) => p.id === actor.id ? { ...p, effects: [...(p.effects ?? []).filter((e) => !e.id.startsWith(prefix)), { id: `${prefix}${encodeURIComponent(context.id)}`, name: t('Privilegio Speranza · tiro rettificato'), source: request.kind === 'witch-charm' ? 'Fascino della Strega' : nimble ? 'Dita Agili' : 'Dono del Patrono', expires: 'manual', conditions: [] }] } : p)
  return { pcs: next, roll, fearDelta: (settled.fear ?? 0) - oldFear, note: t('{name}: {kind}; {HF_ROLL_FEATURE_COST} Speranze. Revocate le conseguenze ordinarie del risultato precedente{courageGain}; un solo evento, nessun nuovo costo del tiro.{v}', { name: owner.name, kind: request.kind === 'witch-charm' ? t('Fascino della Strega, il tiro diventa un successo con Paura') : nimble ? t('Dita Agili, nuovo dado Speranza {hope}', { hope: roll.hope }) : t('Dono del Patrono, rilancio con vantaggio'), HF_ROLL_FEATURE_COST: HF_ROLL_FEATURE_COST[request.kind], courageGain: courageGain ? t(' e la Speranza di Coraggio') : '', v: settled.notes?.length ? ` ${settled.notes.join(' ')}` : '' }) }
}
