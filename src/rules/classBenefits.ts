import type { Combat, PC, PcEffect } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { addGold, pcStats } from './equipment.ts'
import { spendPcCosts, withEffects } from './effects.ts'
import { outcomeOf, parseDice, rollDie, type DualityResult } from './dice.ts'
import { cursedActionProblem } from './pcAction.ts'
import { goldStorageNeedsDeposit, goldStorageProblem } from './goldStorage.ts'
import { t } from '../i18n/i18n.ts'

export type ClassBenefit = 'eloquent-item' | 'contact-item' | 'contact-gold' | 'contact-hope' | 'contact-fear' | 'contact-damage' | 'contact-ward' | 'contact-conversation' | 'reprisal' | 'nemesis'
export const BENEFIT_NAMES: Record<ClassBenefit, string> = { 'eloquent-item': t('Eloquente · oggetto comune'), 'contact-item': t('Amici Ovunque · oggetto comune'), 'contact-gold': t('Amici Ovunque · manciata d’oro'), 'contact-hope': t('Amici Ovunque · prossimo Dado Speranza +3'), 'contact-fear': t('Amici Ovunque · prossimo Dado Paura +3'), 'contact-damage': t('Amici Ovunque · prossimo danno +2d8'), 'contact-ward': t('Contatti Affidabili · prossimo danno −1 PF'), 'contact-conversation': t('Contatti Affidabili · Dado Speranza d20 nella conversazione'), reprisal: t('Rappresaglia · prossimo attacco riuscito'), nemesis: t('Nemesi · bersaglio fino al riposo') }
export function availableClassBenefits(pc: PC): ClassBenefit[] {
  const list: ClassBenefit[] = []
  if (subclassOf(pc, 'bard') === 'Oratore' && classStage(pc, 'bard') !== 'foundation') list.push('eloquent-item')
  if (subclassOf(pc, 'rogue') === 'Ladro' && classStage(pc, 'rogue') !== 'foundation') {
    list.push('contact-item', 'contact-gold', 'contact-hope', 'contact-fear', 'contact-damage')
    if (classStage(pc, 'rogue') === 'mastery') list.push('contact-ward', 'contact-conversation')
  }
  if (subclassOf(pc, 'guardian') === 'Vendicatore' && classStage(pc, 'guardian') !== 'foundation') { list.push('reprisal'); if (classStage(pc, 'guardian') === 'mastery') list.push('nemesis') }
  return list
}
export function prepareClassBenefit(pc: PC, kind: ClassBenefit, confirmed: boolean, itemName: string, enemyId: string, combat: Combat | null, id: string): { pc?: PC; note?: string; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (kind === 'contact-gold' && goldStorageNeedsDeposit(pc)) return { problem: goldStorageProblem(pc) ?? t('Custodisci parte dell’oro trasportato prima di riceverne altro.') }
  if (!confirmed || !availableClassBenefits(pc).includes(kind) || pc.dead || pc.unconscious) return { problem: t('Capacità non disponibile o presupposti non confermati.') }
  if ((kind.endsWith('-item') && !itemName.trim()) || !id) return { problem: t('Inserisci il nome di un oggetto comune concordato con il GM.') }
  if ((kind === 'reprisal' || kind === 'nemesis') && !combat?.adversaries.some((a) => a.id === enemyId && !a.defeated)) return { problem: t('Scegli un avversario presente nello scontro.') }
  const contact = kind.startsWith('contact-'), max = contact && classStage(pc, 'rogue') === 'mastery' ? 3 : 1
  const counter = kind === 'eloquent-item' ? 'core:eloquent' : 'core:contacts'
  let next = pc
  if (contact || kind === 'eloquent-item') {
    const old = pc.resources?.find((r) => r.id === counter), current = Math.max(0, max - (old ? old.max - old.current : 0))
    if (!current) return { problem: t('Utilizzi condivisi della sessione esauriti.') }
    next = { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== counter), { id: counter, name: contact ? t('Amici Ovunque / Contatti Affidabili') : t('Eloquente'), source: 'Privilegio core', max, current: current - 1, refresh: 'session' }] }
  }
  const pending = kind === 'contact-hope' || kind === 'contact-fear' ? 'contact-roll' : kind
  if ((pc.effects ?? []).some((e) => e.id.startsWith(`core:benefit:${pending}:`))) return { problem: t('Hai già questo beneficio in attesa: risolvilo o terminalo prima di prepararlo di nuovo.') }
  if (kind === 'nemesis') {
    const paid = spendPcCosts(next, { hope: 2 }, pcStats(next).armorScore)
    if (!paid.pc) return { problem: paid.problem }; next = paid.pc
    next = { ...next, effects: next.effects?.filter((e) => !e.id.startsWith('core:benefit:nemesis:')) }
  }
  if (kind.endsWith('-item')) next = { ...next, items: [...next.items, { id, name: itemName.trim().slice(0, 120), kind: 'item', text: '', quantity: 1 }] }
  else if (kind === 'contact-gold') next = { ...next, gold: addGold(next.gold, 1) }
  else {
    const suffix = kind === 'reprisal' || kind === 'nemesis' ? enemyId : kind === 'contact-hope' ? 'hope' : kind === 'contact-fear' ? 'fear' : id
    const effect: PcEffect = { id: `core:benefit:${pending}:${suffix}`, name: BENEFIT_NAMES[kind], source: pc.name, expires: kind === 'nemesis' ? 'shortRest' : 'manual', conditions: [] }
    next = withEffects(next, [effect])
  }
  return { pc: next, note: t('{name}: {BENEFIT_NAMES}{part}; costo e presupposti confermati', { name: pc.name, BENEFIT_NAMES: BENEFIT_NAMES[kind], part: itemName.trim() ? ` · ${itemName.trim()}` : '' }) }
}
const remove = (pc: PC, ids: string[]) => ({ ...pc, effects: pc.effects?.filter((e) => !ids.includes(e.id)) })
export function queuedClassRoll(pc: PC, input: DualityResult, attack: boolean, targetId: string, swap: boolean, reaction: boolean) {
  if (reaction) return { pc, roll: input }
  const pending = pc.effects?.find((e) => e.id.startsWith('core:benefit:contact-roll:'))
  const nemesis = attack && !!targetId && pc.effects?.some((e) => e.id === `core:benefit:nemesis:${targetId}`)
  let hope = input.hope, fear = input.fear
  if (pending?.id.endsWith(':hope')) hope += 3
  if (pending?.id.endsWith(':fear')) fear += 3
  if (swap && nemesis) [hope, fear] = [fear, hope]
  // La scelta esplicita del GM applica il +3 al risultato del dado, prima dell'esito.
  const crit = hope === fear, withHope = crit || hope > fear, total = hope + fear + input.modifier + input.advantageApplied + input.extra
  const success = input.difficulty === undefined ? undefined : crit || total >= input.difficulty
  return { pc: pending ? remove(pc, [pending.id]) : pc, roll: { ...input, hope, fear, crit, withHope, total, success, outcome: success === undefined ? undefined : outcomeOf(success, withHope, crit) } }
}
export function queuedClassDamage(pc: PC, expr: string, targetId: string): { pc: PC; expr: string; extraWeaponDice: number } {
  const ids: string[] = [], pending = pc.effects?.find((e) => e.id.startsWith('core:benefit:contact-damage:'))
  if (pending) { ids.push(pending.id); expr += '+2d8' }
  const reprisal = targetId && pc.effects?.find((e) => e.id === `core:benefit:reprisal:${targetId}`)
  const die = parseDice(expr)?.dice[0]
  if (reprisal && die && die.count > 0) { ids.push(reprisal.id); expr = expr.replace(/^(\d*)d/, (_, n: string) => `${Number(n || 1) + 1}d`) }
  return { pc: ids.length ? remove(pc, ids) : pc, expr, extraWeaponDice: reprisal && die ? 1 : 0 }
}
export function classFlight(pc: PC): boolean { return !!pc.classState?.flying || (subclassOf(pc, 'druid') === 'Custode degli Elementi' && classStage(pc, 'druid') === 'mastery' && pc.classState?.channel?.element === 'air') }
export type RollBenefit = 'poet' | 'primal-result' | 'primal-range'
export function afterClassRoll(pc: PC, roll: DualityResult, kind: RollBenefit, confirmed: boolean, magic: boolean, value?: number, rng: () => number = Math.random) {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!confirmed || pc.dead || pc.unconscious || (kind === 'poet' ? subclassOf(pc, 'bard') !== 'Oratore' : subclassOf(pc, 'sorcerer') !== 'Potere Primordiale' || !magic)) return { problem: t('Conferma azione e presupposti della capacità.') }
  if (kind === 'poet' && value !== undefined && (!Number.isInteger(value) || value < 1 || value > 4)) return { problem: t('Inserisci un d4 valido.') }
  const paid = spendPcCosts(pc, kind === 'poet' ? { hope: 1 } : { stress: 1 }, pcStats(pc).armorScore)
  if (!paid.pc) return { problem: paid.problem }
  const bonus = kind === 'poet' ? value ?? rollDie(4, rng) : kind === 'primal-result' ? 2 : 0
  const total = roll.total + bonus, success = roll.difficulty === undefined ? undefined : roll.crit || total >= roll.difficulty
  return { pc: paid.pc, bonus, roll: { ...roll, total, extra: roll.extra + bonus, success, outcome: success === undefined ? undefined : outcomeOf(success, roll.withHope, roll.crit) } }
}
