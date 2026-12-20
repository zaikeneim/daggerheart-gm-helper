import type { Combat, PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { effectiveDifficulty, effectiveThresholds, brawlerStrike } from './hopeFear.ts'
import { resolveDamage, type Resistance } from './damage.ts'
import type { DualityResult } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export interface SurroundedSelection { enabled: boolean; primaryId: string; targets: string[]; melee: boolean }
export const NO_SURROUNDED: SurroundedSelection = { enabled: false, primaryId: '', targets: [], melee: false }
export interface SurroundedPlan {
  ownerId: string; combatId: string; primaryId: string; primaryDifficulty: number
  targets: { id: string; label: string; difficulty: number }[]
}
export const hasSurrounded = (pc: PC) => subclassOf(pc, 'brawler') === 'Juggernaut' && classStage(pc, 'brawler') !== 'foundation'
export function surroundedWeapon(pc: PC, slot: string): boolean {
  return slot === 'brawler' ? !!brawlerStrike(pc) : (slot === 'primary' ? pc.primaryWeapon : slot === 'secondary' ? pc.secondaryWeapon : null)?.range === 'Melee'
}
const validHp = (max: number, marked: number) => Number.isSafeInteger(max) && max > 0 && Number.isSafeInteger(marked) && marked >= 0 && marked < max
const validMarks = (marks: unknown) => marks === undefined || (Array.isArray(marks) && marks.every((mark) => !!mark && typeof mark === 'object' && !Array.isArray(mark)))
/** HF IT p.11: scelta e costo precedono il tiro, anche se tutti i bersagli saranno mancati. */
export function prepareSurrounded(pc: PC, combat: Combat | null, slot: string, selection: SurroundedSelection, applied: boolean, otherHope: number): { plan?: SurroundedPlan; problem?: string } {
  if (!selection.enabled) return {}
  if (!hasSurrounded(pc) || pc.dead || pc.unconscious || !validHp(pc.hpMax, pc.hpMarked) || !surroundedWeapon(pc, slot)) return { problem: t('Circondato richiede la Specializzazione Juggernaut e un attacco con arma da Mischia.') }
  if (!applied) return { problem: t('Attiva Applica Speranza/Paura per pagare Circondato prima del tiro.') }
  if (!combat || !selection.primaryId || !Array.isArray(selection.targets) || !selection.targets.length || new Set([selection.primaryId, ...selection.targets]).size !== selection.targets.length + 1) return { problem: t('Scegli un bersaglio originario e almeno un avversario aggiuntivo distinto.') }
  if (selection.melee !== true) return { problem: t('Conferma tutti i bersagli entro distanza di Mischia.') }
  const targets = [selection.primaryId, ...selection.targets].map((id) => combat.adversaries.filter((a) => a.id === id))
  if (targets.some((matches) => matches.length !== 1 || matches[0].defeated || !validMarks(matches[0].marks) || !validHp(matches[0].template.hp, matches[0].hpMarked) || !Number.isSafeInteger(effectiveDifficulty(matches[0])) || effectiveDifficulty(matches[0]) < 1)) return { problem: t('I bersagli di Circondato devono essere presenti, non sconfitti e avere annotazioni e Difficoltà valide.') }
  if (!Number.isSafeInteger(otherHope) || otherHope < 0 || !Number.isSafeInteger(pc.hope) || pc.hope < selection.targets.length + otherHope) return { problem: t('Speranza insufficiente per Circondato e gli altri costi del tiro.') }
  return { plan: { ownerId: pc.id, combatId: combat.id, primaryId: selection.primaryId, primaryDifficulty: effectiveDifficulty(targets[0][0]), targets: targets.slice(1).map(([a]) => ({ id: a.id, label: a.label, difficulty: effectiveDifficulty(a) })) } }
}
export const surroundedReceipt = (id: string) => `hf:surrounded:${encodeURIComponent(id)}`
export const surroundedHits = (plan: SurroundedPlan, roll: Pick<DualityResult, 'total' | 'crit'>) => plan.targets.filter((a) => roll.crit || roll.total >= a.difficulty)

/** Un solo danno condiviso, solo sui bersagli aggiuntivi dichiarati prima del tiro. Nessun RNG o nuovo premio. */
export function resolveSurroundedDamage(combat: Combat | null, plan: SurroundedPlan, id: string, roll: Pick<DualityResult, 'total' | 'crit'>, amount: number, resistances: Record<string, Resistance>, confirmed: boolean, massiveRule = false): { combat?: Combat; note?: string; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (!combat || combat.id !== plan.combatId || !id || !plan.ownerId || !plan.primaryId || !plan.targets.length || new Set([plan.primaryId, ...plan.targets.map((a) => a.id)]).size !== plan.targets.length + 1 || plan.targets.some((a) => !Number.isSafeInteger(a.difficulty) || a.difficulty < 1)) return fail(t('Il contesto di Circondato non è più valido.'))
  if (!confirmed || !Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(roll.total) || typeof roll.crit !== 'boolean') return fail(t('Conferma il danno condiviso e le resistenze di Circondato.'))
  if (combat.resolvedEventIds !== undefined && (!Array.isArray(combat.resolvedEventIds) || combat.resolvedEventIds.some((value) => typeof value !== 'string'))) return fail(t('Ricevute dello scontro non valide.'))
  const receipt = surroundedReceipt(id)
  if (combat.resolvedEventIds?.includes(receipt)) return fail(t('Circondato è già stato risolto per questo attacco.'))
  if (Object.entries(resistances).some(([targetId, value]) => !plan.targets.some((a) => a.id === targetId) || !['none', 'resistant', 'immune'].includes(value))) return fail(t('Resistenza di Circondato non valida.'))
  if (plan.targets.some((a) => {
    const matches = combat.adversaries.filter((enemy) => enemy.id === a.id), enemy = matches[0]
    return matches.length !== 1 || enemy.defeated || !validMarks(enemy.marks) || !validHp(enemy.template.hp, enemy.hpMarked)
  })) return fail(t('Un bersaglio aggiuntivo non è più disponibile: verifica il danno al tavolo.'))
  const notes: string[] = [], hits = surroundedHits(plan, roll)
  const adversaries = combat.adversaries.map((a) => {
    if (!plan.targets.some((target) => target.id === a.id)) return a
    if (!hits.some((target) => target.id === a.id)) { notes.push(t('{label}: mancato', { label: a.label })); return a }
    const damage = resolveDamage({ amount, ...effectiveThresholds(a), resistance: resistances[a.id] ?? 'none', massiveRule })
    notes.push(t('{label}: {effectiveDamage} danni, {hp} PF', { label: a.label, effectiveDamage: damage.effectiveDamage, hp: damage.hp }))
    return { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + damage.hp), defeated: a.hpMarked + damage.hp >= a.template.hp }
  })
  return { combat: { ...combat, adversaries, resolvedEventIds: [...(combat.resolvedEventIds ?? []), receipt].slice(-200) }, note: t('Circondato: {v}. Bersaglio originario risolto separatamente; nessun altro costo o premio.', { v: notes.join('; ') }) }
}
