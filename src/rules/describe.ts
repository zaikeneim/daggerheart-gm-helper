import { HIT_DESCRIPTIONS, type HitKind } from '../data/theater.ts'
import { pick } from '../utils.ts'

/** Racconta un colpo con i nomi al posto dei segnaposto */
export function describeHit(kind: HitKind, attacker: string, target: string): string {
  const text = pick(HIT_DESCRIPTIONS[kind]).replaceAll('{a}', attacker).replaceAll('{b}', target)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
