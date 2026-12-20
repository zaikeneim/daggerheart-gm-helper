import type { AdversaryInstance, Condition } from '../types.ts'
import { markStress } from './damage.ts'

export function adversaryConditionSources(a: AdversaryInstance): { condition: Condition; source: string }[] {
  return [...a.conditions.map((condition) => ({ condition, source: 'Annotazione manuale' })),
    ...(a.template.stress > 0 && a.stressMarked >= a.template.stress ? [{ condition: 'vulnerable' as const, source: 'Stress pieno' }] : []),
    ...(a.effects ?? []).flatMap((e) => e.conditions.map((condition) => ({ condition, source: `${e.name} · ${e.source}` }))),
  ]
}
export const adversaryConditions = (a: AdversaryInstance): Condition[] => [...new Set(adversaryConditionSources(a).map((s) => s.condition))]
export function withAdversaryEffect(a: AdversaryInstance, effect: NonNullable<AdversaryInstance['effects']>[number]): AdversaryInstance {
  return { ...a, effects: [...(a.effects ?? []).filter((e) => e.id !== effect.id), effect] }
}
/** Conseguenza, non costo volontario: Stress non marcabile diventa un PF, come per i PG. */
export function markAdversaryStress(a: AdversaryInstance, amount: number): AdversaryInstance {
  if (!Number.isSafeInteger(amount) || amount <= 0 || a.defeated) return a
  const r = markStress({ marked: a.stressMarked, max: a.template.stress }, amount)
  const hpMarked = Math.min(a.template.hp, a.hpMarked + r.hpOverflow)
  return { ...a, stressMarked: r.stressMarked, hpMarked, defeated: hpMarked >= a.template.hp }
}
