import type { AdversaryInstance, Campaign, Combat, PC, PcEffect, PcEvent, PcResource } from '../types.ts'
import { MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { rollDie, type Rng } from './dice.ts'
import { spendPcCosts } from './pcCosts.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export const DREAD_STATE_KEYS = ['dread-liminal-veil', 'dread-spectral-mist', 'dread-dread-mastery', 'dread-dark-army', 'dread-savor-anguish', 'dread-dread-avatar', 'dread-invoke-torment'] as const
export type DreadStateKey = typeof DREAD_STATE_KEYS[number]
export const DREAD_STATE_NAMES: Record<DreadStateKey, string> = {
  'dread-liminal-veil': t('Velo Liminale'), 'dread-spectral-mist': t('Foschia Spettrale'), 'dread-dread-mastery': t('Padronanza del Terrore'),
  'dread-dark-army': t('Armata delle Tenebre'), 'dread-savor-anguish': t('Assaporare l’Angoscia'), 'dread-dread-avatar': t('Avatar del Terrore'), 'dread-invoke-torment': t('Invocare il Tormento'),
}
export interface DreadStateResult { pcs?: PC[]; combat?: Combat; fearDelta?: number; note?: string; problem?: string }
const integer = (v: unknown, min = 0): v is number => Number.isSafeInteger(v) && (v as number) >= min
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.length <= 240
const capable = (p: PC) => !p.dead && !p.unconscious && integer(p.hpMax, 1) && integer(p.hpMarked) && p.hpMarked < p.hpMax
const prefix = 'dread:states:'
const USE_COUNTER_IDS = new Map(DREAD_STATE_KEYS.map((key) => [key, `${prefix}use:${key}`]))
const tokenId = (key: DreadStateKey) => `${prefix}tokens:${key}`
const stateId = (key: DreadStateKey, ownerId: string) => `${prefix}active:${key}:${encodeURIComponent(ownerId)}`
const receiptPrefix = (key: DreadStateKey, kind: string) => `${prefix}receipt:${key}:${kind}:`
const receiptId = (key: DreadStateKey, kind: string, eventId: string) => `${receiptPrefix(key, kind)}${encodeURIComponent(eventId)}`
const keyOf = (value: unknown): value is DreadStateKey => typeof value === 'string' && DREAD_STATE_KEYS.includes(value as DreadStateKey)
const replace = (pcs: PC[], pc: PC) => pcs.map((p) => p.id === pc.id ? pc : p)
const effect = (key: DreadStateKey, owner: PC, expires: PcEffect['expires']): PcEffect => ({ id: stateId(key, owner.id), name: DREAD_STATE_NAMES[key], source: 'Carta dominio', cardId: activeDomainMechanic(owner, key)?.id, expires, conditions: [] })

/** I gettoni sono manuali; solo il contatore d'uso si ricarica con il riposo appropriato. */
export function dreadStateProblem(pc: PC): string | null {
  if (pc.resources !== undefined && !Array.isArray(pc.resources) || pc.effects !== undefined && !Array.isArray(pc.effects)) return t('Stati Terrore non validi: verifica risorse ed effetti.')
  const own = (pc.resources ?? []).filter((r) => typeof r?.id === 'string' && r.id.startsWith(prefix))
  if (new Set(own.map((r) => r.id)).size !== own.length) return t('Risorse Terrore duplicate.')
  for (const r of own) {
    if (!integer(r.current) || !integer(r.max) || r.current > r.max) return t('Riserva Terrore non valida.')
    const key = r.id.slice(r.id.startsWith(`${prefix}use:`) ? `${prefix}use:`.length : `${prefix}tokens:`.length)
    if (!keyOf(key)) return t('Identità della riserva Terrore non valida.')
    if (r.id === USE_COUNTER_IDS.get(key)) {
      if (!['dread-liminal-veil', 'dread-dread-mastery', 'dread-dark-army'].includes(key) || r.max !== 1 || r.refresh !== (key === 'dread-dark-army' ? 'longRest' : 'rest')) return t('Ricarica o capienza dell’utilizzo Terrore non valida.')
    } else if (r.id !== tokenId(key) || !['dread-liminal-veil', 'dread-dark-army'].includes(key) || r.refresh !== 'manual' || r.max > (key === 'dread-dark-army' ? 8 : 12)) return t('Gettoni Terrore non validi: non si ricaricano da soli.')
  }
  const effects = (pc.effects ?? []).filter((e) => typeof e?.id === 'string' && e.id.startsWith(prefix))
  if (new Set(effects.map((e) => e.id)).size !== effects.length || effects.some((e) => !Array.isArray(e.conditions) || e.conditions.length || !['manual', 'scene'].includes(e.expires))) return t('Effetti Terrore duplicati o non validi.')
  return null
}

function ownerFor(pcs: PC[], party: PC[], id: string, key?: DreadStateKey): { pc?: PC; problem?: string } {
  const matches = pcs.filter((p) => p.id === id), pc = matches[0]
  if (!text(id) || matches.length !== 1 || party.filter((p) => p.id === id).length !== 1 || !capable(pc)) return { problem: t('Serve un PG disponibile nel gruppo dell’avventura.') }
  const problem = dreadStateProblem(pc)
  if (problem) return { problem }
  if (key && !activeDomainMechanic(pc, key)) return { problem: t('{DREAD_STATE_NAMES} richiede la carta configurata in dotazione, senza limiti generici conflittuali.', { DREAD_STATE_NAMES: DREAD_STATE_NAMES[key] }) }
  return { pc }
}
const used = (pc: PC, key: DreadStateKey) => pc.resources?.find((r) => r.id === USE_COUNTER_IDS.get(key))?.current === 0
const seen = (pc: PC, key: DreadStateKey, kind: string, eventId: string) => !!pc.effects?.some((e) => e.id === receiptId(key, kind, eventId))
function receipt(pc: PC, key: DreadStateKey, kind: string, eventId: string): PC {
  return { ...pc, effects: [...(pc.effects ?? []).filter((e) => !e.id.startsWith(receiptPrefix(key, kind))), { id: receiptId(key, kind, eventId), name: t('{DREAD_STATE_NAMES} · evento risolto', { DREAD_STATE_NAMES: DREAD_STATE_NAMES[key] }), source: 'Carta dominio', expires: 'manual', conditions: [] }] }
}
function roomProblem(pc: PC, resources: string[], effects: { id: string; replacePrefix?: string }[]): string | null {
  const nextResources = new Set((pc.resources ?? []).map((r) => r.id))
  for (const id of resources) nextResources.add(id)
  let nextEffects = (pc.effects ?? []).map((e) => e.id)
  for (const e of effects) nextEffects = [...nextEffects.filter((id) => e.replacePrefix ? !id.startsWith(e.replacePrefix) : id !== e.id), e.id]
  return nextResources.size > 100 || nextEffects.length > 100 ? t('Il comando supererebbe il limite tecnico di 100 risorse o effetti: libera spazio prima di pagare o tirare.') : null
}
const receiptRoom = (pc: PC, key: DreadStateKey, kind: string, eventId: string) => roomProblem(pc, [], [{ id: receiptId(key, kind, eventId), replacePrefix: receiptPrefix(key, kind) }])
function resource(pc: PC, key: DreadStateKey, kind: 'use' | 'tokens', current: number, max: number): PC {
  const id = kind === 'use' ? USE_COUNTER_IDS.get(key)! : tokenId(key)
  const r: PcResource = { id, name: `${DREAD_STATE_NAMES[key]}${kind === 'tokens' ? t(' · gettoni') : t(' · utilizzo')}`, source: 'Carta dominio', current, max, refresh: kind === 'tokens' ? 'manual' : key === 'dread-dark-army' ? 'longRest' : 'rest' }
  return { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== id), r] }
}

/** Attivare gli automatismi non rende nuovamente disponibile un uso generico già speso. */
export function preserveDreadStateUse(pc: PC, key: DreadStateKey, spent: boolean): { pc?: PC; problem?: string } {
  const problem = dreadStateProblem(pc)
  if (problem) return { problem }
  if (typeof spent !== 'boolean' || !keyOf(key)) return { problem: t('Configurazione dell’utilizzo Terrore non valida.') }
  if (!spent || !['dread-liminal-veil', 'dread-dread-mastery', 'dread-dark-army'].includes(key)) return { pc }
  if (!pc.resources?.some((r) => r.id === USE_COUNTER_IDS.get(key)) && (pc.resources?.length ?? 0) >= 100) return { problem: t('Raggiunto il limite tecnico di risorse: conserva prima spazio per l’utilizzo della carta.') }
  return { pc: resource(pc, key, 'use', 0, 1) }
}
function pay(pc: PC, hope: number, stress: number, campaign?: Campaign, rng: Rng = Math.random): { pc?: PC; note?: string; problem?: string } {
  const cost = spendPcCosts(pc, { hope, stress }, 0)
  if (!cost.pc) return { problem: cost.problem }
  const endsWolf = pc.hf?.transformation === 'werewolf' && !!pc.hf.wolfForm && stress > 0 && cost.pc.stressMarked >= cost.pc.stressMax
  const fury = prepareFuryBonus(pc, campaign, endsWolf)
  if (fury.problem) return { problem: fury.problem }
  return { pc: endsWolf ? { ...cost.pc, hf: { ...cost.pc.hf, wolfForm: false } } : cost.pc, ...(endsWolf ? { note: rollFuryDamage(pc, fury.bonus, rng).note } : {}) }
}

export const dreadStateTokens = (pc: PC, key: DreadStateKey): number => dreadStateProblem(pc) ? 0 : pc.resources?.find((r) => r.id === tokenId(key))?.current ?? 0
export const dreadStateActive = (pc: PC, key: DreadStateKey): boolean => !dreadStateProblem(pc) && !!pc.effects?.some((e) => e.id.startsWith(`${prefix}active:${key}:`))
export const dreadPhysicalImmune = (pc: PC): boolean => dreadStateActive(pc, 'dread-spectral-mist')
export const dreadMasteryAvailable = (pc: PC): boolean => !!activeDomainMechanic(pc, 'dread-dread-mastery') && pc.domainCards.filter((d) => d.inLoadout && !d.permanentVault && ['dread', 'terrore'].includes(d.card.domain.toLowerCase().trim())).length >= 4

/** Solo effetti di questo modulo: la copia non eredita una Foschia ricevuta da un altro PG. */
export function remapDreadStateEffects(pc: PC, newOwnerId: string, cardIds: ReadonlyMap<string, string>): PcEffect[] {
  return (pc.effects ?? []).filter((e) => e.id.startsWith(prefix)).flatMap((e) => {
    if (e.id.startsWith(`${prefix}active:`) && !e.id.endsWith(`:${encodeURIComponent(pc.id)}`)) return []
    const id = e.id.startsWith(`${prefix}active:`) ? `${e.id.slice(0, e.id.lastIndexOf(':') + 1)}${encodeURIComponent(newOwnerId)}` : e.id
    return [{ ...e, id, ...(e.cardId ? { cardId: cardIds.get(e.cardId) } : {}) }]
  })
}
export const isDreadStateEffect = (e: Pick<PcEffect, 'id'>): boolean => typeof e.id === 'string' && e.id.startsWith(prefix)
/** Una scheda pulita ricarica gli usi ma non inventa demoni o gettoni di un campo non attivo. */
export const cleanDreadStateResources = (pc: Pick<PC, 'resources'>): PcResource[] => (pc.resources ?? []).map((r) => ({ ...r, current: r.id.startsWith(`${prefix}tokens:`) ? 0 : r.max }))

export interface DreadActivationOptions { confirmed: boolean; fear: number; targetIds?: string[]; eventId?: string; total?: number; crit?: boolean }
/** Armata registra un Tiro Incantesimo già risolto, senza un secondo premio di Dualità. */
export function activateDreadState(pcs: PC[], party: PC[], ownerId: string, key: DreadStateKey, options: DreadActivationOptions, campaign?: Campaign, rng: Rng = Math.random): DreadStateResult {
  const owner = ownerFor(pcs, party, ownerId, key)
  if (!owner.pc) return { problem: owner.problem }
  const pc = owner.pc
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (options.confirmed !== true || !integer(options.fear) || options.fear > 12 || !['dread-liminal-veil', 'dread-spectral-mist', 'dread-dark-army', 'dread-dread-avatar'].includes(key)) return { problem: t('Conferma carta, bersagli, portata e Paura corrente prima dell’attivazione.') }
  if (key === 'dread-liminal-veil' && used(pc, key) || key === 'dread-dark-army' && used(pc, key)) return { problem: t('Utilizzo già speso: attendi il riposo previsto dalla carta.') }
  if (key === 'dread-dread-avatar' && dreadStateActive(pc, key)) return { problem: t('Avatar del Terrore è già attivo.') }
  if (key === 'dread-dark-army' && (!text(options.eventId) || !Number.isSafeInteger(options.total) || options.crit !== true && options.total! < 14 || seen(pc, key, 'activation', options.eventId))) return { problem: t('Serve il successo del nuovo Tiro Incantesimo (14), già risolto e non ancora contato.') }
  if (options.targetIds && (!Array.isArray(options.targetIds) || !Array.from(options.targetIds).every(text) || new Set(options.targetIds).size !== options.targetIds.length)) return { problem: t('Destinatari di Foschia Spettrale non validi o duplicati.') }
  const targets = key === 'dread-spectral-mist' ? [...new Set([ownerId, ...options.targetIds ?? []])] : [ownerId]
  for (const id of targets) {
    const target = ownerFor(pcs, party, id)
    if (!target.pc) return { problem: target.problem }
    const room = roomProblem(target.pc, id === ownerId && ['dread-liminal-veil', 'dread-dark-army'].includes(key) ? [USE_COUNTER_IDS.get(key)!, tokenId(key)] : [], [{ id: stateId(key, ownerId) }, ...(id === ownerId && key === 'dread-dark-army' ? [{ id: receiptId(key, 'activation', options.eventId!), replacePrefix: receiptPrefix(key, 'activation') }] : [])])
    if (room) return { problem: room }
  }
  const cost = pay(pc, key === 'dread-spectral-mist' ? 2 : 0, key === 'dread-liminal-veil' || key === 'dread-dread-avatar' ? 1 : 0, campaign, rng)
  if (!cost.pc) return { problem: cost.problem }
  let paid = cost.pc
  if (key === 'dread-liminal-veil' || key === 'dread-dark-army') {
    paid = resource(resource(paid, key, 'use', 0, 1), key, 'tokens', key === 'dread-dark-army' ? 8 : options.fear, key === 'dread-dark-army' ? 8 : options.fear)
  }
  if (key === 'dread-dark-army') paid = receipt(paid, key, 'activation', options.eventId!)
  const clean = replace(pcs, paid).map((p) => p.effects?.some((e) => e.id === stateId(key, ownerId)) ? { ...p, effects: p.effects.filter((e) => e.id !== stateId(key, ownerId)) } : p)
  const state = effect(key, pc, key === 'dread-dread-avatar' || key === 'dread-dark-army' ? 'manual' : 'scene')
  return { pcs: clean.map((p) => targets.includes(p.id) ? { ...p, effects: [...p.effects ?? [], { ...state }] } : p), note: t('{name}: {DREAD_STATE_NAMES} attivato{key}.{note}', { name: pc.name, DREAD_STATE_NAMES: DREAD_STATE_NAMES[key], key: key === 'dread-dark-army' ? t(', otto gettoni; utilizzo per lungo speso') : key === 'dread-liminal-veil' ? t(', {fear} gettoni e 1 Stress; utilizzo per riposo speso', { fear: options.fear }) : key === 'dread-spectral-mist' ? t(', 2 Speranze; destinatari e portata confermati') : t(', 1 Stress'), note: cost.note ? ` ${cost.note}` : '' }) }
}

/** Un effetto può terminare volontariamente senza ricaricare gettoni o utilizzi. */
export function endDreadState(pcs: PC[], ownerId: string, key: DreadStateKey, targetId?: string): DreadStateResult {
  const matches = pcs.filter((p) => p.id === ownerId)
  if (matches.length !== 1 || !keyOf(key) || !text(ownerId) || targetId !== undefined && !pcs.some((p) => p.id === targetId)) return { problem: t('Fonte o destinatario dell’effetto non valido.') }
  return { pcs: pcs.map((p) => {
    if (targetId && targetId !== p.id || !p.effects?.some((e) => e.id === stateId(key, ownerId)) && !(p.id === ownerId && p.resources?.some((r) => r.id === tokenId(key) && r.current > 0))) return p
    return { ...p, effects: (p.effects ?? []).filter((e) => e.id !== stateId(key, ownerId)), ...(p.id === ownerId && key !== 'dread-spectral-mist' ? { resources: (p.resources ?? []).map((r) => r.id === tokenId(key) ? { ...r, current: 0 } : r) } : {}) }
  }), note: t('{DREAD_STATE_NAMES}: effetto terminato; nessun utilizzo ricaricato.', { DREAD_STATE_NAMES: DREAD_STATE_NAMES[key] }) }
}

export function prepareDreadAction(pcs: PC[], party: PC[], ownerId: string, eventId: string, fear: number, useMasteryBonus: boolean, campaign?: Campaign, rng: Rng = Math.random): DreadStateResult & { modifier?: number } {
  const owner = ownerFor(pcs, party, ownerId)
  if (!owner.pc) return { problem: owner.problem }
  let pc = owner.pc
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!text(eventId) || !integer(fear) || fear > 12 || typeof useMasteryBonus !== 'boolean') return { problem: t('Evento o Paura dell’azione non validi.') }
  if (useMasteryBonus && (!dreadMasteryAvailable(pc) || used(pc, 'dread-dread-mastery') || seen(pc, 'dread-dread-mastery', 'bonus', eventId))) return { problem: t('Bonus di Padronanza non disponibile: quattro carte Terrore in dotazione e utilizzo per riposo richiesti.') }
  const additions = [
    ...(dreadStateActive(pc, 'dread-dread-avatar') && !seen(pc, 'dread-dread-avatar', 'action', eventId) && pc.hope > 0 ? [{ id: receiptId('dread-dread-avatar', 'action', eventId), replacePrefix: receiptPrefix('dread-dread-avatar', 'action') }] : []),
    ...(useMasteryBonus ? [{ id: receiptId('dread-dread-mastery', 'bonus', eventId), replacePrefix: receiptPrefix('dread-dread-mastery', 'bonus') }] : []),
  ]
  const room = roomProblem(pc, useMasteryBonus ? [USE_COUNTER_IDS.get('dread-dread-mastery')!] : [], additions)
  if (room) return { problem: room }
  const notes: string[] = []
  if (dreadStateActive(pc, 'dread-dread-avatar') && !seen(pc, 'dread-dread-avatar', 'action', eventId)) {
    if (!integer(pc.hope)) return { problem: t('Speranza non valida per il costo di Avatar del Terrore.') }
    if (pc.hope === 0) { pc = { ...pc, effects: (pc.effects ?? []).filter((e) => !e.id.startsWith(`${prefix}active:dread-dread-avatar:`)) }; notes.push(t('Avatar termina: manca una Speranza prima dell’azione')) }
    else { const payment = pay(pc, 1, 0, campaign, rng); if (!payment.pc) return { problem: payment.problem }; pc = receipt(payment.pc, 'dread-dread-avatar', 'action', eventId); notes.push(t('Avatar: 1 Speranza prima dell’azione')) }
  }
  if (useMasteryBonus) { pc = receipt(resource(pc, 'dread-dread-mastery', 'use', 0, 1), 'dread-dread-mastery', 'bonus', eventId); notes.push(t('Padronanza: +{fear}, utilizzo per riposo speso', { fear })) }
  return { pcs: replace(pcs, pc), modifier: useMasteryBonus ? fear : 0, note: notes.join('; ') }
}

export function suppressDreadFear(pcs: PC[], party: PC[], ownerId: string, context: { eventId: string; success: boolean; withHope: boolean; confirmed: boolean }, campaign?: Campaign, rng: Rng = Math.random): DreadStateResult {
  const owner = ownerFor(pcs, party, ownerId, 'dread-dread-mastery')
  if (!owner.pc) return { problem: owner.problem }
  const blocked = cursedActionProblem(owner.pc)
  if (blocked) return { problem: blocked }
  const pc = owner.pc, key = 'dread-dread-mastery'
  if (!dreadMasteryAvailable(pc) || context.confirmed !== true || context.success !== true || context.withHope !== false || !text(context.eventId) || seen(pc, key, 'suppress', context.eventId)) return { problem: t('Serve un nuovo successo con Paura e almeno quattro carte Terrore attive.') }
  const room = receiptRoom(pc, key, 'suppress', context.eventId)
  if (room) return { problem: room }
  const payment = pay(pc, 0, 2, campaign, rng)
  if (!payment.pc) return { problem: payment.problem }
  return { pcs: replace(pcs, receipt(payment.pc, key, 'suppress', context.eventId)), fearDelta: -1, note: t('{name}: 2 Stress, impedita la Paura del proprio successo; nessun premio ripetuto.{note}', { name: pc.name, note: payment.note ? ` ${payment.note}` : '' }) }
}

/** Dadi extra e moltiplicatore restano distinti: nessun massimo critico aggiuntivo inventato. */
export function dreadDamageContribution(pc: PC, target: AdversaryInstance | PC | null | undefined, fear: number): { avatarDice: number; tormentMultiplier: 1 | 2; problem?: string } {
  const problem = dreadStateProblem(pc)
  if (problem || !integer(fear) || fear > 12) return { avatarDice: 0, tormentMultiplier: 1, problem: problem ?? t('Paura non valida.') }
  const stressMax = target && ('template' in target ? target.template.stress : target.stressMax)
  const fullStress = !!target && integer(stressMax, 1) && integer(target.stressMarked) && target.stressMarked === stressMax
  return { avatarDice: capable(pc) && dreadStateActive(pc, 'dread-dread-avatar') ? fear : 0, tormentMultiplier: capable(pc) && !!activeDomainMechanic(pc, 'dread-invoke-torment') && fullStress ? 2 : 1 }
}

export interface DreadArmySpend { eventId: string; count: number; mode: 'attack' | 'defense'; confirmed: boolean; near?: boolean; dice?: number[] }
export function spendDreadArmy(pcs: PC[], party: PC[], ownerId: string, request: DreadArmySpend, rng: Rng = Math.random): DreadStateResult & { amount?: number } {
  const owner = ownerFor(pcs, party, ownerId)
  if (!owner.pc) return { problem: owner.problem }
  const blocked = cursedActionProblem(owner.pc)
  if (blocked) return { problem: blocked }
  const pc = owner.pc, key = 'dread-dark-army', tokens = dreadStateTokens(pc, key)
  if (!dreadStateActive(pc, key) || request.confirmed !== true || !text(request.eventId) || !['attack', 'defense'].includes(request.mode) || !integer(request.count, 1) || request.count > tokens || request.mode === 'attack' && request.near !== true || seen(pc, key, request.mode, request.eventId)) return { problem: t('Conferma un nuovo danno pertinente, la portata Prossima per l’attacco e gettoni disponibili.') }
  if (request.dice !== undefined && (!Array.isArray(request.dice) || request.dice.length !== request.count || !Array.from(request.dice).every((n) => integer(n, 1) && n <= 8))) return { problem: t('Inserisci un d8 valido per ogni gettone, prima di spendere o tirare.') }
  const room = receiptRoom(pc, key, request.mode, request.eventId)
  if (room) return { problem: room }
  const dice = request.dice ?? Array.from({ length: request.count }, () => rollDie(8, rng)), amount = dice.reduce((n, die) => n + die, 0)
  const paid = receipt(resource(pc, key, 'tokens', tokens - request.count, 8), key, request.mode, request.eventId)
  return { pcs: replace(pcs, paid), amount, note: t('{name}: Armata, {count} gettoni per {mode} {amount} danni ({v}); nessun nuovo tiro azione.', { name: pc.name, count: request.count, mode: request.mode === 'attack' ? 'aggiungere' : 'ridurre', amount, v: dice.join('+') }) }
}

export function reduceLiminalAttack(pcs: PC[], party: PC[], ownerId: string, request: { eventId: string; tokens: number; confirmed: boolean }): DreadStateResult & { penalty?: number } {
  const owner = ownerFor(pcs, party, ownerId)
  if (!owner.pc) return { problem: owner.problem }
  const blocked = cursedActionProblem(owner.pc)
  if (blocked) return { problem: blocked }
  const pc = owner.pc, key = 'dread-liminal-veil', tokens = dreadStateTokens(pc, key)
  if (!dreadStateActive(pc, key) || request.confirmed !== true || !text(request.eventId) || !integer(request.tokens, 1) || request.tokens > tokens || seen(pc, key, 'defense', request.eventId)) return { problem: t('Conferma un attacco già tirato contro di te e un numero valido di gettoni.') }
  const room = receiptRoom(pc, key, 'defense', request.eventId)
  if (room) return { problem: room }
  const max = pc.resources!.find((r) => r.id === tokenId(key))!.max
  return { pcs: replace(pcs, receipt(resource(pc, key, 'tokens', tokens - request.tokens, max), key, 'defense', request.eventId)), penalty: request.tokens, note: t('{name}: Velo Liminale, −{tokens} al risultato dell’attacco; spesi altrettanti gettoni, nessun rilancio.', { name: pc.name, tokens: request.tokens }) }
}

export interface DreadWitness { kind: 'severe' | 'defeat' | 'spotlight'; eventId: string; targetId: string; confirmed: boolean; near: boolean }
/** L'evento è già accaduto: niente danni o Paura ripetuti, una ricevuta per possessore. */
export function resolveDreadWitness(pcs: PC[], party: PC[], ownerId: string, context: DreadWitness, combat?: Combat | null, fearSpent?: number): DreadStateResult {
  const key: DreadStateKey = context.kind === 'severe' ? 'dread-savor-anguish' : context.kind === 'defeat' ? 'dread-invoke-torment' : 'dread-dread-avatar'
  const owner = ownerFor(pcs, party, ownerId, context.kind === 'spotlight' ? undefined : key)
  if (!owner.pc) return { problem: owner.problem }
  const pc = owner.pc, targets = combat?.adversaries.filter((a) => a.id === context.targetId) ?? [], target = targets[0]
  if (!['severe', 'defeat', 'spotlight'].includes(context.kind) || context.confirmed !== true || context.near !== true || !text(context.eventId) || targets.length !== 1 || !text(context.targetId) || seen(pc, key, context.kind, context.eventId)) return { problem: t('Conferma un nuovo evento dell’avversario dello scontro e la portata richiesta.') }
  if (context.kind === 'defeat' && (!target.defeated || !integer(target.template.stress, 1) || target.stressMarked !== target.template.stress)) return { problem: t('Invocare il Tormento richiede l’avversario sconfitto con tutto lo Stress segnato.') }
  if (context.kind === 'spotlight' && (!dreadStateActive(pc, key) || !integer(fearSpent, 1) || target.defeated)) return { problem: t('Avatar premia solo una vera spesa di Paura per rendere protagonista un avversario Prossimo.') }
  if (context.kind === 'severe' && (!integer(pc.stressMarked) || !integer(pc.stressMax, 1) || pc.stressMarked > pc.stressMax || pc.stressMarked < 1)) return { problem: t('Non c’è Stress valido da recuperare.') }
  if (context.kind !== 'severe' && (!integer(pc.hope) || !integer(pc.scars) || pc.scars > 6)) return { problem: t('Speranza o Cicatrici non valide.') }
  const room = receiptRoom(pc, key, context.kind, context.eventId)
  if (room) return { problem: room }
  const next = context.kind === 'severe' ? { ...pc, stressMarked: pc.stressMarked - 1 } : { ...pc, hope: Math.min(Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc), pc.hope + 1) }
  return { pcs: replace(pcs, receipt(next, key, context.kind, context.eventId)), note: t('{name}: {DREAD_STATE_NAMES}, {kind}, senza ripetere conseguenze o Paura.', { name: pc.name, DREAD_STATE_NAMES: DREAD_STATE_NAMES[key], kind: context.kind === 'severe' ? t('recupera 1 Stress per il danno Grave confermato') : t('ottiene 1 Speranza dall’evento confermato') }) }
}

/** Da comporre con applyPcEvent: rimuove gli stati, mai ricaricare le riserve di gettoni. */
export function dreadStateEvent(pc: PC, event: PcEvent): PC {
  if (dreadStateProblem(pc)) return pc
  const resting = event === 'shortRest' || event === 'longRest'
  const clear = (key: DreadStateKey) => event === 'scene' && key === 'dread-liminal-veil' || resting && key === 'dread-dark-army'
  return {
    ...pc,
    effects: (pc.effects ?? []).filter((e) => !(event === 'action' || event === 'scene') || !e.id.startsWith(`${prefix}active:dread-spectral-mist:`)).filter((e) => !DREAD_STATE_KEYS.some((key) => clear(key) && e.id.startsWith(`${prefix}active:${key}:`))),
    resources: (pc.resources ?? []).map((r) => DREAD_STATE_KEYS.some((key) => clear(key) && r.id === tokenId(key)) ? { ...r, current: 0 } : r),
  }
}
