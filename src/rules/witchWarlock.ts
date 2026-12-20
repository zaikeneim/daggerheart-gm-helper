import type { AdversaryInstance, Campaign, Combat, PC, PcEffect, PcResource, Weapon } from '../types.ts'
import { subclassOf, hasClass } from './classAccess.ts'
import { hopeFearStage, patronDieSides, spellcastTraitOf, spellcastValue } from './hopeFear.ts'
import { tierOfLevel } from './constants.ts'
import { pcStats } from './equipment.ts'
import { spendHfCosts, hfUseAvailable, spendHfUse } from './hopeFearCosts.ts'
import { rollDie, rollDuality, type DualityResult, type Rng } from './dice.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { cursedActionProblem } from './pcAction.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { transformationRoll } from './transformationRoll.ts'
import { prepareDreadAction } from './dreadStates.ts'
import { t } from '../i18n/i18n.ts'

const P = 'hf:classes:'
export const HF_CIRCLE = `${P}circle:`
const CIRCLE_OWNER = `${P}circle-owner:`, MOONBEAM = `${P}moonbeam:`, GLAMOUR = `${P}glamour`, FURY = `${P}patron-fury`, REACH = `${P}menacing-reach:`
const enc = encodeURIComponent
const integer = (n: unknown, min = 0): n is number => Number.isSafeInteger(n) && (n as number) >= min
const capable = (p: PC) => !p.dead && !p.unconscious && integer(p.hpMarked) && integer(p.hpMax, 1) && p.hpMarked < p.hpMax && !cursedActionProblem(p)
const witch = (p: PC, subclass: string, stage: 'foundation' | 'specialization' | 'mastery' = 'foundation') => subclassOf(p, 'witch') === subclass && (stage === 'foundation' || stage === 'specialization' && hopeFearStage(p, 'witch') !== 'foundation' || hopeFearStage(p, 'witch') === 'mastery')
const warlock = (p: PC, subclass: string, stage: 'foundation' | 'specialization' | 'mastery' = 'foundation') => subclassOf(p, 'warlock') === subclass && (stage === 'foundation' || stage === 'specialization' && hopeFearStage(p, 'warlock') !== 'foundation' || hopeFearStage(p, 'warlock') === 'mastery')
const active = (pc: PC, id: string) => !!pc.effects?.some((e) => e.id === id)
const fx = (id: string, name: string, expires: PcEffect['expires'] = 'manual', modifiers?: PcEffect['modifiers']): PcEffect => ({ id, name, source: 'Hope & Fear', expires, conditions: [], ...(modifiers ? { modifiers } : {}) })
const addEffect = (p: PC, e: PcEffect): PC => ({ ...p, effects: [...(p.effects ?? []).filter((x) => x.id !== e.id), e] })
const remove = (p: PC, id: string): PC => ({ ...p, effects: p.effects?.filter((e) => e.id !== id) })
const replace = (pcs: PC[], p: PC) => pcs.map((q) => q.id === p.id ? p : q)
const resource = (p: PC, id: string, name: string, current: number, max: number, refresh: PcResource['refresh'] = 'manual'): PC => ({ ...p, resources: [...(p.resources ?? []).filter((r) => r.id !== id), { id, name, source: 'Hope & Fear', current, max, refresh }] })
const circleTokensId = (id: string) => `${P}circle-tokens:${enc(id)}`
const receiptId = (kind: string, eventId: string) => `${P}receipt:${kind}:${enc(eventId)}`
const seen = (p: PC, kind: string, eventId: string) => active(p, receiptId(kind, eventId))
const receipt = (p: PC, kind: string, eventId: string): PC => addEffect({ ...p, effects: p.effects?.filter((e) => !e.id.startsWith(`${P}receipt:${kind}:`)) }, fx(receiptId(kind, eventId), t('{kind} · evento risolto', { kind })))

export const hfSpellcastAuraBonus = (pc: PC): number => pc.effects?.some((e) => e.id.startsWith(MOONBEAM)) ? 1 : 0
export const patronFuryDamage = (pc: PC): string | undefined => capable(pc) && active(pc, FURY) ? `${tierOfLevel(pc.level)}d${patronDieSides(pc)}` : undefined
export const nightGlamourActive = (pc: PC): boolean => active(pc, GLAMOUR)
export const herbalRemedySources = (pcs: PC[]): PC[] => pcs.filter((p) => capable(p) && witch(p, 'Strega Liminale'))
export const herbalRemedyBonus = (pcs: PC[], sourceId: string | undefined, recovered: number): number => recovered > 0 && herbalRemedySources(pcs).some((p) => p.id === sourceId) ? 1 : 0

/** La portata resta sull'effetto, senza riscrivere l'arma importata. */
export function patronWeaponRange(pc: PC, weapon: Weapon): Weapon['range'] {
  const bands: Weapon['range'][] = ['Melee', 'Very Close', 'Close', 'Far', 'Very Far']
  const i = bands.indexOf(weapon.range)
  return i >= 0 && active(pc, `${REACH}${enc(weapon.id)}`) ? bands[Math.min(bands.length - 1, i + 1)] : weapon.range
}
export function finishPatronWeaponHit(pc: PC, weaponId: string | undefined, hit: boolean): PC {
  return hit && weaponId ? remove(pc, `${REACH}${enc(weaponId)}`) : pc
}
export function endWitchCircle(pcs: PC[], ownerId: string): PC[] {
  return pcs.map((p) => ({ ...p, effects: p.effects?.filter((e) => e.id !== `${HF_CIRCLE}${enc(ownerId)}` && e.id !== `${CIRCLE_OWNER}${enc(ownerId)}`), ...(p.id === ownerId ? { resources: p.resources?.map((r) => r.id === circleTokensId(ownerId) ? { ...r, current: 0 } : r) } : {}) }))
}

/** Un gettone per tiro attacco nel cerchio (il Combinato conta un solo tiro); un gettone per ciascun destinatario mancato. */
export function consumeWitchCircle(pcs: PC[], actorIds: string[], eventId: string, kind: 'attack' | 'evade'): PC[] {
  let next = pcs
  for (const owner of pcs.filter((p) => active(p, `${CIRCLE_OWNER}${enc(p.id)}`))) {
    const participants = [...new Set(actorIds)].filter((id) => pcs.some((p) => p.id === id && active(p, `${HF_CIRCLE}${enc(owner.id)}`)))
    if (!participants.length || seen(owner, `circle-${kind}`, eventId)) continue
    const pool = owner.resources?.find((r) => r.id === circleTokensId(owner.id))
    if (!pool || !integer(pool.current, 1) || !integer(pool.max, 1) || pool.current > pool.max) continue
    const current = Math.max(0, pool.current - (kind === 'attack' ? 1 : participants.length))
    next = replace(next, receipt(resource(next.find((p) => p.id === owner.id)!, pool.id, pool.name, current, pool.max), `circle-${kind}`, eventId))
    if (!current) next = endWitchCircle(next, owner.id)
  }
  return next
}

export interface HfDamageTrigger { eventId: string; enemyId?: string; hp: number; damage: number }
const DAMAGE = `${P}incoming:`, GLAMOUR_STOPPED = `${P}glamour-stopped:`
export function hfClassDamageTrigger(pc: PC): HfDamageTrigger | undefined {
  const e = pc.effects?.find((e) => e.id.startsWith(DAMAGE))
  if (!e) return undefined
  const parts = e.id.slice(DAMAGE.length).split(':')
  if (parts.length !== 4) return undefined
  try {
    const [eventId, enemyId] = parts.slice(0, 2).map(decodeURIComponent), hp = Number(parts[2]), damage = Number(parts[3])
    return eventId && integer(hp) && integer(damage) ? { eventId, ...(enemyId ? { enemyId } : {}), hp, damage } : undefined
  } catch { return undefined }
}
/** Cattura il vero danno, compresi immunità e riduzioni, per le risposte successive con ricevuta. */
export function recordHfIncomingDamage(pcs: PC[], pcId: string, eventId: string, enemyId: string | undefined, hp: number, damage: number): PC[] {
  return pcs.map((p) => {
    if (p.id !== pcId || !integer(hp) || !integer(damage) || !eventId) return p
    let next = p
    if (hp > 0 && active(p, GLAMOUR)) next = addEffect(remove(p, GLAMOUR), fx(`${GLAMOUR_STOPPED}${enc(eventId)}`, t('Incanto Notturno · mantieni pagando 1 Stress')))
    else if (hp > 0) next = { ...p, effects: p.effects?.filter((e) => !e.id.startsWith(GLAMOUR_STOPPED)) }
    if (damage > 0 && (hasClass(p, 'warlock') || hp > 0 && witch(p, 'Strega Lunare'))) next = addEffect({ ...next, effects: next.effects?.filter((e) => !e.id.startsWith(DAMAGE)) }, fx(`${DAMAGE}${enc(eventId)}:${enc(enemyId ?? '')}:${hp}:${damage}`, t('Danno ricevuto · risposte Strega/Warlock')))
    return next
  })
}
export function recordHfOutgoingDamage(pcs: PC[], pcId: string, eventId: string, severe: boolean, amount: number): PC[] {
  return pcs.map((p) => {
    if (p.id !== pcId || amount <= 0) return p
    let next = severe ? remove(p, FURY) : p
    if (active(next, GLAMOUR)) next = addEffect(remove(next, GLAMOUR), fx(`${GLAMOUR_STOPPED}${enc(eventId)}`, t('Incanto Notturno · mantieni pagando 1 Stress')))
    return next
  })
}

/** Evento che ha interrotto Incanto Notturno: solo quello si può mantenere pagando 1 Stress. */
export function glamourStoppedEvent(pc: PC): string | undefined {
  const e = pc.effects?.find((x) => x.id.startsWith(GLAMOUR_STOPPED))
  if (!e) return undefined
  try { return decodeURIComponent(e.id.slice(GLAMOUR_STOPPED.length)) || undefined } catch { return undefined }
}

export interface HfClassIrePending { eventId: string; id: string; rolls: number[]; maxTargets: number }
const IRE = `${P}ire:`
export function hfClassIrePending(pc: PC): HfClassIrePending | undefined {
  const marker = pc.effects?.find((e) => e.id.startsWith(`${IRE}${enc(pc.id)}:`))
  if (!marker) return undefined
  const amount = pc.resources?.find((r) => r.id === `${marker.id}:favor`)
  if (!amount || !integer(amount.current, 1) || amount.current > 50 || amount.max !== amount.current) return undefined
  const rolls: number[] = []
  for (let i = 0; i < amount.current; i++) {
    const r = pc.resources?.find((r) => r.id === `${marker.id}:die:${i}`)
    if (!r || ![6, 8].includes(r.max) || !integer(r.current, 1) || r.current > r.max) return undefined
    rolls.push(r.current)
  }
  try { return { id: marker.id, eventId: decodeURIComponent(marker.id.slice(`${IRE}${enc(pc.id)}:`.length)), rolls, maxTargets: Math.max(...rolls) } } catch { return undefined }
}

export type HfClassCommandKind = 'worlds' | 'worlds-answer' | 'circle' | 'circle-end' | 'circle-leave' | 'night-glamour' | 'glamour-maintain' | 'glamour-end' | 'moonbeam' | 'moonbeam-leave' | 'pale-ire' | 'harrowing' | 'draining-bane' | 'patron-fury' | 'patron-fury-end' | 'menacing-reach' | 'menacing-reach-end' | 'deadly-vengeance' | 'ire-begin' | 'ire-resolve'
export const HF_CLASS_COMMAND_NAMES: Record<HfClassCommandKind, string> = {
  worlds: t('Camminare Tra i Mondi'), 'worlds-answer': t('Risposta di uno spirito'), circle: t('Cerchio di Potere'), 'circle-end': t('Lascia il Cerchio · termina'), 'circle-leave': t('Alleato fuori dal Cerchio'), 'night-glamour': t('Incanto Notturno'), 'glamour-maintain': t('Mantieni Incanto · 1 Stress'), 'glamour-end': t('Termina Incanto'), moonbeam: t('Chiaro di Luna'), 'moonbeam-leave': t('Esci dal Chiaro di Luna'), 'pale-ire': t('Ira della Pallida Luce'), harrowing: t('Invocazione Straziante'), 'draining-bane': t('Prosciugare'), 'patron-fury': t('Furia del Patrono'), 'patron-fury-end': t('Conferma danno Grave · termina Furia'), 'menacing-reach': t('Portata Minacciosa'), 'menacing-reach-end': t('Conferma successo con l’arma · termina Portata'), 'deadly-vengeance': t('Vendetta Letale'), 'ire-begin': t('Ira dell’Oltremondo · paga e tira'), 'ire-resolve': t('Ira dell’Oltremondo · scegli bersagli'),
}
export function hfClassCommands(pc: PC): HfClassCommandKind[] {
  const out: HfClassCommandKind[] = []
  if (witch(pc, 'Strega Liminale', 'specialization')) out.push('worlds', 'worlds-answer')
  if (witch(pc, 'Strega Liminale', 'mastery')) out.push('circle', 'circle-end', 'circle-leave')
  if (witch(pc, 'Strega Lunare')) out.push('night-glamour', 'glamour-maintain', 'glamour-end')
  if (witch(pc, 'Strega Lunare', 'specialization')) out.push('moonbeam', 'moonbeam-leave', 'pale-ire')
  if (warlock(pc, "Patto dell'Infinito", 'specialization')) out.push('harrowing')
  if (warlock(pc, "Patto dell'Infinito", 'mastery')) out.push('draining-bane')
  if (warlock(pc, "Patto dell'Ira")) out.push('patron-fury', 'patron-fury-end', 'deadly-vengeance')
  if (warlock(pc, "Patto dell'Ira", 'specialization')) out.push('menacing-reach', 'menacing-reach-end')
  if (warlock(pc, "Patto dell'Ira", 'mastery')) out.push('ire-begin', 'ire-resolve')
  return out
}
export interface HfClassCommandRequest {
  kind: HfClassCommandKind; pcId: string; eventId: string; confirmed: boolean; rangeConfirmed: boolean
  targetIds: string[]; favor?: number; values?: number[]; table?: { hope: number; fear: number; advantageDie?: number }; modifier?: number
}
export interface HfClassCommandResult { pcs?: PC[]; combat?: Combat; fearDelta?: number; roll?: DualityResult; note?: string; problem?: string }

/** Procedure finite delle sottoclassi; nessuna interpretazione di testo libero o doppia applicazione di un evento. */
export function resolveHfClassCommand(pcs: PC[], party: PC[], combat: Combat | null, request: HfClassCommandRequest, rng: Rng = Math.random, campaign?: Campaign, fear = 0): HfClassCommandResult {
  const pc = pcs.find((p) => p.id === request.pcId), kind = request.kind
  if (!pc || !capable(pc) || pcs.filter((p) => p.id === pc.id).length !== 1 || !party.some((p) => p.id === pc.id) || !hfClassCommands(pc).includes(kind) || request.confirmed !== true || request.rangeConfirmed !== true || !request.eventId?.trim() || request.eventId.length > 160) return { problem: t('Conferma personaggio, privilegio acquisito, evento, portata e presupposti.') }
  if (!Array.isArray(request.targetIds) || new Set(request.targetIds).size !== request.targetIds.length) return { problem: t('Scegli destinatari distinti.') }
  if (seen(pc, kind, request.eventId)) return { problem: t('Questo privilegio è già stato risolto per l’evento.') }
  if ((pc.effects?.length ?? 0) >= 95 || (pc.resources?.length ?? 0) >= 90) return { problem: t('Libera spazio per effetti, risorse e ricevute prima di pagare.') }
  const allyIds = [...new Set([pc.id, ...request.targetIds])]
  const enemy = combat?.adversaries.find((a) => a.id === request.targetIds[0])
  if (['circle', 'moonbeam'].includes(kind) && allyIds.some((id) => !party.some((p) => p.id === id && capable(p)))) return { problem: t('Scegli alleati disponibili nell’area confermata.') }
  if (['pale-ire', 'harrowing', 'draining-bane'].includes(kind) && (request.targetIds.length !== 1 || !enemy || enemy.defeated)) return { problem: t('Serve un unico avversario disponibile nello scontro.') }
  const refresh = kind === 'worlds' || kind === 'circle' || kind === 'ire-begin' ? 'rest' : kind === 'moonbeam' ? 'session' : undefined
  const useId = `classes:${kind}`
  if (refresh && !hfUseAvailable(pc, useId)) return { problem: t('Utilizzo esaurito: attendi il riposo o la nuova sessione previsti.') }
  if (kind === 'circle' && active(pc, `${CIRCLE_OWNER}${enc(pc.id)}`) || kind === 'night-glamour' && active(pc, GLAMOUR) || kind === 'patron-fury' && active(pc, FURY)) return { problem: t('Il privilegio è già attivo.') }
  if (['worlds', 'circle'].includes(kind) && (!integer(spellcastValue(pc), 1) || spellcastValue(pc) > 20)) return { problem: t('Serve un Tratto da Incantatore effettivo positivo.') }
  if (kind === 'menacing-reach' && (!pc.primaryWeapon || patronWeaponRange(pc, pc.primaryWeapon) !== pc.primaryWeapon.range)) return { problem: t('Serve un’arma primaria senza Portata Minacciosa già attiva.') }
  const trigger = hfClassDamageTrigger(pc)
  if (['deadly-vengeance', 'ire-begin'].includes(kind) && (!trigger || trigger.eventId !== request.eventId || trigger.damage <= 0 || kind === 'deadly-vengeance' && (trigger.hp <= 0 || !trigger.enemyId || !combat?.adversaries.some((a) => a.id === trigger.enemyId && !a.defeated)))) return { problem: t('Serve il danno originario ancora disponibile; Vendetta richiede PF da un attacco con aggressore noto.') }
  const favor = kind === 'ire-begin' || kind === 'deadly-vengeance' ? request.favor ?? 1 : ['harrowing', 'draining-bane', 'patron-fury', 'menacing-reach'].includes(kind) ? 1 : 0
  if (!integer(favor) || favor > 50) return { problem: t('Quantità di Favori non valida (massimo tecnico 50 dadi).') }
  const count = kind === 'ire-begin' || kind === 'deadly-vengeance' ? favor : 0, sides = patronDieSides(pc)
  if (request.values && (request.values.length !== count || request.values.some((n) => !integer(n, 1) || n > sides))) return { problem: t('Inserisci {count} Dadi del Patrono d{sides} validi prima del pagamento.', { count, sides }) }
  if ((kind === 'ire-begin' || kind === 'deadly-vengeance') && favor < 1) return { problem: t('Scegli almeno un Favore.') }
  if (kind === 'ire-begin' && hfClassIrePending(pc)) return { problem: t('Risolvi prima l’Ira già tirata.') }
  const stopped = pc.effects?.find((e) => e.id.startsWith(GLAMOUR_STOPPED))
  if (kind === 'glamour-maintain' && (!stopped || stopped.id !== `${GLAMOUR_STOPPED}${enc(request.eventId)}`)) return { problem: t('Nessun innesco corrente di Incanto da mantenere.') }
  if (kind === 'pale-ire' && !enemy!.marks?.some((m) => m.kind === 'hexed' && m.pcId === pc.id)) return { problem: t('Ira della Pallida Luce richiede una creatura Maledetta dalla Strega e il suo attacco fallito confermato.') }
  let nextPcs = pcs, owner = pc, nextCombat = combat, roll: DualityResult | undefined, fearDelta = 0
  const notes: string[] = []
  if (kind === 'worlds' || kind === 'night-glamour') {
    const trait = spellcastTraitOf(pc), transformation = transformationRoll(pc, 'action')
    if (!trait || !Number.isSafeInteger(request.modifier ?? 0) || Math.abs(request.modifier ?? 0) > 100 || request.table && (!integer(request.table.hope, 1) || request.table.hope > 12 || !integer(request.table.fear, 1) || request.table.fear > 12 || transformation.disadvantage > 0 && (!integer(request.table.advantageDie, 1) || request.table.advantageDie! > 6))) return { problem: t('Completa il Tiro Incantesimo 13 e l’eventuale svantaggio della trasformazione.') }
    const dread = prepareDreadAction(pcs, party, pc.id, request.eventId, fear, false, campaign)
    if (!dread.pcs) return { problem: dread.problem }
    nextPcs = dread.pcs; owner = nextPcs.find((p) => p.id === pc.id)!
    roll = rollDuality({ modifier: pcStats(owner).traits[trait] + pcStats(owner).spellcastBonus + hfSpellcastAuraBonus(owner) + transformation.modifier + (request.modifier ?? 0), advantage: 0, disadvantage: transformation.disadvantage, difficulty: 13, table: request.table }, rng)
    if (dread.note) notes.push(dread.note)
    if (kind === 'worlds' && roll.success) {
      const paid = spendHfCosts(owner, { stress: 1 }, pcStats(owner).armorScore)
      if (!paid.pc) return { problem: paid.problem }
      owner = paid.pc
    }
    const settled = settleActionOutcome(replace(nextPcs, owner), [pc.id], [], roll, rng, campaign)
    if (!settled.pcs) return { problem: settled.problem }
    nextPcs = settled.pcs; owner = nextPcs.find((p) => p.id === pc.id)!; fearDelta = settled.fear ?? 0
    if (settled.notes?.length) notes.push(...settled.notes)
    if (!roll.success) return { pcs: replace(nextPcs, receipt(owner, kind, request.eventId)), ...(nextCombat ? { combat: nextCombat } : {}), roll, fearDelta, note: t('{name}: {HF_CLASS_COMMAND_NAMES}, Tiro Incantesimo {total} contro 13 fallito; nessun effetto attivato e nessun uso per riposo consumato. {v}', { name: pc.name, HF_CLASS_COMMAND_NAMES: HF_CLASS_COMMAND_NAMES[kind], total: roll.total, v: notes.join(' ') }) }
  }
  const payment = spendHfCosts(owner, { favor, ...(kind === 'glamour-maintain' ? { stress: 1 } : {}) }, pcStats(owner).armorScore)
  if (!payment.pc) return { problem: payment.problem }
  owner = payment.pc
  if (refresh) owner = spendHfUse(owner, useId, HF_CLASS_COMMAND_NAMES[kind], refresh)
  if (kind === 'worlds') {
    owner = resource(addEffect(owner, fx(`${P}worlds`, t('Camminare Tra i Mondi · nel Regno degli Spiriti'), 'scene')), `${P}worlds-tokens`, t('Risposte degli spiriti'), spellcastValue(pc), spellcastValue(pc))
    notes.push(t('{spellcastValue} risposte disponibili; ritorno al punto di partenza all’ultima risposta o a fine scena', { spellcastValue: spellcastValue(pc) }))
  }
  if (kind === 'worlds-answer') {
    const pool = owner.resources?.find((r) => r.id === `${P}worlds-tokens`)
    if (!active(owner, `${P}worlds`) || !pool || !integer(pool.current, 1)) return { problem: t('Nessuna risposta di spirito disponibile.') }
    owner = resource(owner, pool.id, pool.name, pool.current - 1, pool.max)
    if (pool.current === 1) owner = remove(owner, `${P}worlds`)
  }
  if (kind === 'circle') {
    owner = resource(addEffect(owner, fx(`${CIRCLE_OWNER}${enc(pc.id)}`, t('Cerchio di Potere · fonte'))), circleTokensId(pc.id), t('Cerchio di Potere · gettoni'), spellcastValue(pc), spellcastValue(pc))
    nextPcs = replace(nextPcs, owner).map((p) => allyIds.includes(p.id) ? addEffect(p, fx(`${HF_CIRCLE}${enc(pc.id)}`, t('Cerchio di Potere · {name}', { name: pc.name }), 'manual', { major: 2, severe: 2, evasion: 2, attack: 2 })) : p)
    owner = nextPcs.find((p) => p.id === pc.id)!
  }
  if (kind === 'circle-end') { nextPcs = endWitchCircle(replace(nextPcs, owner), pc.id); owner = nextPcs.find((p) => p.id === pc.id)! }
  if (kind === 'circle-leave' || kind === 'moonbeam-leave') {
    if (request.targetIds.length !== 1 || !party.some((p) => p.id === request.targetIds[0])) return { problem: t('Scegli un unico destinatario che esce dall’area.') }
    nextPcs = nextPcs.map((p) => p.id === request.targetIds[0] ? remove(p, `${kind === 'circle-leave' ? HF_CIRCLE : MOONBEAM}${enc(pc.id)}`) : p)
    owner = nextPcs.find((p) => p.id === pc.id)!
    if (kind === 'circle-leave' && request.targetIds[0] === pc.id) { nextPcs = endWitchCircle(nextPcs, pc.id); owner = nextPcs.find((p) => p.id === pc.id)! }
  }
  if (kind === 'night-glamour' || kind === 'glamour-maintain') { owner = addEffect({ ...owner, effects: owner.effects?.filter((e) => !e.id.startsWith(GLAMOUR_STOPPED)) }, fx(GLAMOUR, t('Incanto Notturno · aspetto illusorio'))); notes.push(t('Vantaggio soltanto ai tiri che sfruttano l’aspetto illusorio; avversari Ravvicinati: 1 Stress per attaccarti')) }
  if (kind === 'glamour-end') owner = remove(owner, GLAMOUR)
  if (kind === 'moonbeam') {
    nextPcs = replace(nextPcs, owner).map((p) => allyIds.includes(p.id) ? addEffect(p, fx(`${MOONBEAM}${enc(pc.id)}`, t('Chiaro di Luna · {name}', { name: pc.name }), 'scene')) : p)
    owner = nextPcs.find((p) => p.id === pc.id)!
    notes.push(t('+1 ai Tiri Incantesimo dei destinatari nella luce e vista attraverso Illusioni, fino a fine scena'))
  }
  if (kind === 'pale-ire') nextCombat = { ...nextCombat!, adversaries: nextCombat!.adversaries.map((a) => a.id === enemy!.id ? markAdversaryStress(a, 1) : a) }
  if (kind === 'harrowing') nextCombat = { ...nextCombat!, adversaries: nextCombat!.adversaries.map((a) => a.id === enemy!.id ? withAdversaryEffect(a, { id: `${P}harrowing:${enc(pc.id)}`, name: t('Invocazione Straziante · prossimo attacco dichiarato con svantaggio'), source: pc.name, conditions: [] }) : a) }
  if (kind === 'draining-bane') {
    owner = { ...owner, stressMarked: Math.max(0, owner.stressMarked - 1) }
    nextCombat = { ...nextCombat!, adversaries: nextCombat!.adversaries.map((a) => a.id === enemy!.id ? { ...markAdversaryStress(a, 1), marks: [...(a.marks ?? []).filter((m) => m.kind !== 'drained'), { kind: 'drained', pcId: pc.id }] } : a) }
  }
  if (kind === 'patron-fury') owner = addEffect(owner, fx(FURY, t('Furia del Patrono'), 'scene'))
  if (kind === 'patron-fury-end') owner = remove(owner, FURY)
  if (kind === 'menacing-reach') owner = addEffect(owner, fx(`${REACH}${enc(pc.primaryWeapon!.id)}`, t('Portata Minacciosa · {name}', { name: pc.primaryWeapon!.name })))
  if (kind === 'menacing-reach-end') owner = { ...owner, effects: owner.effects?.filter((e) => !e.id.startsWith(REACH)) }
  if (kind === 'deadly-vengeance') {
    const rolled = request.values ?? Array.from({ length: favor }, () => rollDie(sides, rng)), hp = rolled.filter((n) => n >= 4).length
    nextCombat = { ...nextCombat!, adversaries: nextCombat!.adversaries.map((a) => a.id === trigger!.enemyId ? { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + hp), defeated: a.hpMarked + hp >= a.template.hp } : a) }
    notes.push(t('Dado del Patrono [{v}], aggressore segna {hp} PF; non è un nuovo danno soggetto ad Armatura', { v: rolled.join(', '), hp }))
  }
  if (kind === 'ire-begin') {
    const rolled = request.values ?? Array.from({ length: favor }, () => rollDie(sides, rng)), id = `${IRE}${enc(pc.id)}:${enc(request.eventId)}`
    owner = resource(addEffect(owner, fx(id, t('Ira dell’Oltremondo · risultati conservati'))), `${id}:favor`, t('Ira · Favori spesi'), favor, favor)
    for (const [i, value] of rolled.entries()) owner = resource(owner, `${id}:die:${i}`, t('Ira · Dado del Patrono {i}', { i: i + 1 }), value, sides)
    notes.push(t('risultati [{v}] conservati; scegli fino a {max} creature Ravvicinate senza nuovi costi o dadi', { v: rolled.join(', '), max: Math.max(...rolled) }))
  }
  if (kind === 'ire-resolve') {
    const pending = hfClassIrePending(owner)
    if (!pending || pending.eventId !== request.eventId || !request.targetIds.length || request.targetIds.length > pending.maxTargets || request.targetIds.some((id) => !party.some((p) => p.id === id && p.hpMarked < p.hpMax) && !combat?.adversaries.some((a) => a.id === id && !a.defeated))) return { problem: t('Scegli creature Ravvicinate disponibili entro il massimo conservato dall’Ira.') }
    nextPcs = replace(nextPcs, owner).map((p) => request.targetIds.includes(p.id) ? { ...p, hpMarked: Math.min(p.hpMax, p.hpMarked + 1) } : p)
    if (nextCombat) nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((a) => request.targetIds.includes(a.id) ? { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + 1), defeated: a.hpMarked + 1 >= a.template.hp } : a) }
    owner = nextPcs.find((p) => p.id === pc.id)!
    owner = { ...remove(owner, pending.id), resources: owner.resources?.filter((r) => !r.id.startsWith(`${pending.id}:`)) }
    notes.push(t('1 PF a ogni creatura scelta; nessun secondo costo di Favore, tiro danni o uso per riposo'))
  }
  owner = receipt(owner, kind, request.eventId)
  return { pcs: replace(nextPcs, owner), ...(nextCombat ? { combat: nextCombat } : {}), ...(roll ? { roll, fearDelta } : {}), note: `${pc.name}: ${HF_CLASS_COMMAND_NAMES[kind]}${favor ? t(', {favor} Favore', { favor }) : ''}. ${notes.join('; ')}` }
}

/** Raccordo dell'attacco nativo: svantaggio per Invocazione, Stress soltanto se quel tiro fallisce. */
export function hfEnemyAttackDisadvantage(enemy: AdversaryInstance): number { return enemy.effects?.some((e) => e.id.startsWith(`${P}harrowing:`)) ? 1 : 0 }
export function settleHfEnemyAttack(combat: Combat, enemyId: string, success: boolean): Combat {
  return { ...combat, adversaries: combat.adversaries.map((a) => {
    if (a.id !== enemyId || !hfEnemyAttackDisadvantage(a)) return a
    const next = { ...a, effects: a.effects?.filter((e) => !e.id.startsWith(`${P}harrowing:`)) }
    return success ? next : markAdversaryStress(next, 1)
  }) }
}
