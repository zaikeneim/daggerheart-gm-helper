import type { Campaign, Combat, LastRoll, PC, TraitKey } from '../types.ts'
import { withAdversaryEffect, markAdversaryStress } from './adversaryEffects.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { classRollAdvantage } from './classRoll.ts'
import { reconcileColossi } from './colossusCombat.ts'
import { markStress, resolveDamage, type Resistance } from './damage.ts'
import { rollDie, rollDuality, type DualityResult, type Rng } from './dice.ts'
import { applyPcEvent, resourcesOf, spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { effectiveThresholds } from './hopeFear.ts'
import { resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'
import { pcsInPlay } from './party.ts'
import { isBeastbound, upgradeCount } from './companion.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface LassoBond { weaponId: string; targetId: string; combatId: string; effectId: string; attackTs: number }
export interface FrontierReaction { trait: TraitKey; modifier: number; advantage: number; disadvantage: number; table?: { hope: number; fear: number; advantageDie?: number } }
export type DynamiteTargetInput = { kind: 'pc'; id: string; reaction: FrontierReaction } | { kind: 'enemy'; id: string; reactionTotal: number } | { kind: 'object' | 'structure'; id: string; label: string }
export interface DynamiteTargetResult { key: string; kind: DynamiteTargetInput['kind']; id: string; label: string; success: boolean; amount: number; roll?: DualityResult; resolved: boolean }
export interface DynamitePending { id: string; combatId: string; resourceId: string; damage: number; targets: DynamiteTargetResult[] }
export interface FrontierState { lassos: LassoBond[]; usedLassoRolls: number[]; usedReactions: string[]; completedDynamite: string[]; pendingDynamite?: DynamitePending }
export interface FrontierChange { pcs?: PC[]; combat?: Combat; note?: string; problem?: string }
export interface LassoRequest { weaponId: string; targetId: string; lastRoll: LastRoll | null; hitConfirmed: boolean; near: boolean; noDamage: boolean; confirmed: boolean }
export interface LassoReactionRequest extends Omit<FrontierReaction, 'trait'> { escapeId: string; difficulty: number; near: boolean; escapeConfirmed: boolean }
export interface DynamiteRequest { id: string; resourceId: string; confirmed: boolean; targets: DynamiteTargetInput[]; damageDie?: number }
export interface DynamiteResolution { confirmed: boolean; incoming?: IncomingDamageRequest; resistance?: Resistance; manual?: boolean }
const PREFIX = 'drylands:dynamite:'
const integer = (n: unknown, min = 0): n is number => Number.isSafeInteger(n) && (n as number) >= min
const text = (s: unknown): s is string => typeof s === 'string' && !!s.trim()
const capable = (p: PC) => !p.dead && !p.unconscious && integer(p.hpMax, 1) && integer(p.hpMarked) && p.hpMarked < p.hpMax
export const frontierAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['colossus-of-the-drylands']
export const frontierOf = (pc: PC): FrontierState => pc.classState?.frontier ?? { lassos: [], usedLassoRolls: [], usedReactions: [], completedDynamite: [] }
export const dynamiteResourceId = (id: string) => `${PREFIX}${id}`
const withFrontier = (pcs: PC[], ownerId: string, frontier: FrontierState) => pcs.map((p) => p.id === ownerId ? { ...p, classState: { ...p.classState, frontier } } : p)
const ownerOf = (pcs: PC[], id: string) => { const matches = pcs.filter((p) => p.id === id); return matches.length === 1 ? matches[0] : undefined }
export function frontierStateProblem(value: FrontierState): string | null {
  if (!value || !Array.isArray(value.lassos) || Array.from(value.lassos).some((b) => !b || ![b.weaponId, b.targetId, b.combatId, b.effectId].every(text) || !integer(b.attackTs, 1)) || new Set(value.lassos.map((b) => b.weaponId)).size !== value.lassos.length || !Array.isArray(value.usedLassoRolls) || !Array.from(value.usedLassoRolls).every((n) => integer(n, 1)) || !Array.isArray(value.usedReactions) || !Array.from(value.usedReactions).every(text) || !Array.isArray(value.completedDynamite) || !Array.from(value.completedDynamite).every(text)) return t('Stato dei Ferri del Mestiere non valido: verifica i dati senza reinizializzare le risorse.')
  const p = value.pendingDynamite
  if (p && (![p.id, p.combatId, p.resourceId].every(text) || !integer(p.damage) || p.damage !== 0 && (p.damage < 6 || p.damage > 25) || !Array.isArray(p.targets) || !p.targets.length || Array.from(p.targets).some((tx) => !tx || ![tx.key, tx.id, tx.label].every(text) || !['pc', 'enemy', 'object', 'structure'].includes(tx.kind) || tx.key !== `${tx.kind}:${tx.id}` || typeof tx.success !== 'boolean' || typeof tx.resolved !== 'boolean' || !integer(tx.amount) || tx.amount !== (tx.kind === 'object' || tx.kind === 'structure' ? p.damage * 2 : tx.success ? 0 : p.damage) || tx.kind === 'pc' && (!tx.roll || tx.roll.success !== tx.success || tx.roll.difficulty !== 14 || !Number.isSafeInteger(tx.roll.total) || !integer(tx.roll.hope, 1) || tx.roll.hope > 12 || !integer(tx.roll.fear, 1) || tx.roll.fear > 12 || tx.roll.crit !== (tx.roll.hope === tx.roll.fear) || tx.roll.success !== (tx.roll.crit || tx.roll.total >= 14))) || new Set(p.targets.map((tx) => tx.key)).size !== p.targets.length || p.targets.some((tx) => !tx.success) !== (p.damage > 0))) return t('Risultati della dinamite non validi.')
  return null
}
function actionOwner(pcs: PC[], campaign: Campaign, ownerId: string, administrative = false): { owner?: PC; problem?: string } {
  if (!frontierAvailable(campaign)) return { problem: t('I Ferri del Mestiere richiedono Il Colosso delle Terre Aride.') }
  const owner = ownerOf(pcs, ownerId)
  if (!owner || !capable(owner) || !pcsInPlay(pcs, campaign).some((p) => p.id === ownerId)) return { problem: t('Il PG deve essere disponibile nel gruppo attivo.') }
  const blocked = cursedActionProblem(owner)
  if (blocked && !administrative) return { problem: blocked }
  const issue = frontierStateProblem(frontierOf(owner))
  return issue ? { problem: issue } : { owner }
}
function lassoWeapon(pc: PC, id: string): boolean {
  const w = pc.secondaryWeapon
  return !pc.beastform && text(id) && !!w && w.id === id && w.category === 'secondary' && w.burden === 1 && pc.primaryWeapon?.id !== id && !pc.inventoryWeapons?.some((other) => other.id === id)
}

/** Il GM conferma l'attacco del Lazo già risolto: Legato sostituisce interamente il danno. */
export function applyLasso(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, request: LassoRequest): FrontierChange {
  const ready = actionOwner(pcs, campaign, ownerId)
  if (!ready.owner) return { problem: ready.problem }
  const owner = ready.owner, state = frontierOf(owner), roll = request.lastRoll
  if (!lassoWeapon(owner, request.weaponId) || request.confirmed !== true || request.hitConfirmed !== true || request.near !== true || request.noDamage !== true) return { problem: t('Conferma il Lazo secondario equipaggiato, l’attacco riuscito entro Prossima e la rinuncia a tutto il danno.') }
  if (!roll || roll.reaction !== false || roll.who !== owner.name || pcs.filter((p) => p.name === roll.who).length !== 1 || !integer(roll.ts, 1) || !Number.isSafeInteger(roll.total) || !integer(roll.hope, 1) || roll.hope > 20 || !integer(roll.fear, 1) || roll.fear > 20 || !['hope', 'fear', 'crit'].includes(roll.kind) || state.usedLassoRolls.includes(roll.ts)) return { problem: t('Serve l’ultimo tiro azione del PG, non una reazione o un tiro già usato per il Lazo.') }
  const matches = combat?.adversaries.filter((a) => a.id === request.targetId) ?? [], target = matches[0]
  if (!combat || matches.length !== 1 || target.defeated || !integer(target.template.hp, 1) || !integer(target.hpMarked) || target.hpMarked >= target.template.hp) return { problem: t('Scegli un avversario disponibile nello scontro.') }
  const effectId = `drylands:lasso:${encodeURIComponent(ownerId)}:${encodeURIComponent(request.weaponId)}`
  const next = { ...combat, adversaries: combat.adversaries.map((a) => {
    const clean = { ...a, effects: a.effects?.filter((e) => e.id !== effectId) }
    return a.id === target.id ? withAdversaryEffect(clean, { id: effectId, name: t('Legato · Lazo'), source: `${owner.name} · ${request.weaponId}`, conditions: ['restrained', 'vulnerable'] }) : clean
  }) }
  const bond = { weaponId: request.weaponId, targetId: target.id, combatId: combat.id, effectId, attackTs: roll.ts }
  return { pcs: withFrontier(pcs, ownerId, { ...state, lassos: [...state.lassos.filter((b) => b.weaponId !== request.weaponId), bond], usedLassoRolls: [...state.usedLassoRolls, roll.ts].slice(-200) }), combat: next, note: t('{name}: {label} Legato dal Lazo, Trattenuto e Vulnerabile finché il PG resta entro Prossima. Nessun danno, nuovo costo o premio del tiro.', { name: owner.name, label: target.label }) }
}

/** Uscire da Prossima o lasciare la corda termina solo questa fonte di condizioni. */
export function releaseLasso(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, weaponId: string, confirmed: boolean): FrontierChange {
  const owner = ownerOf(pcs, ownerId)
  if (!frontierAvailable(campaign) || !owner || confirmed !== true) return { problem: t('Conferma che il PG lasci la corda o non sia più entro Prossima.') }
  const state = frontierOf(owner), issue = frontierStateProblem(state)
  if (issue) return { problem: issue }
  const bond = state.lassos.find((b) => b.weaponId === weaponId)
  if (issue || !bond) return { problem: issue ?? t('Nessun legame di questo Lazo da terminare.') }
  return { pcs: withFrontier(pcs, ownerId, { ...state, lassos: state.lassos.filter((b) => b !== bond) }), ...(combat?.id === bond.combatId ? { combat: { ...combat, adversaries: combat.adversaries.map((a) => ({ ...a, effects: a.effects?.filter((e) => e.id !== bond.effectId) })) } } : {}), note: t('{name}: legame del Lazo terminato; altre fonti di Trattenuto e Vulnerabile conservate.', { name: owner.name }) }
}

function reactionProblem(pc: PC, input: FrontierReaction): string | null {
  // È un tiro di resistenza imposto dall’esplosione, distinto dall’attivazione volontaria dell’attore.
  if (!input || !Object.hasOwn(pc.traits, input.trait) || !Number.isSafeInteger(pcStats(pc).traits[input.trait]) || !Number.isSafeInteger(input.modifier) || Math.abs(input.modifier) > 100 || ![input.advantage, input.disadvantage].every((n) => integer(n) && n <= 10)) return t('Tratto o modificatori della reazione non validi.')
  const tx = input.table, net = input.advantage + classRollAdvantage(pc, input.trait).length - input.disadvantage
  if (tx !== undefined && (!tx || !integer(tx.hope, 1) || tx.hope > 12 || !integer(tx.fear, 1) || tx.fear > 12 || tx.advantageDie !== undefined && (!integer(tx.advantageDie, 1) || tx.advantageDie > 6) || net !== 0 && (!integer(tx.advantageDie, 1) || tx.advantageDie! > 6))) return t('Completa Speranza, Paura e il d6 del vantaggio effettivo della reazione.')
  return null
}
const reaction = (pc: PC, input: FrontierReaction, difficulty: number, rng: Rng) => rollDuality({ modifier: pcStats(pc).traits[input.trait] + input.modifier, advantage: input.advantage + classRollAdvantage(pc, input.trait).length, disadvantage: input.disadvantage, difficulty, table: input.table }, rng)

export function maintainLasso(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, weaponId: string, request: LassoReactionRequest, rng: Rng = Math.random): FrontierChange {
  const ready = actionOwner(pcs, campaign, ownerId)
  if (!ready.owner) return { problem: ready.problem }
  const owner = ready.owner, state = frontierOf(owner), bond = state.lassos.find((b) => b.weaponId === weaponId)
  if (!bond || !combat || combat.id !== bond.combatId || !combat.adversaries.some((a) => a.id === bond.targetId && !a.defeated && a.effects?.some((e) => e.id === bond.effectId)) || !lassoWeapon(owner, weaponId) || request.near !== true || request.escapeConfirmed !== true || !text(request.escapeId) || state.usedReactions.includes(request.escapeId) || !integer(request.difficulty, 1)) return { problem: t('Conferma un nuovo tentativo di liberarsi, il legame ancora attivo entro Prossima e la Difficoltà stabilita dal GM.') }
  const input = { ...request, trait: 'strength' as const }, issue = reactionProblem(owner, input)
  if (issue) return { problem: issue }
  const roll = reaction(owner, input, request.difficulty, rng)
  let next = pcs.map((p) => p.id === ownerId && !roll.withHope ? applyPcEvent(p, 'rollFear') : p)
  next = withFrontier(next, ownerId, { ...state, usedReactions: [...state.usedReactions, request.escapeId].slice(-200) })
  if (!roll.success) {
    const released = releaseLasso(next, campaign, combat, ownerId, weaponId, true)
    return { ...released, note: t('{name}: reazione di Forza {total} contro {difficulty}, il bersaglio si libera. Nessuna Speranza o Paura generata.', { name: owner.name, total: roll.total, difficulty: request.difficulty }) }
  }
  return { pcs: next, combat, note: t('{name}: reazione di Forza {total} contro {difficulty}, il bersaglio resta Legato. Nessuna Speranza o Paura generata.', { name: owner.name, total: roll.total, difficulty: request.difficulty }) }
}

export function registerDynamite(pcs: PC[], campaign: Campaign, ownerId: string, quantity: number, id: string): FrontierChange {
  const ready = actionOwner(pcs, campaign, ownerId, true)
  if (!ready.owner) return { problem: ready.problem }
  const owner = ready.owner, resourceId = dynamiteResourceId(id)
  if (!integer(quantity, 1) || quantity > 100 || !text(id) || id.length > 140 || owner.resources !== undefined && !Array.isArray(owner.resources) || resourcesOf(owner).some((r) => r.id === resourceId)) return { problem: t('Registra una scorta distinta di Dinamite da 1 a 100 unità; non reinizializzare una riserva esistente.') }
  return { pcs: pcs.map((p) => p.id === ownerId ? { ...p, resources: [...resourcesOf(p), { id: resourceId, name: t('Dinamite'), source: 'Dinamite · Ferri del Mestiere', current: quantity, max: quantity, refresh: 'manual' }] } : p), note: t('{name}: registrate {quantity} unità di Dinamite, senza recupero automatico.', { name: owner.name, quantity }) }
}

/** Consumo e risultati persistono insieme: chiudere il dialogo non consente un nuovo lancio. */
export function payAndRollDynamite(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, request: DynamiteRequest, rng: Rng = Math.random): FrontierChange {
  const ready = actionOwner(pcs, campaign, ownerId)
  if (!ready.owner) return { problem: ready.problem }
  const owner = ready.owner, state = frontierOf(owner)
  if (state.pendingDynamite || !text(request.id) || !text(request.resourceId) || state.completedDynamite.includes(request.id) || request.confirmed !== true || !combat?.id || !Array.isArray(request.targets) || !request.targets.length || Array.from(request.targets).some((tx) => !tx || !['pc', 'enemy', 'object', 'structure'].includes(tx.kind) || !text(tx.id)) || new Set(request.targets.map((tx) => `${tx.kind}:${tx.id}`)).size !== request.targets.length) return { problem: t('Conferma un nuovo lancio entro Ravvicinata e tutte le creature entro Prossima dal punto d’impatto; risolvi prima i risultati già pagati.') }
  const stock = resourcesOf(owner).filter((r) => r.id === request.resourceId), resource = stock[0]
  if (stock.length !== 1 || !request.resourceId.startsWith(PREFIX) || resource.source !== 'Dinamite · Ferri del Mestiere' || resource.refresh !== 'manual' || !integer(resource.current, 1) || !integer(resource.max, 1) || resource.current > resource.max) return { problem: t('Scorta di Dinamite esaurita o non valida.') }
  if (request.damageDie !== undefined && (!integer(request.damageDie, 1) || request.damageDie > 20)) return { problem: t('Inserisci il d20 di danno da 1 a 20, senza il +5.') }
  const party = pcsInPlay(pcs, campaign)
  for (const target of request.targets) {
    if (target.kind === 'pc') {
      const pc = ownerOf(pcs, target.id)
      if (!pc || pc.dead || !party.some((p) => p.id === target.id) || !integer(pc.hpMax, 1) || !integer(pc.hpMarked) || pc.hpMarked > pc.hpMax || !integer(pc.stressMax, 1) || !integer(pc.stressMarked) || pc.stressMarked > pc.stressMax) return { problem: t('PG nell’area non disponibile o con tracce non valide.') }
      const issue = reactionProblem(pc, target.reaction)
      if (issue) return { problem: issue }
      const fury = prepareFuryBonus(pc, campaign)
      if (fury.problem) return { problem: fury.problem }
    } else if (target.kind === 'enemy') {
      const matches = combat.adversaries.filter((a) => a.id === target.id), a = matches[0]
      if (matches.length !== 1 || a.defeated || !integer(a.template.hp, 1) || !integer(a.hpMarked) || a.hpMarked >= a.template.hp || !integer(a.template.stress) || !integer(a.stressMarked) || a.stressMarked > a.template.stress || !Number.isSafeInteger(target.reactionTotal)) return { problem: t('Avversario o totale del Tiro Reazione non valido.') }
    } else if (!text(target.label)) return { problem: t('Descrivi esplicitamente ogni oggetto o struttura inanimata.') }
  }
  const payment = spendPcCosts(owner, { resources: { [request.resourceId]: 1 } }, pcStats(owner).armorScore)
  if (!payment.pc) return { problem: payment.problem }
  let next = pcs.map((p) => p.id === ownerId ? payment.pc! : p)
  const targets: DynamiteTargetResult[] = request.targets.map((tx) => {
    const pc = tx.kind === 'pc' ? ownerOf(pcs, tx.id) : undefined
    const roll = tx.kind === 'pc' ? reaction(pc!, tx.reaction, 14, rng) : undefined
    if (roll && !roll.withHope) next = next.map((p) => p.id === tx.id ? applyPcEvent(p, 'rollFear') : p)
    const success = roll ? !!roll.success : tx.kind === 'enemy' ? tx.reactionTotal >= 14 : false
    const label = pc?.name ?? (tx.kind === 'enemy' ? combat.adversaries.find((a) => a.id === tx.id)!.label : tx.kind === 'object' || tx.kind === 'structure' ? tx.label : '')
    return { key: `${tx.kind}:${tx.id}`, kind: tx.kind, id: tx.id, label, success, amount: 0, ...(roll ? { roll } : {}), resolved: false }
  })
  const damage = targets.some((tx) => !tx.success) ? (request.damageDie ?? rollDie(20, rng)) + 5 : 0
  const pendingDynamite = { id: request.id, combatId: combat.id, resourceId: request.resourceId, damage, targets: targets.map((tx) => ({ ...tx, amount: tx.success ? 0 : damage * (tx.kind === 'object' || tx.kind === 'structure' ? 2 : 1) })) }
  return { pcs: withFrontier(next, ownerId, { ...state, pendingDynamite }), note: t('{name}: consumata 1 Dinamite; reazioni14 e danno comune {damage} fisico conservati. Successo: 1 Stress forzato; oggetti e strutture: danno doppio. Nessuna Speranza o Paura generata.', { name: owner.name, damage }) }
}

/** Ogni bersaglio ha una ricevuta distinta; protezioni scelte sul danno fisico già conservato. */
export function resolveDynamiteTarget(pcs: PC[], campaign: Campaign, combat: Combat | null, ownerId: string, key: string, choice: DynamiteResolution, rng: Rng = Math.random): FrontierChange {
  const owner = ownerOf(pcs, ownerId)
  if (!frontierAvailable(campaign) || !owner || choice.confirmed !== true) return { problem: t('Conferma il bersaglio della Dinamite da risolvere.') }
  const state = frontierOf(owner), issue = frontierStateProblem(state)
  if (issue) return { problem: issue }
  const pending = state.pendingDynamite, target = pending?.targets.find((tx) => tx.key === key)
  if (issue || !pending || !target || target.resolved || !combat || combat.id !== pending.combatId || choice.manual !== undefined && typeof choice.manual !== 'boolean') return { problem: issue ?? t('Bersaglio già risolto o contesto della Dinamite cambiato; conserva i risultati pagati.') }
  let next = pcs, nextCombat = combat, note = ''
  if (choice.manual || target.kind === 'object' || target.kind === 'structure') note = t('{label}: {amount} danni fisici da risolvere al tavolo{part}', { label: target.label, amount: target.amount, part: target.kind === 'object' || target.kind === 'structure' ? t(', raddoppio già incluso per oggetto o struttura') : t(', gestione manuale esplicita senza risorse automatiche') })
  else if (target.kind === 'enemy') {
    const matches = combat.adversaries.filter((a) => a.id === target.id), a = matches[0]
    if (matches.length !== 1 || a.defeated || !integer(a.template.hp, 1) || !integer(a.hpMarked) || a.hpMarked >= a.template.hp || !integer(a.template.stress) || !integer(a.stressMarked) || a.stressMarked > a.template.stress || choice.resistance !== undefined && !['none', 'resistant', 'immune'].includes(choice.resistance)) return { problem: t('Avversario o resistenza non valido: risolvi esplicitamente al tavolo se non è più disponibile.') }
    const damage = resolveDamage({ amount: target.amount, ...effectiveThresholds(a), resistance: choice.resistance ?? 'none' })
    const patched = target.success ? markAdversaryStress(a, 1) : { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + damage.hp), defeated: a.hpMarked + damage.hp >= a.template.hp }
    nextCombat = reconcileColossi(combat, { ...combat, adversaries: combat.adversaries.map((e) => e.id === a.id ? patched : e) })
    note = `${a.label}: ${target.success ? t('1 Stress forzato') : t('{effectiveDamage} danni fisici, {hp} PF', { effectiveDamage: damage.effectiveDamage, hp: damage.hp })}`
  } else {
    const pc = ownerOf(pcs, target.id)
    if (!pc || pc.dead) return { problem: t('PG non più disponibile: conferma la risoluzione manuale dei risultati conservati.') }
    if (target.success) {
      if (!integer(pc.stressMax, 1) || !integer(pc.stressMarked) || pc.stressMarked > pc.stressMax || !integer(pc.hpMax, 1) || !integer(pc.hpMarked) || pc.hpMarked > pc.hpMax) return { problem: t('Tracce Stress o PF non valide.') }
      const marked = markStress({ max: pc.stressMax, marked: pc.stressMarked }, 1), fury = pc.hf?.transformation === 'werewolf' && !!pc.hf.wolfForm && marked.stressMarked >= pc.stressMax
      const prepared = prepareFuryBonus(pc, campaign, fury)
      if (prepared.problem) return { problem: prepared.problem }
      let updated = { ...pc, stressMarked: marked.stressMarked, hpMarked: Math.min(pc.hpMax, pc.hpMarked + marked.hpOverflow) }
      note = t('{name}: 1 Stress forzato{hpOverflow}', { name: pc.name, hpOverflow: marked.hpOverflow ? t(', trabocca in 1 PF') : '' })
      if (fury) { note += `; ${rollFuryDamage(pc, prepared.bonus, rng).note}`; updated = { ...updated, hf: { ...updated.hf, wolfForm: false } } }
      if (updated.hpMarked >= pc.hpMax && pc.hpMarked < pc.hpMax) {
        updated = { ...updated, beastform: null }; note += t('; ultimo PF, scegli una mossa finale')
        if (isBeastbound(updated) && updated.companion && upgradeCount(updated.companion, 'bonded')) updated = { ...updated, classState: { ...updated.classState, companionBond: { id: `${pending.id}:${target.key}:bond`, used: false } } }
      }
      next = pcs.map((p) => p.id === pc.id ? updated : p)
    } else {
      const input = choice.incoming
      if (!input || input.pcId !== pc.id || input.amount !== target.amount || input.damageType !== 'phy' || input.direct !== false || input.id !== `${pending.id}:${key}` || input.attackHit === true || input.enemyId) return { problem: t('Conferma il danno fisico conservato, armatura e protezioni del PG; la Dinamite non è un attacco riuscito.') }
      const resolved = resolveIncomingDamage(pcs, combat, input, () => `${pending.id}:${key}:bond`, rng, campaign)
      if (!resolved.pcs) return { problem: resolved.problem }
      next = resolved.pcs; if (resolved.combat) nextCombat = resolved.combat; note = resolved.note ?? ''
    }
  }
  const targets = pending.targets.map((tx) => tx.key === key ? { ...tx, resolved: true } : tx), finished = targets.every((tx) => tx.resolved)
  const updatedState: FrontierState = { ...state, ...(finished ? { completedDynamite: [...state.completedDynamite, pending.id].slice(-200) } : { pendingDynamite: { ...pending, targets } }) }
  if (finished) delete updatedState.pendingDynamite
  return { pcs: withFrontier(next, ownerId, updatedState), combat: nextCombat, note: t('Dinamite: {note}; {finished}. Nessun nuovo consumo o premio.', { note, finished: finished ? t('tutti i bersagli risolti') : t('risultati rimanenti conservati') }) }
}
