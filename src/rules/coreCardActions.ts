import type { Combat, PC, PcCosts, PcEffect, TraitKey } from '../types.ts'
import { CORE_CARDS, coreMasteryActive, isCoreCard, type CoreCardKey } from './coreCardRules.ts'
import { pcStats } from './equipment.ts'
import { spendPcCosts } from './effects.ts'
import { markStress, resolveDamage, type Resistance } from './damage.ts'
import { effectiveThresholds } from './hopeFear.ts'
import { markAdversaryStress } from './adversaryEffects.ts'
import { rollDie, type Rng } from './dice.ts'
import { MAX_FEAR, MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export type CoreOngoingKind = 'sigil' | 'flight' | 'invisibility' | 'zone' | 'union' | 'clarity' | 'safeHaven'
export interface CoreCardOngoing {
  id: string
  ownerId: string
  cardId: string
  kind: CoreOngoingKind
  targetIds: string[]
  tokens: number
  enemyId?: string
}
export interface CoreCardSummon {
  id: string
  ownerId: string
  cardId: string
  kind: 'construct' | 'midnightSpirit' | 'naturalFamiliar'
  flying: boolean
  zoneId?: string
}
export interface CoreCardState {
  ongoing: CoreCardOngoing[]
  summons: CoreCardSummon[]
  resolvedEvents: string[]
}
interface CoreRequestBase { ownerId: string; cardId: string; eventId: string; confirmed: boolean }
export interface CoreDamageTarget { id: string; resistance: Resistance }
export type CoreCardRequest = CoreRequestBase & (
  | { kind: 'HealingHands'; targetId: string; success: boolean; choice: 'hp' | 'stress' }
  | { kind: 'Counterspell'; success: boolean }
  | { kind: 'SigilActivate'; enemyId: string }
  | { kind: 'SigilSpend'; ongoingId: string; enemyId: string; dice?: number[]; crit?: boolean }
  | { kind: 'FlightActivate'; success: boolean }
  | { kind: 'InvisibilityActivate'; targetId: string; success: boolean }
  | { kind: 'ZoneActivate'; targetIds: string[]; success: boolean }
  | { kind: 'ZoneReduce'; ongoingId: string; targetId: string; amount: number }
  | { kind: 'ZoneOccupants'; ongoingId: string; targetIds: string[] }
  | { kind: 'SafeHavenActivate' }
  | { kind: 'EndOngoing'; ongoingId: string }
  | { kind: 'UnionActivate' | 'ClarityActivate'; targetIds: string[] }
  /** Il danno è ancora da assegnare: non sottrae PF/Stress già segnati dalla fonte. */
  | { kind: 'LinkTransfer'; ongoingId: string; fromId: string; toId: string; amount: number; track: 'hp' | 'stress' }
  | { kind: 'ChainLightning'; waves: { targets: (CoreDamageTarget & { reactionPassed: boolean })[] }[]; dice?: number[]; crit?: boolean }
  | { kind: 'SplinteringStrike'; version: 'core-1.2'; damagePool: number; allocations: (CoreDamageTarget & { amount: number; extraDie: number })[]; dieSides: number }
  | { kind: 'DeathRun'; targets: CoreDamageTarget[]; dice: number[]; removeIndices: number[]; bonus: number; dieSides: number }
  | { kind: 'SummonActivate'; summonKind: CoreCardSummon['kind']; flying?: boolean; zoneId?: string }
  | { kind: 'SummonAttack'; summonId: string; target: CoreDamageTarget; success: boolean; dice?: number[]; crit?: boolean }
  | { kind: 'SummonDissolve'; summonId: string }
  | { kind: 'FamiliarDamage'; summonId: string; enemyId: string; die?: number; crit?: boolean }
  | { kind: 'FamiliarSight'; summonId: string }
  | { kind: 'MasteryArcanaSwap'; hopeDie: number; fearDie: number }
  | { kind: 'MasteryCodexBonus' }
  | { kind: 'MasteryCodexSwap'; replacementId: string }
  | { kind: 'MasteryGracePay'; stress: number }
  | { kind: 'MasteryGraceConvert'; targetId: string; hp: number }
  | { kind: 'MasteryMidnightHope'; fearAlreadyGained: boolean }
  | { kind: 'MasteryMidnightDamage'; fearDie: number }
  | { kind: 'MasterySageDouble'; trait: 'agility' | 'instinct' }
  | { kind: 'MasterySageNatural' }
  | { kind: 'MasterySplendor'; hp: number; choice: 'hope' | 'stress' }
  | { kind: 'MasteryValorRepair'; hp: number; armorSpent: 0 }
)
export interface CoreCardReaction {
  damageReduction?: number
  extraDamage?: number
  spellcastBonus?: number
  traitBonus?: { trait: TraitKey; amount: number }
  duality?: { hope: number; fear: number }
  cancelHp?: number
  redirected?: { fromId: string; toId: string; track: 'hp' | 'stress'; amount: number }
}
export interface CoreCardActionResult { pcs?: PC[]; combat?: Combat; fear?: number; note?: string; problem?: string; reaction?: CoreCardReaction }
export interface CoreCardEvent {
  kind: 'action' | 'rest' | 'damage'
  /** PG che agisce, riposa o subisce danno; targetId può identificare anche un'evocazione. */
  ownerId: string
  targetId?: string
  enemyId?: string
  amount?: number
  eventId: string
  restType?: 'short' | 'long'
  /** Un avversario sconfitto non conserva il Sigillo del Castigo. */
  enemyDefeated?: boolean
  /** Il famiglio svanisce quando è bersagliato, anche se l'attacco non infligge danno. */
  targeted?: boolean
}

const PREFIX = 'core:cards:'
const LIMIT = 200
const int = (n: unknown, min = 0, max = 100000): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max
const id = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 240
const object = (v: unknown): Record<string, unknown> | undefined => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : undefined
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 50 && Array.from(v).every(id) && new Set(v).size === v.length
const ongoingKinds: CoreOngoingKind[] = ['sigil', 'flight', 'invisibility', 'zone', 'union', 'clarity', 'safeHaven']
const singleOngoingKinds: CoreOngoingKind[] = ['sigil', 'flight', 'invisibility', 'safeHaven']
const summonKinds: CoreCardSummon['kind'][] = ['construct', 'midnightSpirit', 'naturalFamiliar']
/** Identificatori deterministici brevi, anche con ID importati lunghi; non è un controllo di sicurezza. */
const token = (parts: string[]) => {
  const text = JSON.stringify(parts)
  let hash = 14695981039346656037n
  for (const char of text) hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0)!)) * 1099511628211n)
  return hash.toString(16)
}

/** Importa soltanto metadati noti e quantità limitate; nessun testo libero diventa una regola. */
export function sanitizeCoreCardState(raw: unknown, ownerId?: string): CoreCardState {
  const value = object(raw), result: CoreCardState = { ongoing: [], summons: [], resolvedEvents: [] }
  if (!value) return result
  for (const entry of Array.isArray(value.ongoing) ? value.ongoing.slice(0, 50) : []) {
    const e = object(entry)
    if (!e || !id(e.id) || !id(e.ownerId) || ownerId !== undefined && e.ownerId !== ownerId || !id(e.cardId) || !ongoingKinds.includes(e.kind as CoreOngoingKind) || !ids(e.targetIds) || !int(e.tokens, 0, 100)) continue
    const kind = e.kind as CoreOngoingKind
    if (kind === 'sigil' && !id(e.enemyId) || ['flight', 'invisibility', 'zone'].includes(kind) && (e.tokens < 1 || kind === 'zone' && e.tokens > 6) || ['union', 'clarity'].includes(kind) && e.targetIds.length < 2 || kind === 'clarity' && e.targetIds.length !== 2) continue
    if (['flight', 'safeHaven'].includes(kind) && (e.targetIds.length !== 1 || e.targetIds[0] !== e.ownerId) || kind === 'invisibility' && e.targetIds.length !== 1) continue
    if (result.ongoing.some((old) => old.id === e.id || singleOngoingKinds.includes(kind) && old.kind === kind)) continue
    result.ongoing.push({ id: e.id, ownerId: e.ownerId, cardId: e.cardId, kind, targetIds: [...e.targetIds], tokens: e.tokens, ...(kind === 'sigil' ? { enemyId: e.enemyId as string } : {}) })
  }
  for (const entry of Array.isArray(value.summons) ? value.summons.slice(0, 10) : []) {
    const e = object(entry)
    if (!e || !id(e.id) || !id(e.ownerId) || ownerId !== undefined && e.ownerId !== ownerId || !id(e.cardId) || !summonKinds.includes(e.kind as CoreCardSummon['kind']) || typeof e.flying !== 'boolean' || e.zoneId !== undefined && !id(e.zoneId)) continue
    if (result.summons.some((old) => old.id === e.id || old.kind === e.kind)) continue
    result.summons.push({ id: e.id, ownerId: e.ownerId, cardId: e.cardId, kind: e.kind as CoreCardSummon['kind'], flying: e.flying, ...(e.zoneId ? { zoneId: e.zoneId as string } : {}) })
  }
  if (Array.isArray(value.resolvedEvents)) result.resolvedEvents = [...new Set(value.resolvedEvents.filter(id))].slice(-LIMIT)
  return result
}

const stateOf = (pc: PC) => sanitizeCoreCardState((pc as PC & { coreCards?: CoreCardState }).coreCards, pc.id)
const withState = (pc: PC, coreCards: CoreCardState): PC => ({ ...pc, coreCards } as PC)
const remember = (state: CoreCardState, event: string): CoreCardState => ({ ...state, resolvedEvents: [...state.resolvedEvents.filter((e) => e !== event), event].slice(-LIMIT) })
const living = (pc: PC | undefined): pc is PC => !!pc && !pc.dead
const summonKey: Record<CoreCardSummon['kind'], CoreCardKey> = { construct: 'bookOfExota', midnightSpirit: 'midnightSpirit', naturalFamiliar: 'naturalFamiliar' }
const ongoingKey: Record<CoreOngoingKind, CoreCardKey> = { sigil: 'sigilOfRetribution', flight: 'flight', invisibility: 'invisibility', zone: 'zoneOfProtection', union: 'transcendentUnion', clarity: 'bookOfVyola', safeHaven: 'safeHaven' }
const LIMITED_REFRESH: Partial<Record<CoreCardKey, 'rest' | 'longRest'>> = { healingHands: 'longRest', zoneOfProtection: 'longRest', transcendentUnion: 'longRest', bookOfVyola: 'longRest', splinteringStrike: 'longRest', arcanaTouched: 'rest', boneTouched: 'rest', codexTouched: 'rest', midnightTouched: 'rest', sageTouched: 'rest', splendorTouched: 'longRest' }

/** Le vecchie annotazioni consumate e le copie non concedono una seconda riserva di utilizzi. */
export function coreCardLimitedUseProblem(pc: PC, key: CoreCardKey, commandKind: string): string | undefined {
  const matches = (pc.resources ?? []).filter((r) => r.id === `${PREFIX}use:${commandKind}`)
  if (matches.length > 1 || matches.length === 1 && (matches[0].current !== 1 || matches[0].max !== 1 || LIMITED_REFRESH[key] && matches[0].refresh !== LIMITED_REFRESH[key])) return t('Il beneficio ha già consumato il suo utilizzo o il contatore non è valido: attendi la ricarica prevista.')
  if (pc.domainCards.some((d) => isCoreCard(d.card, key) && (d.exhausted || (d.usage?.used ?? 0) > 0))) return t('Utilizzo generico già consumato su questa carta o una sua copia: attendi il riposo previsto.')
  return undefined
}
const effectId = (entry: CoreCardOngoing) => `${PREFIX}effect:${encodeURIComponent(entry.id)}`
function syncEffects(pcs: PC[]): PC[] {
  const entries = pcs.flatMap((pc) => stateOf(pc).ongoing.filter((entry) => pc.domainCards.some((d) => d.id === entry.cardId && isCoreCard(d.card, ongoingKey[entry.kind]))))
  return pcs.map((pc) => {
    const effects = (pc.effects ?? []).filter((e) => !e.id.startsWith(`${PREFIX}effect:`))
    for (const entry of entries.filter((e) => e.targetIds.includes(pc.id) && ['flight', 'invisibility', 'zone', 'union', 'clarity', 'safeHaven'].includes(e.kind))) {
      const source = pcs.find((p) => p.id === entry.ownerId)?.name ?? entry.ownerId
      const effect: PcEffect = { id: effectId(entry), name: CORE_CARDS[ongoingKey[entry.kind]].names[0], source: `${source} · Carta dominio`, cardId: entry.cardId, expires: 'manual', conditions: [], ...(entry.kind === 'safeHaven' ? { restMoves: 1 } : {}) }
      effects.push(effect)
    }
    // le schede senza effetti delle carte core restano gli stessi oggetti: nessuna scrittura superflua
    const before = pc.effects ?? []
    if (effects.length === before.length && effects.every((e, i) => JSON.stringify(e) === JSON.stringify(before[i]))) return pc
    return { ...pc, effects }
  })
}

/** Evento successivo all'azione/danno/riposo: ciascuna fonte resta indipendente dalle altre. */
export function coreCardEvent(pcs: PC[], event: CoreCardEvent): PC[] {
  if (!id(event.eventId) || !id(event.ownerId) || !['action', 'rest', 'damage'].includes(event.kind) || event.amount !== undefined && !int(event.amount)) return pcs
  const stamp = `event:${event.kind}:${token([event.eventId, event.ownerId, event.targetId ?? '', event.enemyId ?? ''])}`, affected = event.targetId ?? event.ownerId
  const mapped = pcs.map((pc) => {
    let state = stateOf(pc)
    if (state.resolvedEvents.includes(stamp)) return pc
    let changed = false
    const domainCards = event.kind === 'rest' && event.ownerId === pc.id ? pc.domainCards.map((d) => {
      const key = (Object.keys(LIMITED_REFRESH) as CoreCardKey[]).find((k) => isCoreCard(d.card, k))
      if (!key || LIMITED_REFRESH[key] === 'longRest' && event.restType !== 'long' || !d.exhausted && !(d.usage?.used ?? 0)) return d
      changed = true
      return { ...d, exhausted: false, ...(d.usage ? { usage: { ...d.usage, used: 0 } } : {}) }
    }) : pc.domainCards
    const ongoing = state.ongoing.flatMap((entry) => {
      if (event.enemyDefeated && entry.kind === 'sigil' && entry.enemyId === event.enemyId) { changed = true; return [] }
      if (event.kind === 'rest' && (entry.kind === 'union' && entry.ownerId === event.ownerId || entry.kind === 'clarity' && entry.targetIds.includes(event.ownerId))) { changed = true; return [] }
      if (event.kind === 'action' && ['flight', 'invisibility'].includes(entry.kind) && entry.targetIds.includes(event.ownerId)) { changed = true; return entry.tokens <= 1 ? [] : [{ ...entry, tokens: entry.tokens - 1 }] }
      if (event.kind === 'damage' && (event.amount ?? 0) > 0 && entry.kind === 'sigil' && entry.enemyId === event.enemyId && living(pcs.find((p) => p.id === affected))) { changed = true; return [{ ...entry, tokens: Math.min(Math.max(0, pc.level), entry.tokens + 1) }] }
      return [entry]
    })
    const summons = state.summons.filter((entry) => {
      const remove = event.kind === 'rest' && entry.ownerId === event.ownerId && entry.kind !== 'construct'
        || event.kind === 'damage' && entry.ownerId === event.ownerId && entry.id === affected && entry.kind !== 'midnightSpirit' && ((event.amount ?? 0) > 0 || entry.kind === 'naturalFamiliar' && event.targeted === true)
      if (remove) changed = true
      return !remove
    })
    if (!changed) return pc
    state = remember({ ...state, ongoing, summons }, stamp)
    return withState({ ...pc, domainCards }, state)
  })
  return mapped.every((pc, i) => pc === pcs[i]) ? pcs : syncEffects(mapped)
}

const KIND_CARD: Record<CoreCardRequest['kind'], CoreCardKey | undefined> = {
  HealingHands: 'healingHands', Counterspell: 'counterspell', SigilActivate: 'sigilOfRetribution', SigilSpend: 'sigilOfRetribution', FlightActivate: 'flight', InvisibilityActivate: 'invisibility', ZoneActivate: 'zoneOfProtection', ZoneReduce: 'zoneOfProtection', ZoneOccupants: 'zoneOfProtection', SafeHavenActivate: 'safeHaven', EndOngoing: undefined, UnionActivate: 'transcendentUnion', ClarityActivate: 'bookOfVyola', LinkTransfer: undefined, ChainLightning: 'chainLightning', SplinteringStrike: 'splinteringStrike', DeathRun: 'deathRun', SummonActivate: undefined, SummonAttack: undefined, SummonDissolve: undefined, FamiliarDamage: 'naturalFamiliar', FamiliarSight: 'naturalFamiliar', MasteryArcanaSwap: 'arcanaTouched', MasteryCodexBonus: 'codexTouched', MasteryCodexSwap: 'codexTouched', MasteryGracePay: 'graceTouched', MasteryGraceConvert: 'graceTouched', MasteryMidnightHope: 'midnightTouched', MasteryMidnightDamage: 'midnightTouched', MasterySageDouble: 'sageTouched', MasterySageNatural: 'sageTouched', MasterySplendor: 'splendorTouched', MasteryValorRepair: 'valorTouched',
}

/** Risolve un comando confermato; il tiro azione e i suoi premi ordinari restano nel responsabile del tiro. */
export function resolveCoreCardAction(pcs: PC[], combat: Combat | null, fear: number, request: CoreCardRequest, rng: Rng = Math.random): CoreCardActionResult {
  const fail = (problem: string): CoreCardActionResult => ({ problem })
  if (!request || request.confirmed !== true || !id(request.eventId) || !id(request.ownerId) || !id(request.cardId) || !Object.hasOwn(KIND_CARD, request.kind) || !int(fear, 0, MAX_FEAR)) return fail(t('Conferma fonte, evento, portate e presupposti narrativi del comando.'))
  if ('crit' in request && request.crit !== undefined && typeof request.crit !== 'boolean') return fail(t('Il critico deve corrispondere al tiro originale confermato.'))
  const original = pcs.find((p) => p.id === request.ownerId), owned = original?.domainCards.find((d) => d.id === request.cardId)
  const passiveMaintenance = ['EndOngoing', 'ZoneReduce', 'ZoneOccupants', 'LinkTransfer', 'SummonDissolve'].includes(request.kind)
  if (!original || !passiveMaintenance && (!living(original) || original.unconscious || original.hpMarked >= original.hpMax) || !owned || owned.permanentVault) return fail(t('Possessore o carta non disponibili.'))
  const blocked = cursedActionProblem(original)
  if (blocked && !passiveMaintenance) return fail(blocked)
  let key = KIND_CARD[request.kind]
  const originalState = stateOf(original), stamp = `action:${request.kind}:${token([request.cardId, request.eventId])}`
  if (originalState.resolvedEvents.includes(stamp)) return fail(t('Questo comando è già stato risolto per l’evento.'))
  if (originalState.ongoing.length >= 50 && ['ZoneActivate', 'UnionActivate', 'ClarityActivate'].includes(request.kind)) return fail(t('Troppe fonti persistenti: termina un effetto prima di crearne un altro.'))
  const maintenance = ['EndOngoing', 'LinkTransfer', 'SigilSpend', 'ZoneReduce', 'ZoneOccupants', 'SummonAttack', 'SummonDissolve', 'FamiliarDamage', 'FamiliarSight'].includes(request.kind)
  if (request.kind === 'SummonActivate') {
    if (!summonKinds.includes(request.summonKind)) return fail(t('Evocazione non riconosciuta.'))
    key = summonKey[request.summonKind]
  }
  if (key && !isCoreCard(owned.card, key) || !maintenance && !owned.inLoadout) return fail(t('La carta richiesta non è in dotazione o non corrisponde al comando.'))
  if (request.kind.startsWith('Mastery') && (!key || !coreMasteryActive(original, CORE_CARDS[key].domain))) return fail(t('La Padronanza richiede almeno quattro carte del suo dominio in dotazione.'))
  let owner = original, nextPcs = pcs, nextCombat = combat, nextFear = fear, state = originalState
  let reaction: CoreCardReaction | undefined, detail = ''
  const setPc = (pc: PC) => { if (pc.id === owner.id) owner = pc; nextPcs = nextPcs.map((p) => p.id === pc.id ? pc : p) }
  const pay = (cost: PcCosts): string | undefined => {
    const paid = spendPcCosts(owner, cost, pcStats(owner).armorScore)
    if (!paid.pc) return paid.problem
    owner = paid.pc; return undefined
  }
  const consumeUse = (name: string, refresh: 'rest' | 'longRest', suffix: string = request.kind): string | undefined => {
    if (key) { const problem = coreCardLimitedUseProblem(owner, key, suffix); if (problem) return problem }
    const resourceId = `${PREFIX}use:${suffix}`, previous = owner.resources?.filter((r) => r.id === resourceId) ?? []
    if (previous.length > 1 || previous.length === 1 && previous[0].current !== 1) return t('Il beneficio ha già consumato il suo utilizzo: attendi la ricarica prevista.')
    const remaining = (owner.resources ?? []).filter((r) => r.id !== resourceId)
    if (remaining.length >= 100) return t('Serve spazio per registrare l’utilizzo della carta.')
    owner = { ...owner, resources: [...remaining, { id: resourceId, name, source: 'Carta dominio', current: 0, max: 1, refresh }] }
    return undefined
  }
  const readDice = (count: number, sides: number, values?: number[]): number[] | undefined => {
    if (!int(count, 0, 100) || !int(sides, 2, 100)) return undefined
    const dice = values === undefined ? Array.from({ length: count }, () => rollDie(sides, rng)) : values
    return Array.isArray(dice) && dice.length === count && Array.from(dice).every((n) => int(n, 1, sides)) ? dice : undefined
  }
  const targetPc = (targetId: string) => nextPcs.find((p) => p.id === targetId && !p.dead)
  const targetsValid = (targets: CoreDamageTarget[]): boolean => !!nextCombat && Array.isArray(targets) && targets.length > 0 && targets.length <= 50 && Array.from(targets).every((t) => t && id(t.id) && ['none', 'resistant', 'immune'].includes(t.resistance) && nextCombat!.adversaries.some((a) => a.id === t.id && !a.defeated)) && new Set(targets.map((t) => t.id)).size === targets.length
  const damageEnemy = (target: CoreDamageTarget, amount: number) => {
    nextCombat = { ...nextCombat!, adversaries: nextCombat!.adversaries.map((enemy) => {
      if (enemy.id !== target.id) return enemy
      const damage = resolveDamage({ amount, ...effectiveThresholds(enemy), resistance: target.resistance })
      const hpMarked = Math.min(enemy.template.hp, enemy.hpMarked + damage.hp)
      return { ...enemy, hpMarked, defeated: hpMarked >= enemy.template.hp }
    }) }
  }
  const activate = (kind: CoreOngoingKind, targetIds: string[], tokens = 0, enemyId?: string) => {
    const entry: CoreCardOngoing = { id: `${PREFIX}${kind}:${token([owner.id, owned.id, request.eventId])}`, ownerId: owner.id, cardId: owned.id, kind, targetIds, tokens, ...(enemyId ? { enemyId } : {}) }
    state = { ...state, ongoing: [...state.ongoing.filter((e) => !singleOngoingKinds.includes(kind) || e.kind !== kind), entry] }
  }
  const ongoing = (ongoingId: string) => state.ongoing.find((e) => e.id === ongoingId && e.cardId === owned.id)
  const summon = (summonId: string) => state.summons.find((s) => s.id === summonId && s.cardId === owned.id)
  const dropOngoing = (ongoingId: string) => { state = { ...state, ongoing: state.ongoing.filter((e) => e.id !== ongoingId) } }
  const replaceOngoing = (entry: CoreCardOngoing) => { state = { ...state, ongoing: state.ongoing.map((e) => e.id === entry.id ? entry : e) } }
  const dropSummon = (summonId: string) => { state = { ...state, summons: state.summons.filter((s) => s.id !== summonId) } }
  const optionalFearDie = (die: unknown) => int(die, 1, 20)

  switch (request.kind) {
    case 'HealingHands': {
      const target = targetPc(request.targetId)
      if (!target || target.id === owner.id || typeof request.success !== 'boolean' || !['hp', 'stress'].includes(request.choice)) return fail(t('Mani Guaritrici richiede un’altra creatura e l’esito del tiro.'))
      const used = consumeUse(t('Mani Guaritrici · {name}', { name: target.name }), 'longRest', `healing:${encodeURIComponent(target.id)}`)
      if (used) return fail(used)
      const problem = pay({ stress: 1 }); if (problem) return fail(problem)
      const amount = request.success ? 2 : 1
      setPc(request.choice === 'hp' ? { ...target, hpMarked: Math.max(0, target.hpMarked - amount), unconscious: false } : { ...target, stressMarked: Math.max(0, target.stressMarked - amount) })
      detail = t('{name}: recupera {amount} {choice}; limite registrato per destinatario fino al riposo lungo del possessore.', { name: target.name, amount, choice: request.choice === 'hp' ? 'PF' : t('Stress') })
      break
    }
    case 'Counterspell':
      if (typeof request.success !== 'boolean') return fail(t('Inserisci l’esito della reazione di Contromagia.'))
      if (request.success) owner = { ...owner, domainCards: owner.domainCards.map((d) => d.id === owned.id ? { ...d, inLoadout: false } : d) }
      detail = request.success ? t('Effetto magico interrotto e conseguenze evitate; carta in riserva.') : t('Contromagia fallita; carta conservata in dotazione.')
      break
    case 'SigilActivate':
      if (!nextCombat?.adversaries.some((a) => a.id === request.enemyId && !a.defeated)) return fail(t('Scegli un avversario attivo per il Sigillo.'))
      activate('sigil', [], 0, request.enemyId); nextFear = Math.min(MAX_FEAR, nextFear + 1)
      detail = t('Sigillo del Castigo applicato; il GM ottiene 1 Paura.')
      break
    case 'SigilSpend': {
      const entry = ongoing(request.ongoingId)
      if (!entry || entry.kind !== 'sigil' || entry.enemyId !== request.enemyId || !nextCombat?.adversaries.some((a) => a.id === request.enemyId && !a.defeated) || entry.tokens < 1) return fail(t('Conferma il colpo riuscito contro l’avversario segnato e i suoi dadi accumulati.'))
      const dice = readDice(entry.tokens, 8, request.dice); if (!dice) return fail(t('Inserisci un d8 valido per ogni dado del Sigillo.'))
      reaction = { extraDamage: dice.reduce((a, b) => a + b, 0) + (request.crit ? dice.length * 8 : 0) }; replaceOngoing({ ...entry, tokens: 0 })
      detail = t('Sigillo del Castigo: +{extraDamage} danni; dadi consumati.', { extraDamage: reaction.extraDamage })
      break
    }
    case 'FlightActivate': {
      if (typeof request.success !== 'boolean') return fail(t('Inserisci l’esito del Tiro Incantesimo 15.'))
      const agility = pcStats(owner).traits.agility
      if (!int(agility, -100, 100)) return fail(t('Agilità non valida per i gettoni di Volare.'))
      if (request.success) activate('flight', [owner.id], Math.max(1, agility))
      detail = request.success ? t('Volo attivo; il gettone si consuma dopo ogni tiro azione del possessore.') : t('Volare fallito.')
      break
    }
    case 'InvisibilityActivate': {
      const target = targetPc(request.targetId), trait = owner.spellcastTrait
      if (!target || !trait || typeof request.success !== 'boolean') return fail(t('Scegli un destinatario e un tratto da Incantatore valido.'))
      if (request.success) {
        const tokens = pcStats(owner).traits[trait]
        if (!int(tokens, 1, 100)) return fail(t('Invisibilità richiede un tratto da Incantatore positivo per i gettoni.'))
        const problem = pay({ stress: 1 }); if (problem) return fail(problem)
        activate('invisibility', [target.id], tokens)
      }
      detail = request.success ? t('{name}: Invisibile; gli attacchi contro di lui hanno svantaggio, gettoni consumati dopo le sue azioni.', { name: target.name }) : t('Invisibilità fallita.')
      break
    }
    case 'ZoneActivate':
      if (typeof request.success !== 'boolean' || !ids(request.targetIds) || !request.targetIds.length || request.targetIds.some((i) => !targetPc(i))) return fail(t('Conferma le creature nella zona e l’esito del Tiro Incantesimo 16.'))
      if (request.success) { const problem = consumeUse(t('Aura di Protezione'), 'longRest'); if (problem) return fail(problem); activate('zone', request.targetIds, 1) }
      detail = request.success ? t('Aura di Protezione attiva con dado 1; aggiorna gli occupanti con il GM prima di ridurre il danno.') : t('Aura di Protezione fallita.')
      break
    case 'ZoneReduce': {
      const entry = ongoing(request.ongoingId)
      if (!entry || entry.kind !== 'zone' || !entry.targetIds.includes(request.targetId) || !targetPc(request.targetId) || !int(request.amount, 1)) return fail(t('Il destinatario deve subire danni effettivi nella zona protetta confermata.'))
      reaction = { damageReduction: Math.min(entry.tokens, request.amount) }
      if (entry.tokens === 6) dropOngoing(entry.id); else replaceOngoing({ ...entry, tokens: entry.tokens + 1 })
      detail = t('Aura di Protezione: −{damageReduction} danni prima delle soglie; dado avanzato.', { damageReduction: reaction.damageReduction })
      break
    }
    case 'ZoneOccupants': {
      const entry = ongoing(request.ongoingId)
      if (!entry || entry.kind !== 'zone' || !ids(request.targetIds) || request.targetIds.some((i) => !targetPc(i))) return fail(t('Conferma le creature attualmente nella zona protetta.'))
      replaceOngoing({ ...entry, targetIds: [...request.targetIds] }); detail = t('Occupanti della zona aggiornati senza consumare o ricaricare il dado.')
      break
    }
    case 'SafeHavenActivate': {
      const problem = pay({ hope: 2 }); if (problem) return fail(problem)
      activate('safeHaven', [owner.id]); detail = t('Rifugio Sicuro: possessore all’interno, una mossa di interludio aggiuntiva; usa Termina quando esce.')
      break
    }
    case 'EndOngoing':
      if (!ongoing(request.ongoingId)) return fail(t('Effetto non più presente per questa carta e questo possessore.'))
      dropOngoing(request.ongoingId); detail = t('Effetto della propria carta terminato; le altre fonti restano attive.')
      break
    case 'UnionActivate':
    case 'ClarityActivate': {
      if (!ids(request.targetIds) || request.targetIds.length < 2 || request.kind === 'ClarityActivate' && request.targetIds.length !== 2 || request.targetIds.some((i) => !targetPc(i))) return fail(t('Conferma creature consenzienti distinte: due per Lucidità, almeno due per Unione.'))
      const problem = consumeUse(request.kind === 'UnionActivate' ? t('Unione Trascendente') : t('Lucidità Condivisa'), 'longRest'); if (problem) return fail(problem)
      const payment = pay({ hope: request.kind === 'UnionActivate' ? 5 : 1 }); if (payment) return fail(payment)
      activate(request.kind === 'UnionActivate' ? 'union' : 'clarity', request.targetIds)
      detail = t('Legame registrato fra creature consenzienti; i segni vengono assegnati prima di applicarli, senza curare segni precedenti.')
      break
    }
    case 'LinkTransfer': {
      const entry = ongoing(request.ongoingId), from = targetPc(request.fromId), to = targetPc(request.toId)
      if (!entry || !['union', 'clarity'].includes(entry.kind) || !from || !to || from.id === to.id || !entry.targetIds.includes(from.id) || !entry.targetIds.includes(to.id) || !['hp', 'stress'].includes(request.track) || request.track === 'hp' && entry.kind !== 'union' || !int(request.amount, 1, 100)) return fail(t('Riassegnazione non valida: entrambi consenzienti, nello stesso legame e segni ancora da applicare.'))
      if (request.track === 'hp') setPc({ ...to, hpMarked: Math.min(to.hpMax, to.hpMarked + request.amount) })
      else { const marks = markStress({ marked: to.stressMarked, max: to.stressMax }, request.amount); setPc({ ...to, stressMarked: marks.stressMarked, hpMarked: Math.min(to.hpMax, to.hpMarked + marks.hpOverflow) }) }
      reaction = { redirected: { fromId: from.id, toId: to.id, track: request.track, amount: request.amount } }
      detail = t('{amount} {track} pendenti assegnati a {name} invece di {name2}.', { amount: request.amount, track: request.track === 'hp' ? 'PF' : t('Stress'), name: to.name, name2: from.name })
      break
    }
    case 'ChainLightning': {
      if (!Array.isArray(request.waves) || request.waves.length > 50 || !Array.from(request.waves).every((w) => w && Array.isArray(w.targets) && w.targets.length > 0)) return fail(t('Inserisci le ondate del Fulmine e le reazioni di ciascun bersaglio; nessuna ondata se il Tiro Incantesimo non colpisce.'))
      const all = request.waves.flatMap((w) => w.targets)
      if (!all.length) { const problem = pay({ stress: 2 }); if (problem) return fail(problem); detail = t('Fulmine a Catena: 2 Stress pagati, nessun bersaglio colpito dal Tiro Incantesimo.'); break }
      if (!targetsValid(all) || all.some((t) => typeof t.reactionPassed !== 'boolean')) return fail(t('Bersagli del Fulmine non validi, ripetuti o senza reazione confermata.'))
      for (let i = 1; i < request.waves.length; i++) if (!request.waves[i - 1].targets.some((t) => !t.reactionPassed && t.resistance !== 'immune')) return fail(t('Il Fulmine prosegue solo da bersagli che hanno subito danni nell’ondata precedente.'))
      const problem = pay({ stress: 2 }); if (problem) return fail(problem)
      const dice = readDice(2, 8, request.dice); if (!dice) return fail(t('Il Fulmine usa due d8 validi.'))
      const amount = dice[0] + dice[1] + 4 + (request.crit ? 16 : 0)
      for (const target of all.filter((t) => !t.reactionPassed)) damageEnemy(target, amount)
      detail = t('Fulmine a Catena: {amount} danni magici a chi fallisce; ogni creatura bersagliata una sola volta. Prima ondata: solo successi del Tiro Incantesimo; prossimità delle ondate confermata dal GM.', { amount })
      break
    }
    case 'SplinteringStrike': {
      if (request.version === 'core-1.2' && Array.isArray(request.allocations) && request.allocations.length === 0 && request.damagePool === 0) { const problem = pay({ hope: 1 }); if (problem) return fail(problem); detail = t('Colpo Frammentante: 1 Speranza pagata, nessun colpo riuscito e utilizzo lungo non consumato.'); break }
      if (request.version !== 'core-1.2' || !targetsValid(request.allocations) || !int(request.damagePool) || !int(request.dieSides, 2, 100) || request.allocations.some((a) => !int(a.amount) || !int(a.extraDie, 1, request.dieSides)) || request.allocations.reduce((n, a) => n + a.amount, 0) !== request.damagePool) return fail(t('Colpo Frammentante 1.2: distribuisci esattamente un solo tiro di danno e un dado aggiuntivo valido per bersaglio colpito.'))
      const used = consumeUse(t('Colpo Frammentante'), 'longRest'); if (used) return fail(used)
      const payment = pay({ hope: 1 }); if (payment) return fail(payment)
      for (const target of request.allocations) damageEnemy(target, target.amount + target.extraDie)
      detail = t('Colpo Frammentante 1.2: riserva distribuita una sola volta; ciascun bersaglio riceve il proprio dado aggiuntivo.')
      break
    }
    case 'DeathRun': {
      if (Array.isArray(request.targets) && request.targets.length === 0 && Array.isArray(request.removeIndices) && !request.removeIndices.length) { const problem = pay({ hope: 3 }); if (problem) return fail(problem); detail = t('Corsa di Morte: 3 Speranze pagate, nessun bersaglio colpito.'); break }
      const dice = readDice(request.dice?.length ?? 0, request.dieSides, request.dice)
      if (!targetsValid(request.targets) || !dice?.length || !int(request.bonus, -1000, 1000) || !Array.isArray(request.removeIndices) || request.removeIndices.length !== request.targets.length - 1 || request.targets.length > dice.length) return fail(t('Corsa di Morte richiede dadi della prima arma con Competenza +1, bersagli in ordine e un dado rimosso per passaggio.'))
      const remaining = [...dice], amounts = [Math.max(0, remaining.reduce((a, b) => a + b, 0) + request.bonus)]
      for (const index of request.removeIndices) { if (!int(index, 0, remaining.length - 1)) return fail(t('Indice del dado da rimuovere non valido per questa tappa.')); remaining.splice(index, 1); amounts.push(Math.max(0, remaining.reduce((a, b) => a + b, 0) + request.bonus)) }
      const problem = pay({ hope: 3 }); if (problem) return fail(problem)
      request.targets.forEach((target, index) => damageEnemy(target, amounts[index]))
      detail = t('Corsa di Morte: danni in ordine {v}; percorso rettilineo e Competenza iniziale +1 confermati dal GM.', { v: amounts.join(', ') })
      break
    }
    case 'SummonActivate': {
      if (request.zoneId !== undefined && !id(request.zoneId) || request.flying !== undefined && typeof request.flying !== 'boolean' || request.flying && request.summonKind !== 'naturalFamiliar') return fail(t('Posizione o volo dell’evocazione non validi.'))
      const problem = pay({ hope: 1 + Number(request.summonKind === 'naturalFamiliar' && request.flying === true) }); if (problem) return fail(problem)
      const entry: CoreCardSummon = { id: `${PREFIX}summon:${request.summonKind}:${token([owner.id, owned.id, request.eventId])}`, ownerId: owner.id, cardId: owned.id, kind: request.summonKind, flying: request.flying === true, ...(request.zoneId ? { zoneId: request.zoneId } : {}) }
      state = { ...state, summons: [...state.summons.filter((s) => s.kind !== entry.kind), entry] }
      detail = t('Evocazione registrata; una sola della stessa specie per possessore, con dissoluzione propria.')
      break
    }
    case 'SummonAttack': {
      const entry = summon(request.summonId)
      if (!entry || !isCoreCard(owned.card, summonKey[entry.kind]) || entry.kind === 'naturalFamiliar' || !targetsValid([request.target]) || typeof request.success !== 'boolean') return fail(t('Evocazione o bersaglio non disponibili per questo attacco.'))
      if (request.success) {
        const trait = owner.spellcastTrait
        if (entry.kind === 'midnightSpirit' && !trait) return fail(t('Lo Spirito richiede il tratto da Incantatore.'))
        const count = entry.kind === 'construct' ? 2 : pcStats(owner).traits[trait as TraitKey]
        const dice = readDice(count, entry.kind === 'construct' ? 10 : 6, request.dice)
        if (!dice) return fail(t('Inserisci i dadi validi dell’evocazione: Costrutto 2d10+3, Spirito d6 pari al tratto da Incantatore.'))
        damageEnemy(request.target, dice.reduce((a, b) => a + b, 0) + (entry.kind === 'construct' ? 3 : 0) + (request.crit ? count * (entry.kind === 'construct' ? 10 : 6) : 0))
      }
      if (entry.kind === 'midnightSpirit') dropSummon(entry.id)
      detail = request.success ? t('Attacco dell’evocazione risolto; lo Spirito di Mezzanotte si dissipa dopo il comando.') : t('Attacco fallito; lo Spirito di Mezzanotte si dissipa dopo il comando.')
      break
    }
    case 'SummonDissolve':
      if (!summon(request.summonId)) return fail(t('Evocazione non più disponibile per questa fonte.'))
      dropSummon(request.summonId); detail = t('La propria evocazione si dissolve.')
      break
    case 'FamiliarDamage': {
      const entry = summon(request.summonId)
      if (!entry || entry.kind !== 'naturalFamiliar' || !nextCombat?.adversaries.some((a) => a.id === request.enemyId)) return fail(t('Conferma il famiglio entro Mischia dall’avversario appena danneggiato.'))
      const dice = readDice(1, 6, request.die === undefined ? undefined : [request.die]); if (!dice) return fail(t('Inserisci un d6 valido per il Famiglio.'))
      reaction = { extraDamage: dice[0] + (request.crit ? 6 : 0) }; detail = t('Famiglio della Natura: +{extraDamage} danni contro l’avversario in Mischia con lui.', { extraDamage: reaction.extraDamage })
      break
    }
    case 'FamiliarSight': {
      const entry = summon(request.summonId)
      if (!entry || entry.kind !== 'naturalFamiliar') return fail(t('Famiglio non disponibile per vedere attraverso i suoi occhi.'))
      const problem = pay({ stress: 1 }); if (problem) return fail(problem)
      detail = t('Famiglio della Natura: 1 Stress per vedere attraverso i suoi occhi.')
      break
    }
    case 'MasteryArcanaSwap': {
      if (!optionalFearDie(request.hopeDie) || !optionalFearDie(request.fearDie)) return fail(t('Inserisci i due risultati originali dei Dadi Dualità.'))
      const problem = consumeUse(t('Padronanza dell’Arcano · scambio'), 'rest'); if (problem) return fail(problem)
      reaction = { duality: { hope: request.fearDie, fear: request.hopeDie } }; detail = t('Scambiati i risultati originali dei Dadi Dualità, prima di applicarne le conseguenze.')
      break
    }
    case 'MasteryCodexBonus': {
      const problem = pay({ stress: 1 }); if (problem) return fail(problem)
      reaction = { spellcastBonus: pcStats(owner).proficiency }; detail = t('Padronanza del Codice: +{spellcastBonus} al solo Tiro Incantesimo corrente.', { spellcastBonus: reaction.spellcastBonus })
      break
    }
    case 'MasteryCodexSwap': {
      const replacement = owner.domainCards.find((d) => d.id === request.replacementId && !d.inLoadout && !d.permanentVault)
      if (!replacement) return fail(t('Scegli una carta della riserva disponibile da scambiare con la Padronanza.'))
      const problem = consumeUse(t('Padronanza del Codice · scambio'), 'rest'); if (problem) return fail(problem)
      owner = { ...owner, domainCards: owner.domainCards.map((d) => d.id === owned.id ? { ...d, inLoadout: false } : d.id === replacement.id ? { ...d, inLoadout: true } : d) }
      detail = t('Padronanza del Codice scambiata con la riserva senza Costo di Richiamo.')
      break
    }
    case 'MasteryGracePay': {
      if (!int(request.stress, 1, 100)) return fail(t('Conferma un costo Stress ancora da pagare.'))
      const problem = pay({ armor: request.stress }); if (problem) return fail(problem)
      detail = t('{stress} Caselle Armatura pagate invece di altrettanti Stress del costo originale; non pagare di nuovo quel costo.', { stress: request.stress })
      break
    }
    case 'MasteryGraceConvert': {
      const enemy = nextCombat?.adversaries.find((a) => a.id === request.targetId && !a.defeated)
      if (!enemy || !int(request.hp, 1, 100)) return fail(t('Conferma i PF ancora da infliggere all’avversario, da sostituire con Stress.'))
      const converted = markAdversaryStress(enemy, request.hp)
      nextCombat = { ...nextCombat!, adversaries: nextCombat!.adversaries.map((a) => a.id === enemy.id ? converted : a) }
      detail = t('Padronanza della Grazia: {hp} Stress invece dei PF pendenti; overflow ordinario dello Stress applicato.', { hp: request.hp })
      break
    }
    case 'MasteryMidnightHope': {
      if (owner.hope !== 0 || typeof request.fearAlreadyGained !== 'boolean' || request.fearAlreadyGained && fear < 1) return fail(t('La Padronanza della Mezzanotte richiede 0 Speranza e una Paura che il GM starebbe ottenendo.'))
      const problem = consumeUse(t('Padronanza della Mezzanotte · Speranza'), 'rest'); if (problem) return fail(problem)
      owner = { ...owner, hope: Math.min(Math.max(0, MAX_HOPE - owner.scars) + companionHopeBonus(owner), 1) }
      if (request.fearAlreadyGained) nextFear--
      detail = t('Una Speranza al posto della Paura del GM; se ancora pendente, non aggiungerla successivamente.')
      break
    }
    case 'MasteryMidnightDamage': {
      if (!optionalFearDie(request.fearDie)) return fail(t('Inserisci il risultato originale del Dado Paura del colpo riuscito.'))
      const problem = pay({ stress: 1 }); if (problem) return fail(problem)
      reaction = { extraDamage: request.fearDie }; detail = t('Padronanza della Mezzanotte: +{fearDie} danni dal Dado Paura originale.', { fearDie: request.fearDie })
      break
    }
    case 'MasterySageDouble': {
      if (!['agility', 'instinct'].includes(request.trait)) return fail(t('Scegli Agilità o Istinto prima di tirare.'))
      const problem = consumeUse(t('Padronanza della Saggezza · raddoppio'), 'rest'); if (problem) return fail(problem)
      reaction = { traitBonus: { trait: request.trait, amount: pcStats(owner).traits[request.trait] } }; detail = t('Tratto raddoppiato soltanto per questo tiro, senza cambiare il valore base.')
      break
    }
    case 'MasterySageNatural':
      reaction = { spellcastBonus: 2 }; detail = t('Padronanza della Saggezza: ambiente naturale confermato, +2 al Tiro Incantesimo corrente.')
      break
    case 'MasterySplendor': {
      if (!int(request.hp, 1, 100) || !['hope', 'stress'].includes(request.choice)) return fail(t('Conferma i PF pendenti e la risorsa che li sostituisce.'))
      const used = consumeUse(t('Padronanza dello Splendore · protezione'), 'longRest'); if (used) return fail(used)
      const payment = pay(request.choice === 'hope' ? { hope: request.hp } : { stress: request.hp }); if (payment) return fail(payment)
      reaction = { cancelHp: request.hp }; detail = t('Padronanza dello Splendore: {hp} {choice} al posto dei PF pendenti.', { hp: request.hp, choice: request.choice === 'hope' ? t('Speranza') : t('Stress') })
      break
    }
    case 'MasteryValorRepair':
      if (!int(request.hp, 1, 100) || request.armorSpent !== 0) return fail(t('Conferma almeno un PF subito senza segnare una Casella Armatura.'))
      owner = { ...owner, armorMarked: Math.max(0, owner.armorMarked - 1) }; detail = t('Padronanza del Valore: riparata una Casella Armatura dopo PF subiti senza usarne.')
      break
  }
  owner = withState(owner, remember(state, stamp)); setPc(owner)
  return { pcs: syncEffects(nextPcs), ...(nextCombat ? { combat: nextCombat } : {}), fear: nextFear, note: `${owner.name}: ${detail}`, ...(reaction ? { reaction } : {}) }
}
