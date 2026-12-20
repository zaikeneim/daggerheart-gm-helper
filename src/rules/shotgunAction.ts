import type { Campaign, Combat, LastRoll, PC } from '../types.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { adversaryConditions } from './adversaryEffects.ts'
import { classRollAdvantage, experiencePlan } from './classRoll.ts'
import { colossusAttackBonus } from './colossusSpace.ts'
import { reconcileColossi } from './colossusCombat.ts'
import { resolveDamage, type Resistance } from './damage.ts'
import { outcomeOf, parseDice, rollDamage, rollDuality, type DamageRoll, type DualityResult, type Rng } from './dice.ts'
import { dreadDamageContribution, prepareDreadAction, spendDreadArmy } from './dreadStates.ts'
import { applyPcEvent, conditionsOf, spendPcCosts } from './effects.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { effectiveThresholds, hfOf, isMartialArtist } from './hopeFear.ts'
import { resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'
import { prepareLineOfSight } from './lineOfSight.ts'
import { pcsInPlay } from './party.ts'
import { evaluateShotgunAttack, prepareShotgun, type ShotgunPlan, type ShotgunTarget, type ShotgunTargetInput } from './shotgun.ts'
import { prepareFuryBonus } from './umbraFury.ts'
import { t } from '../i18n/i18n.ts'

export interface ShotgunPending { id: string; plan: ShotgunPlan; roll: DualityResult; damage: DamageRoll | null; targets: (ShotgunTarget & { hit: boolean; amount: number; resolved: boolean })[] }
export interface ShotgunState { completed: string[]; pending?: ShotgunPending }
export interface ShotgunActionRequest {
  id: string; ts: number; weaponId: string; targets: ShotgunTargetInput[]; geometryConfirmed: boolean
  modifier: number; advantage: number; disadvantage: number; experiences: number[]; lineOfSight: boolean; masteryBonus: boolean
  table?: { hope: number; fear: number; advantageDie?: number; extra?: number }; damageDice?: number[]
  army?: { count: number; confirmed: boolean }
}
export interface ShotgunActionChange { pcs?: PC[]; combat?: Combat; fearDelta?: number; lastRoll?: LastRoll; note?: string; problem?: string }
export interface ShotgunActionPlan { selection: ShotgunPlan; hopeCost: number; modifier: number; advantage: number; disadvantage: number; fearSides: number; wolf: boolean; damageExpr: string; damageSides: number[]; paid: PC[]; notes: string[]; multipliers: (1 | 2)[] }
const int = (n: unknown, min = 0): n is number => Number.isSafeInteger(n) && (n as number) >= min
const text = (s: unknown): s is string => typeof s === 'string' && !!s.trim()
export const shotgunStateOf = (pc: PC): ShotgunState => pc.classState?.shotgun ?? { completed: [] }
export function shotgunStateProblem(state: ShotgunState): string | null {
  if (!state || !Array.isArray(state.completed) || !Array.from(state.completed).every(text)) return t('Stato Cartucce non valido.')
  const p = state.pending
  if (p && (!text(p.id) || !p.plan || !text(p.plan.combatId) || !p.roll || !Number.isSafeInteger(p.roll.total) || !int(p.roll.hope, 1) || !int(p.roll.fear, 1) || p.roll.crit !== (p.roll.hope === p.roll.fear) || p.roll.withHope !== (p.roll.crit || p.roll.hope > p.roll.fear) || !Array.isArray(p.targets) || !p.targets.length || Array.from(p.targets).some((tx) => !tx || !['pc', 'enemy'].includes(tx.kind) || !text(tx.id) || typeof tx.hit !== 'boolean' || typeof tx.resolved !== 'boolean' || !int(tx.amount) || tx.hit !== (p.roll.crit || p.roll.total >= tx.difficulty) || !tx.hit && tx.amount !== 0) || new Set(p.targets.map((tx) => `${tx.kind}:${tx.id}`)).size !== p.targets.length || p.damage !== null && (!p.damage || !int(p.damage.total)))) return t('Risultati pagati di Cartucce non validi.')
  return null
}
const withState = (pcs: PC[], ownerId: string, shotgun: ShotgunState) => pcs.map((p) => p.id === ownerId ? { ...p, classState: { ...p.classState, shotgun } } : p)

/** Nessun dado reale: ogni costo, bersaglio e faccia fisica è verificato prima del pagamento. */
export function planShotgunAction(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, request: ShotgunActionRequest, fear = 0): { plan?: ShotgunActionPlan; problem?: string } {
  const owners = pcs.filter((p) => p.id === ownerId), pc = owners[0]
  if (owners.length !== 1 || !pcsInPlay(pcs, campaign).some((p) => p.id === ownerId)) return { problem: t('Scegli un tiratore del gruppo attivo.') }
  const state = shotgunStateOf(pc), issue = shotgunStateProblem(state)
  if (issue || state.pending || !text(request.id) || state.completed.includes(request.id) || !int(request.ts, 1)) return { problem: issue ?? t('Risolvi Cartucce già pagato prima di un nuovo attacco.') }
  const selected = prepareShotgun(pc, campaign, request.weaponId, combat, request.targets, request.geometryConfirmed, pcs)
  if (!selected.plan) return { problem: selected.problem }
  if (!/^(phy|fis)$/i.test(pc.primaryWeapon!.damageType)) return { problem: t('Conferma un Fucile a Pompa con danno fisico; per varianti magiche concorda prima il flusso con il GM.') }
  if (!Number.isSafeInteger(request.modifier) || Math.abs(request.modifier) > 100 || ![request.advantage, request.disadvantage].every((n) => int(n) && n <= 10) || !Array.isArray(request.experiences) || !Array.from(request.experiences).every((n) => int(n)) || typeof request.lineOfSight !== 'boolean' || typeof request.masteryBonus !== 'boolean') return { problem: t('Modificatori, Esperienze o opzioni di Cartucce non validi.') }
  const automatic = selected.plan.targets.map((tx) => {
    const conditions = tx.kind === 'pc' ? conditionsOf(pcs.find((p) => p.id === tx.id)!) : adversaryConditions(combat!.adversaries.find((a) => a.id === tx.id)!)
    return Number(conditions.includes('vulnerable')) + (tx.kind === 'enemy' ? colossusAttackBonus(combat, ownerId, tx.id) : 0)
  })
  if (automatic.some((n) => n !== automatic[0])) return { problem: t('Cartucce: i bersagli hanno fonti di vantaggio differenti (Vulnerabile o posizione sul colosso). Risolvi i modificatori con il GM prima dei dadi.') }
  const dread = prepareDreadAction(pcs, pcsInPlay(pcs, campaign), ownerId, request.id, fear, request.masteryBonus, campaign, () => 0)
  if (!dread.pcs) return { problem: dread.problem }
  let paid = dread.pcs, actor = paid.find((p) => p.id === ownerId)!
  const experience = experiencePlan(actor, request.experiences, []), sight = prepareLineOfSight(actor, campaign, request.weaponId, request.lineOfSight)
  if (experience.problem || sight.problem) return { problem: experience.problem ?? sight.problem }
  const hopeCost = experience.hope + sight.hopeCost + pc.hope - actor.hope
  const payment = spendPcCosts(actor, { hope: experience.hope + sight.hopeCost, stress: experience.stress }, pcStats(actor).armorScore)
  if (!payment.pc) return { problem: payment.problem }
  actor = payment.pc; paid = paid.map((p) => p.id === ownerId ? actor : p)
  const fury = prepareFuryBonus(actor, campaign)
  if (fury.problem) return { problem: fury.problem }
  const attack = weaponAttack(actor, actor.primaryWeapon!), hf = hfOf(actor), wolf = hf.transformation === 'werewolf' && !!hf.wolfForm, demigod = hf.transformation === 'demigod', reliable = isMartialArtist(actor) && hf.activeStance === 'reliable'
  if (!attack.trait || !Number.isSafeInteger(attack.modifier)) return { problem: t('Tratto dell’arma non valido.') }
  const modifier = attack.modifier + request.modifier + experience.bonus + (dread.modifier ?? 0) + Number(demigod) + Number(reliable)
  const advantage = request.advantage + classRollAdvantage(actor, attack.trait).length + sight.advantage + automatic[0], disadvantage = request.disadvantage + Number(hf.transformation === 'vampire' && hf.feedTokens === 0)
  const fearSides = 12, tx = request.table
  if (tx !== undefined && (!tx || !int(tx.hope, 1) || tx.hope > 12 || !int(tx.fear, 1) || tx.fear > fearSides || tx.advantageDie !== undefined && (!int(tx.advantageDie, 1) || tx.advantageDie > 6) || advantage !== disadvantage && (!int(tx.advantageDie, 1) || tx.advantageDie! > 6) || wolf && (!int(tx.extra, 1) || tx.extra! > 10))) return { problem: t('Completa i Dualità fisici, il d6 effettivo e l’eventuale d10 della Forma di Lupo.') }
  const contributions = selected.plan.targets.map((target) => dreadDamageContribution(actor, target.kind === 'pc' ? pcs.find((p) => p.id === target.id) : combat!.adversaries.find((a) => a.id === target.id), fear))
  if (contributions.some((c) => c.problem)) return { problem: contributions.find((c) => c.problem)!.problem }
  const avatarDice = contributions[0].avatarDice
  const notes = [dread.note ?? '', `${hopeCost} Speranze complessive prima dell’attacco`].filter(Boolean)
  if (request.army) {
    const army = spendDreadArmy(paid, pcsInPlay(paid, campaign), ownerId, { eventId: request.id, count: request.army.count, mode: 'attack', confirmed: request.army.confirmed, near: request.geometryConfirmed }, () => 0)
    if (!army.pcs) return { problem: army.problem }
    paid = army.pcs; notes.push(t('Armata: {count} gettoni per altrettanti d8 aggiunti al danno comune', { count: request.army.count }))
  }
  const damageExpr = [attack.damage, demigod ? '1' : '', wolf ? '1d10' : '', avatarDice ? `${avatarDice}d6` : '', request.army ? `${request.army.count}d8` : ''].filter(Boolean).join('+'), parsed = parseDice(damageExpr)
  if (!parsed || parsed.dice.some((term) => !int(term.count, 1) || !int(term.sides, 1) || term.sides > 1000) || parsed.dice.reduce((n, term) => n + term.count, 0) > 100) return { problem: t('Espressione di danno dell’arma non valida.') }
  const damageSides = parsed.dice.flatMap((term) => Array.from({ length: term.count }, () => term.sides))
  if (request.damageDice !== undefined && (!Array.isArray(request.damageDice) || request.damageDice.length !== damageSides.length || Array.from(request.damageDice).some((n, i) => !int(n, 1) || n > damageSides[i]))) return { problem: t('Inserisci esattamente {damageSidesCount} dadi di danno fisici validi, senza modificatori o massimo del critico.', { damageSidesCount: damageSides.length }) }
  return { plan: { selection: selected.plan, hopeCost, modifier, advantage, disadvantage, fearSides, wolf, damageExpr, damageSides, paid, notes, multipliers: contributions.map((c) => c.tormentMultiplier) } }
}

export function payAndRollShotgun(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, request: ShotgunActionRequest, fear = 0, rng: Rng = Math.random): ShotgunActionChange {
  const prepared = planShotgunAction(pcs, campaign, combat, ownerId, request, fear)
  if (!prepared.plan) return { problem: prepared.problem }
  const plan = prepared.plan
  let roll = rollDuality({ modifier: plan.modifier, advantage: plan.advantage, disadvantage: plan.disadvantage, fearDie: plan.fearSides, extraDice: plan.wolf ? '1d10' : undefined, table: request.table }, rng)
  const evaluated = evaluateShotgunAttack(plan.selection, roll)
  if (!evaluated.targets) return { problem: evaluated.problem }
  const success = evaluated.targets.some((tx) => tx.hit)
  roll = { ...roll, success, outcome: outcomeOf(success, roll.withHope, roll.crit) }
  let cursor = 0
  const damage = success ? rollDamage(plan.damageExpr, roll.crit, request.damageDice ? () => (request.damageDice![cursor] - 0.5) / plan.damageSides[cursor++] : rng) : null
  const ordinary = settleActionOutcome(plan.paid, [ownerId], [], roll, rng, campaign)
  if (!ordinary.pcs) return { problem: ordinary.problem }
  const pending: ShotgunPending = { id: request.id, plan: plan.selection, roll, damage, targets: evaluated.targets.map((tx, i) => ({ ...tx, amount: tx.hit ? (damage?.total ?? 0) * plan.multipliers[i] : 0, resolved: !tx.hit })) }
  const finished = pending.targets.every((tx) => tx.resolved), old = shotgunStateOf(pcs.find((p) => p.id === ownerId)!)
  const shotgun: ShotgunState = finished ? { completed: [...old.completed, request.id].slice(-200) } : { ...old, pending }
  const notes = [...plan.notes, ...ordinary.notes ?? []]
  if (pcs.find((p) => p.id === ownerId)?.hf?.transformation === 'demigod' && !success) notes.push(t('Fallimento del Semidio: risolvi anche Fardello al tavolo prima della prossima azione'))
  return { pcs: withState(ordinary.pcs.map((p) => p.id === ownerId ? applyPcEvent(p, 'attack') : p), ownerId, shotgun), fearDelta: ordinary.fear ?? 0, lastRoll: { who: pcs.find((p) => p.id === ownerId)!.name, total: roll.total, hope: roll.hope, fear: roll.fear, kind: roll.crit ? 'crit' : roll.withHope ? 'hope' : 'fear', label: t('Cartucce · {success}', { success: success ? t('almeno un bersaglio colpito') : t('tutti mancati') }), reaction: false, ts: request.ts }, note: t('Cartucce: tiro unico {total}, {v} bersagli colpiti; danno comune {total2}. {v2}. Costi e risultati conservati; un solo premio ordinario.', { total: roll.total, v: evaluated.targets.filter((tx) => tx.hit).length, total2: damage?.total ?? 0, v2: notes.join('; ') }) }
}

export function resolveShotgunTarget(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, key: string, choice: { confirmed: boolean; manual?: boolean; incoming?: IncomingDamageRequest; resistance?: Resistance }, rng: Rng = Math.random): ShotgunActionChange {
  const owner = pcs.find((p) => p.id === ownerId), state = owner && shotgunStateOf(owner)
  if (!state) return { problem: t('Tiratore non più disponibile.') }
  const issue = shotgunStateProblem(state), pending = state.pending
  if (issue || !pending || !combat || combat.id !== pending.plan.combatId || choice.confirmed !== true) return { problem: issue ?? t('Conferma un risultato di Cartucce già pagato nello scontro originale.') }
  const target = pending.targets.find((tx) => `${tx.kind}:${tx.id}` === key)
  if (!target || target.resolved || !target.hit) return { problem: t('Questo bersaglio è già risolto o mancato.') }
  let next = pcs, nextCombat = combat, note = ''
  if (choice.manual) note = t('{label}: {amount} danni risolti esplicitamente al tavolo, nessuna modifica automatica', { label: target.label, amount: target.amount })
  else if (target.kind === 'pc') {
    const input = choice.incoming
    if (!input || input.id !== `${pending.id}:${key}` || input.pcId !== target.id || input.amount !== target.amount || input.damageType !== 'phy' || input.direct !== false || input.attackHit !== true || input.enemyId) return { problem: t('Conferma danno fisico, armatura e protezioni del PG colpito da Cartucce.') }
    const result = resolveIncomingDamage(pcs, combat, input, () => `${pending.id}:${key}:bond`, rng, campaign)
    if (!result.pcs) return { problem: result.problem }
    next = result.pcs; if (result.combat) nextCombat = result.combat; note = result.note ?? ''
  } else {
    const matches = combat.adversaries.filter((a) => a.id === target.id), enemy = matches[0]
    if (matches.length !== 1 || enemy.defeated || !int(enemy.template.hp, 1) || !int(enemy.hpMarked) || enemy.hpMarked >= enemy.template.hp || choice.resistance !== undefined && !['none', 'resistant', 'immune'].includes(choice.resistance)) return { problem: t('Bersaglio non disponibile: conserva il danno e risolvilo esplicitamente al tavolo.') }
    const result = resolveDamage({ amount: target.amount, ...effectiveThresholds(enemy), resistance: choice.resistance ?? 'none' })
    nextCombat = reconcileColossi(combat, { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + result.hp), defeated: a.hpMarked + result.hp >= a.template.hp } : a) })
    note = t('{label}: {effectiveDamage} danni fisici, {hp} PF', { label: enemy.label, effectiveDamage: result.effectiveDamage, hp: result.hp })
  }
  const targets = pending.targets.map((tx) => `${tx.kind}:${tx.id}` === key ? { ...tx, resolved: true } : tx), finished = targets.every((tx) => tx.resolved)
  const updated: ShotgunState = finished ? { completed: [...state.completed, pending.id].slice(-200) } : { ...state, pending: { ...pending, targets } }
  return { pcs: withState(next, ownerId, updated), combat: nextCombat, note: t('Cartucce: {note}; nessun nuovo tiro, costo o premio.{finished}', { note, finished: finished ? t(' Tutti i bersagli risolti.') : '' }) }
}
