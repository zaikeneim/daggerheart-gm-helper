import type { Campaign, PC } from '../types.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { spellcastChoices } from './classAccess.ts'
import { challengeAvailable, classRollAdvantage, experiencePlan } from './classRoll.ts'
import { domainLabel } from './constants.ts'
import type { CooperativeActor } from './cooperation.ts'
import { outcomeOf, rollDuality, type DualityResult, type Rng } from './dice.ts'
import { spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { pcsInPlay } from './party.ts'
import { budgetRitual, celebrantProblem, HOPE_DISCOUNT, RITUAL_POWERS, ritualDomains, ritualStateProblem, type RitualBudget, type RitualOutcome, type RitualRecord, type RitualsState } from './rituals.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t, tn } from '../i18n/i18n.ts'

export interface RitualActorInput extends CooperativeActor { experiences: number[] }
export interface RitualActivationRequest {
  /** Co-celebranti: PG con il Dominio del rituale, ognuno paga almeno 1 Stress */
  coIds: string[]
  /** Stress pagato da celebrante e co-celebranti, nello stesso ordine: almeno 1 a testa, somma pari al costo */
  shares: number[]
  /** Partecipante che spende 2 Speranze per ridurre di 1 lo Stress totale, una volta per rito */
  hopeDiscountBy?: string
  /** Tiro d'Azione di Gruppo: ogni co-celebrante fa una reazione, +1 se riesce, −1 se fallisce */
  group: boolean
  reactionDifficulty: number
  catalyst?: { ownerId: string; resourceId: string; confirmed: boolean }
  anchor?: { limit: number; description: string; confirmed: boolean }
  confirmed: boolean
  /** Il celebrante e, nel Tiro di Gruppo, i co-celebranti nello stesso ordine */
  actors: RitualActorInput[]
}
export interface RitualActivationPlan {
  budget: RitualBudget
  /** Stress totale dopo l'eventuale riduzione con la Speranza */
  stress: number
  allocations: { id: string; stress: number; hope: number }[]
  actors: RitualActorInput[]
  preview: { id: string; modifier: number; advantage: number; disadvantage: number; hopeDie: number; difficulty: number }[]
  catalystName: string
}
const CATALYST_SOURCE = 'Rituali: catalizzatore'
const CATALYST_PREFIX = 'ritual:catalyst:'
const integer = (n: unknown, min = 0): n is number => Number.isSafeInteger(n) && (n as number) >= min
const text = (s: unknown): s is string => typeof s === 'string' && !!s.trim()
const available = (pc: PC) => !pc.dead && !pc.unconscious && integer(pc.hpMax, 1) && integer(pc.hpMarked) && pc.hpMarked < pc.hpMax
const inPlay = (pcs: PC[], campaign?: Campaign) => campaign ? pcsInPlay(pcs, campaign) : pcs

/** Conserva soltanto gli attori: modifiche a schede estranee non invalidano l'esito pagato. */
export const ritualPaidSignature = (pcs: PC[], actorIds: string[]): string => JSON.stringify(actorIds.map((id) => pcs.filter((p) => p.id === id)))

/** Divisione proposta: 1 Stress a ogni co-celebrante, il resto al celebrante */
export function defaultShares(stress: number, coCount: number): number[] {
  return [Math.max(1, stress - coCount), ...Array.from({ length: coCount }, () => 1)]
}

export function registerRitualCatalyst(pcs: PC[], ownerId: string, name: string, quantity: number, id: string): { pcs?: PC[]; problem?: string } {
  const owners = pcs.filter((p) => p.id === ownerId)
  if (owners.length !== 1 || !text(name) || name.trim().length > 120 || !integer(quantity, 1) || quantity > 100 || !text(id) || id.length > 160 || id === CATALYST_PREFIX) return { problem: t('Indica un proprietario, un nome e una quantità di catalizzatore valida (1–100).') }
  const resourceId = id.startsWith(CATALYST_PREFIX) ? id : `${CATALYST_PREFIX}${id}`
  if (owners[0].resources?.some((r) => r.id === resourceId)) return { problem: t('Questo catalizzatore è già registrato: modifica la risorsa esistente.') }
  return { pcs: pcs.map((p) => p.id === ownerId ? { ...p, resources: [...p.resources ?? [], { id: resourceId, name: name.trim(), source: CATALYST_SOURCE, current: quantity, max: quantity, refresh: 'manual' }] } : p) }
}

interface PreparedActivation { plan: RitualActivationPlan; paid: PC[]; fury: Map<string, number>; rite: RitualRecord; leadId: string; coIds: string[] }

/** Tutte le spese e tutti i dadi fisici sono convalidati senza usare il generatore del tiro. */
function prepareActivation(state: RitualsState, pcs: PC[], ritualId: string, request: RitualActivationRequest, campaign?: Campaign): { prepared?: PreparedActivation; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  const rite = state.rites.find((r) => r.id === ritualId)
  if (!rite || rite.status !== 'ready' || rite.progress !== 0 || rite.consequencePending) return { problem: t('Completa la preparazione e risolvi le conseguenze prima della nuova azione di attivazione; un rito già pagato non si ritira.') }
  if (!request || request.confirmed !== true || !Array.isArray(request.coIds) || !Array.isArray(request.shares) || !Array.isArray(request.actors) || typeof request.group !== 'boolean') return { problem: t('Conferma partecipanti, costi e condizioni dell’attivazione rituale.') }
  const coIds = Array.from(request.coIds), ids = [rite.leadId, ...coIds]
  if (!ids.every(text) || new Set(ids).size !== ids.length) return { problem: t('I co-celebranti devono essere PG diversi dal celebrante.') }
  if (request.group && (coIds.length === 0 || !integer(request.reactionDifficulty, 1) || request.reactionDifficulty > 40)) return { problem: t('Il Tiro d’Azione di Gruppo richiede almeno un co-celebrante e una Difficoltà delle reazioni.') }
  if (request.hopeDiscountBy !== undefined && !ids.includes(request.hopeDiscountBy)) return { problem: t('Le 2 Speranze della riduzione le spende un partecipante del rito.') }
  const rollers = request.group ? ids : [rite.leadId], actorsIn = Array.from(request.actors)
  if (actorsIn.length !== rollers.length || actorsIn.some((a, i) => !a || a.id !== rollers[i])) return { problem: request.group ? t('Nel Tiro di Gruppo tirano il celebrante e ogni co-celebrante, nell’ordine scelto.') : t('Tira soltanto il celebrante.') }
  const party = inPlay(pcs, campaign), participants = ids.map((id) => pcs.filter((p) => p.id === id))
  if (participants.some((matches) => matches.length !== 1 || !available(matches[0]) || !party.some((p) => p.id === matches[0].id))) return { problem: t('Ogni partecipante deve essere vivo, cosciente e presente nell’avventura attiva.') }
  for (const [participant] of participants) {
    const blocked = cursedActionProblem(participant)
    if (blocked) return { problem: blocked }
  }
  const lead = participants[0][0], known = state.known.find((k) => k.id === rite.knownId && k.pcId === lead.id)
  const celebrant = celebrantProblem(lead, known)
  if (celebrant) return { problem: celebrant }
  for (const [co] of participants.slice(1)) if (!ritualDomains(co).includes(rite.domain)) return { problem: t('{name} non ha il Dominio {domainLabel}: può aiutare con azioni e Speranza, non co-celebrare.', { name: co.name, domainLabel: domainLabel(rite.domain) }) }
  if (request.anchor && (request.anchor.confirmed !== true || !text(request.anchor.description) || !integer(request.anchor.limit, 1))) return { problem: t('Descrivi e conferma l’Ancoraggio autorizzato per questo singolo rito.') }
  let catalystName = '', catalystOwner: PC | undefined
  if (request.catalyst) {
    const c = request.catalyst, owners = pcs.filter((p) => p.id === c.ownerId)
    if (c.confirmed !== true || owners.length !== 1 || !party.some((p) => p.id === c.ownerId) || typeof c.resourceId !== 'string' || !c.resourceId.startsWith(CATALYST_PREFIX)) return { problem: t('Conferma il legame narrativo di un catalizzatore posseduto nel gruppo attivo.') }
    const resources = owners[0].resources?.filter((r) => r.id === c.resourceId) ?? [], resource = resources[0]
    if (resources.length !== 1 || resource.source !== CATALYST_SOURCE || resource.refresh !== 'manual' || !text(resource.name) || !integer(resource.current, 1) || !integer(resource.max, 1) || resource.current > resource.max) return { problem: t('Catalizzatore non disponibile o riserva non valida.') }
    catalystName = resource.name; catalystOwner = owners[0]
  }
  const computed = budgetRitual(lead, rite, !!request.catalyst, coIds.length, request.anchor?.limit)
  if (!computed.plan) return { problem: computed.problem }
  const budget = computed.plan
  if (request.hopeDiscountBy !== undefined && budget.stress <= 1) return { problem: t('Il rito costa già 1 Stress: le 2 Speranze non lo ridurrebbero.') }
  const stress = request.hopeDiscountBy !== undefined ? budget.stress - 1 : budget.stress
  if (coIds.length > stress - 1) return { problem: t('Con {stress} Stress possono co-celebrare al massimo {stress2} PG: ognuno paga almeno 1 Stress, il celebrante compreso.', { stress, stress2: stress - 1 }) }
  const shares = Array.from(request.shares)
  if (shares.length !== ids.length || !shares.every((n) => integer(n, 1)) || shares.reduce((a, b) => a + b, 0) !== stress) return { problem: t('Dividete {stress} Stress: almeno 1 al celebrante e almeno 1 a ogni co-celebrante.', { stress }) }
  const allocations: RitualActivationPlan['allocations'] = [], fury = new Map<string, number>()
  let paid = [...pcs]
  for (const [i, matches] of participants.entries()) {
    const pc = matches[0], actor = actorsIn.find((a) => a.id === pc.id)
    if (actor && (!Array.isArray(actor.experiences) || !Array.from(actor.experiences).every((n) => integer(n)) || !Number.isSafeInteger(actor.modifier) || Math.abs(actor.modifier) > 100 || ![actor.advantage, actor.disadvantage].every((n) => integer(n) && n <= 10) || actor.classAdvantage !== undefined && typeof actor.classAdvantage !== 'boolean' || actor.challenge !== undefined && typeof actor.challenge !== 'boolean' || actor.spell !== undefined && typeof actor.spell !== 'boolean')) return { problem: t('Esperienze, modificatori o vantaggi non validi.') }
    if (actor && (actor.freeHelp || actor.victoryKey !== undefined || actor.euphoriaWeapon !== undefined || actor.quickFire !== undefined || actor.helpValue !== undefined || actor.entryExitId !== undefined || actor.colossusTargetId !== undefined || actor.sixShotsWeaponId !== undefined || actor.lineOfSightWeaponId !== undefined)) return { problem: t('L’attivazione rituale non dichiara attacchi, munizioni, dadi Aiuto o informazioni Entra & Esci.') }
    const experience = experiencePlan(pc, actor ? Array.from(actor.experiences) : [], [])
    if (experience.problem || !integer(experience.hope) || !integer(experience.stress) || !Number.isSafeInteger(experience.bonus)) return { problem: experience.problem ?? t('Bonus Esperienze non valido.') }
    const hope = experience.hope + (request.hopeDiscountBy === pc.id ? HOPE_DISCOUNT : 0)
    // lo Stress del rito non si converte in PF: serve una casella libera per ogni punto della propria quota
    const payment = spendPcCosts(pc, { hope, stress: shares[i] + experience.stress }, pcStats(pc).armorScore)
    if (!payment.pc) return { problem: `${pc.name}: ${payment.problem}` }
    const preparedFury = prepareFuryBonus(pc, campaign, !!pc.hf?.wolfForm)
    if (preparedFury.problem) return { problem: preparedFury.problem }
    const endsWolf = !!pc.hf?.wolfForm && payment.pc.stressMarked >= payment.pc.stressMax
    if (endsWolf) fury.set(pc.id, preparedFury.bonus)
    const afterCost = endsWolf ? { ...payment.pc, hf: { ...payment.pc.hf, wolfForm: false } } : payment.pc
    paid = paid.map((p) => p.id === pc.id ? afterCost : p)
    allocations.push({ id: pc.id, stress: shares[i] + experience.stress, hope })
  }
  if (request.catalyst && catalystOwner) {
    const current = paid.find((p) => p.id === catalystOwner.id)!, payment = spendPcCosts(current, { resources: { [request.catalyst.resourceId]: 1 } }, pcStats(current).armorScore)
    if (!payment.pc) return { problem: payment.problem }
    paid = paid.map((p) => p.id === current.id ? payment.pc! : p)
  }
  const leadTrait = known!.trait, spell = spellcastChoices(lead).length > 0
  const actors = actorsIn.map((input): RitualActorInput => {
    const pc = paid.find((p) => p.id === input.id)!, principal = pc.id === lead.id
    const experience = experiencePlan(pc, Array.from(input.experiences), [])
    // il celebrante usa il tratto annotato sul rituale; è un Tiro Incantesimo solo per chi ha un Tratto da Incantatore
    return { ...input, trait: principal ? leadTrait : input.trait, spell: principal ? spell : false, modifier: input.modifier + experience.bonus }
  })
  const preview: RitualActivationPlan['preview'] = []
  for (const actor of actors) {
    const pc = paid.find((p) => p.id === actor.id)!, stats = pcStats(pc)
    if (!Object.hasOwn(pc.traits, actor.trait) || !Number.isSafeInteger(stats.traits[actor.trait]) || !Number.isSafeInteger(actor.modifier) || Math.abs(actor.modifier) > 100) return { problem: t('Tratto o bonus rituale non valido.') }
    if (actor.challenge && !challengeAvailable(pc)) return { problem: t('Raccogliere la Sfida non è disponibile.') }
    const hopeDie = actor.challenge ? 20 : 12, advantage = actor.advantage + (actor.classAdvantage === false ? 0 : classRollAdvantage(pc, actor.trait).length)
    const table = actor.table
    if (table !== undefined && (!table || !integer(table.hope, 1) || table.hope > hopeDie || !integer(table.fear, 1) || table.fear > 12 || table.advantageDie !== undefined && (!integer(table.advantageDie, 1) || table.advantageDie > 6) || advantage !== actor.disadvantage && (!integer(table.advantageDie, 1) || table.advantageDie! > 6))) return { problem: t('Completa i Dadi Dualità fisici e il d6 del vantaggio o svantaggio effettivo.') }
    preview.push({ id: pc.id, modifier: stats.traits[actor.trait] + actor.modifier + (actor.spell ? stats.spellcastBonus : 0), advantage, disadvantage: actor.disadvantage, hopeDie, difficulty: pc.id === lead.id ? budget.difficulty : request.reactionDifficulty })
  }
  return { prepared: { plan: { budget, stress, allocations, actors, preview, catalystName }, paid, fury, rite, leadId: lead.id, coIds } }
}

export function planRitualActivation(state: RitualsState, pcs: PC[], ritualId: string, request: RitualActivationRequest, campaign?: Campaign): { plan?: RitualActivationPlan; problem?: string } {
  const prepared = prepareActivation(state, pcs, ritualId, request, campaign)
  return prepared.prepared ? { plan: prepared.prepared.plan } : { problem: prepared.problem }
}

/** Paga e conserva i risultati insieme: chiudere il dialogo non restituisce risorse né consente rilanci. */
export function payAndRollRitual(state: RitualsState, pcs: PC[], ritualId: string, request: RitualActivationRequest, rng: Rng = Math.random, campaign?: Campaign): { state?: RitualsState; pcs?: PC[]; note?: string; problem?: string } {
  const preparation = prepareActivation(state, pcs, ritualId, request, campaign)
  if (!preparation.prepared) return { problem: preparation.problem }
  const { plan, fury, rite, leadId, coIds, paid } = preparation.prepared, notes: string[] = []
  for (const [id, bonus] of fury) notes.push(rollFuryDamage(pcs.find((p) => p.id === id)!, bonus, rng).note)
  const rolls: DualityResult[] = plan.actors.map((actor, i) => {
    const preview = plan.preview[i], pc = paid.find((p) => p.id === actor.id)!
    if (actor.classAdvantage !== false) for (const source of classRollAdvantage(pc, actor.trait)) notes.push(t('{name}: vantaggio da {source}', { name: pc.name, source }))
    return rollDuality({ modifier: preview.modifier, advantage: preview.advantage, disadvantage: preview.disadvantage, difficulty: preview.difficulty, hopeDie: preview.hopeDie as 12 | 20, table: actor.table }, rng)
  })
  if (request.group) {
    const bonus = rolls.slice(1).reduce((n, r, i) => {
      const value = r.success ? 1 : -1
      notes.push(t('{name}: reazione {total} contro {reactionDifficulty}, {value} al Tiro Rituale', { name: paid.find((p) => p.id === coIds[i])!.name, total: r.total, reactionDifficulty: request.reactionDifficulty, value: value > 0 ? '+1' : '−1' }))
      return n + value
    }, 0)
    const lead = rolls[0], total = lead.total + bonus, success = lead.crit || total >= plan.budget.difficulty
    rolls[0] = { ...lead, modifier: lead.modifier + bonus, total, success, outcome: outcomeOf(success, lead.withHope, lead.crit) }
  }
  for (const allocation of plan.allocations) notes.push(t('{name}: {stress} Stress e {hope} Speranze', { name: pcs.find((p) => p.id === allocation.id)!.name, stress: allocation.stress, hope: allocation.hope }))
  for (const allocation of plan.allocations) {
    const after = paid.find((p) => p.id === allocation.id)!
    if (allocation.stress > 0 && after.stressMarked >= after.stressMax) notes.push(t('{name}: ha segnato l’ultima casella Stress ed è Vulnerabile', { name: after.name }))
  }
  if (request.hopeDiscountBy) notes.push(t('{name}: 2 Speranze, −1 Stress al rito', { name: pcs.find((p) => p.id === request.hopeDiscountBy)!.name }))
  if (plan.catalystName) notes.push(t('Consumato un catalizzatore: {catalystName}', { catalystName: plan.catalystName }))
  if (request.anchor) notes.push(t('Ancoraggio per questo rito: {description} (Peso fino a {limit}); nessuno sconto a Stress, Difficoltà o preparazione', { description: request.anchor.description, limit: request.anchor.limit }))
  const pending = { id: `${ritualId}:activation`, leadId, coIds, group: request.group, reactionDifficulty: request.group ? request.reactionDifficulty : 13, rolls, paidSignature: ritualPaidSignature(paid, [leadId, ...coIds]), notes, weight: plan.budget.weight, stress: plan.stress, catalystName: plan.catalystName }
  const who = coIds.length ? tn(coIds.length, 'con {n} co-celebrante{group}', 'con {n} co-celebranti{group}', { group: request.group ? t(' e Tiro d’Azione di Gruppo') : '' }) : t('da solo')
  const note = t('{name}: Tiro Rituale pagato {who}, Peso {weight} e {stress} Stress; risultato conservato, scegli l’esito senza tirare di nuovo. {v}', { name: rite.name, who, weight: plan.budget.weight, stress: plan.stress, v: notes.join('; ') })
  return { pcs: paid, state: { ...state, rites: state.rites.map((r) => r.id === ritualId ? { ...r, status: 'rolled', pending, notes: [...r.notes, note] } : r) }, note }
}

export const ritualOutcomeOf = (roll: DualityResult, difficulty: number): RitualOutcome => {
  const success = roll.crit || (roll.success ?? roll.total >= difficulty)
  return roll.crit ? 'crit' : success ? roll.withHope ? 'successHope' : 'successFear' : roll.withHope ? 'failureHope' : 'failureFear'
}

export function settleRitual(state: RitualsState, pcs: PC[], ritualId: string, failureChoice?: 'a' | 'b', manualOrdinary = false, rng: Rng = Math.random, campaign?: Campaign): { state?: RitualsState; pcs?: PC[]; fearDelta?: number; note?: string; problem?: string } {
  const issue = ritualStateProblem(state)
  if (issue) return { problem: issue }
  if (!state.enabled) return { problem: t('I Rituali di Dominio sono disattivati.') }
  const rite = state.rites.find((r) => r.id === ritualId), pending = rite?.pending
  if (!rite || rite.status !== 'rolled' || !pending || typeof manualOrdinary !== 'boolean' || failureChoice !== undefined && !['a', 'b'].includes(failureChoice)) return { problem: t('Non c’è un Tiro Rituale pagato da risolvere, o la scelta non è valida.') }
  const difficulty = RITUAL_POWERS[rite.power].difficulty
  for (const [i, roll] of pending.rolls.entries()) {
    const target = i === 0 ? difficulty : pending.reactionDifficulty
    const crit = roll.hope === roll.fear, withHope = crit || roll.hope > roll.fear, success = crit || roll.total >= target
    if (roll.difficulty !== target || roll.total !== roll.hope + roll.fear + roll.modifier + roll.extra + roll.advantageApplied || roll.crit !== crit || roll.withHope !== withHope || roll.success !== success || roll.outcome !== outcomeOf(success, withHope, crit) || roll.advantageDice.some((n) => n < 1 || n > 6) || Math.abs(roll.advantageApplied) > 6) return { problem: t('Il risultato rituale conservato è incoerente: verifica i dati prima di applicarlo.') }
  }
  const roll = pending.rolls[0], outcome = ritualOutcomeOf(roll, difficulty)
  if (outcome.startsWith('failure') && !failureChoice) return { problem: outcome === 'failureHope' ? t('Fallimento con Speranza: il giocatore sceglie fra le due catastrofi annunciate.') : t('Fallimento con Paura: il GM sceglie la catastrofe.') }
  const ids = [pending.leadId, ...pending.coIds], matches = ids.map((id) => pcs.filter((p) => p.id === id)), party = inPlay(pcs, campaign)
  const stale = ritualPaidSignature(pcs, ids) !== pending.paidSignature || matches.some((m) => m.length !== 1 || !available(m[0]) || !party.some((p) => p.id === m[0].id))
  if (stale && !manualOrdinary) return { problem: t('Schede o partecipanti cambiati dopo il pagamento: conferma la gestione manuale degli effetti ordinari per conservare soltanto l’esito narrativo, senza ripagare o ritirare.') }
  let next = pcs, fearDelta = 0
  const notes: string[] = []
  if (!manualOrdinary) {
    const reactions = pending.group ? pending.coIds.map((id, i) => ({ id, roll: pending.rolls[i + 1] })) : []
    const ordinary = settleActionOutcome(pcs, [pending.leadId], reactions, roll, rng, campaign)
    if (!ordinary.pcs) return { problem: ordinary.problem }
    next = ordinary.pcs; fearDelta = ordinary.fear ?? 0; notes.push(...ordinary.notes ?? [])
  } else notes.push(t('Effetti ordinari gestiti esplicitamente dal GM: nessuna risorsa automatica'))
  const catastrophe = failureChoice === 'a' ? rite.failureA : rite.failureB
  const narrative = outcome === 'crit' || outcome === 'successHope' ? rite.intent
    : outcome === 'successFear' ? t('{intent}; complicazione separata: {part}', { intent: rite.intent, part: rite.fearComplication.trim() || t('la decide il GM, senza spendere Paura') })
    : t('catastrofe {toUpperCase}: {catastrophe}', { toUpperCase: failureChoice!.toUpperCase(), catastrophe })
  const backlash = outcome.startsWith('failure') ? t(' Contraccolpo solo se la catastrofe colpisce fisicamente: {backlash}, come danno in arrivo sulle soglie del PG colpito.', { backlash: RITUAL_POWERS[rite.power].backlash }) : ''
  const note = `${rite.name}: ${narrative}. ${notes.join('; ')}${fearDelta ? t('; +{fearDelta} Paura', { fearDelta }) : ''}.${backlash}`
  const resolved: RitualRecord = { ...rite, status: 'resolved', resolution: { outcome, text: narrative, ...(outcome.startsWith('failure') ? { failureChoice } : {}), manualOrdinary }, notes: [...rite.notes, note] }
  delete resolved.pending
  return { pcs: next, fearDelta, state: { ...state, rites: state.rites.map((r) => r.id === ritualId ? resolved : r) }, note }
}
