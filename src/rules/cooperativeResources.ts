import type { PC } from '../types.ts'
import type { CooperationMode } from './cooperation.ts'
import { classAction } from './classActions.ts'
import { afterClassRoll, type RollBenefit } from './classBenefits.ts'
import { outcomeOf, type DualityResult } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export interface CooperativePrayer { ownerId: string; targetId: string; dieIds: string[]; confirmed: boolean }
export interface CooperativeRollBenefit { ownerId: string; kind: RollBenefit; confirmed: boolean; value?: number }
export interface CooperativeAdjustments { prayers?: CooperativePrayer[]; rollBenefits?: CooperativeRollBenefit[] }
const add = (roll: DualityResult, bonus: number): DualityResult => {
  const total = roll.total + bonus, success = roll.difficulty === undefined ? undefined : roll.crit || total >= roll.difficulty
  return { ...roll, total, extra: roll.extra + bonus, success, outcome: success === undefined ? undefined : outcomeOf(success, roll.withHope, roll.crit) }
}

/** Correzioni dopo il tiro, prima di conseguenze e premi: costo e risultato restano atomici. */
export function adjustCooperativeRolls(pcs: PC[], actors: { id: string; spell?: boolean }[], mode: CooperationMode, rolls: DualityResult[], options: CooperativeAdjustments, eligibleIds: string[] = pcs.map((p) => p.id)): { pcs?: PC[]; rolls?: DualityResult[]; notes?: string[]; problem?: string } {
  const prayers = options.prayers ?? [], benefits = options.rollBenefits ?? []
  if (!Array.isArray(prayers) || !Array.isArray(benefits) || prayers.length > 100 || benefits.length > actors.length * 2) return { problem: t('Selezione delle correzioni cooperative non valida.') }
  let next = pcs
  const result = [...rolls], notes: string[] = []
  const indexFor = (id: string) => mode === 'help' ? id === actors[0].id ? 0 : -1 : actors.findIndex((a) => a.id === id)
  for (const prayer of prayers) {
    const owner = next.find((p) => p.id === prayer?.ownerId), index = indexFor(prayer?.targetId)
    if (!prayer || !owner || owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax || !eligibleIds.includes(owner.id) || index < 0 || !result[index] || prayer.confirmed !== true || !Array.isArray(prayer.dieIds)) return { problem: t('Preghiera richiede proprietario disponibile, tiro del destinatario e conferma della portata Lontana.') }
    const spent = classAction(next, owner.id, { kind: 'prayerSpend', dieIds: prayer.dieIds, targetId: prayer.targetId, purpose: 'roll' }, () => 'unused')
    if (!spent.pcs) return { problem: spent.problem }
    next = spent.pcs; result[index] = add(result[index], spent.value ?? 0)
    if (spent.note) notes.push(spent.note)
  }
  const seen = new Set<string>()
  for (const benefit of benefits) {
    const owner = next.find((p) => p.id === benefit?.ownerId), index = indexFor(benefit?.ownerId), key = `${benefit?.ownerId}:${benefit?.kind}`
    if (!benefit || !owner || index < 0 || !result[index] || seen.has(key) || !['poet', 'primal-result', 'primal-range'].includes(benefit.kind) || benefit.kind === 'poet' && benefit.value === undefined) return { problem: t('Rettifica del tiro non valida o duplicata: per il Poeta scegli prima il d4.') }
    seen.add(key)
    const changed = afterClassRoll(owner, result[index], benefit.kind, benefit.confirmed, actors[index]?.spell === true, benefit.value)
    if (!changed.pc || !changed.roll) return { problem: changed.problem }
    next = next.map((p) => p.id === owner.id ? changed.pc! : p); result[index] = changed.roll
    notes.push(`${owner.name}: ${benefit.kind === 'poet' ? t('Poeta, +{bonus}', { bonus: changed.bonus }) : benefit.kind === 'primal-result' ? t('Manipolare la Magia, +2 al tiro') : t('Manipolare la Magia, portata aumentata confermata')}`)
  }
  if (mode === 'group') {
    const delta = result.slice(1).reduce((sum, roll, i) => sum + (roll.success ? 1 : -1) - (rolls[i + 1].success ? 1 : -1), 0)
    result[0] = add(result[0], delta)
  }
  return { pcs: next, rolls: result, notes }
}
