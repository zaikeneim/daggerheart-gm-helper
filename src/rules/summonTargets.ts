import type { Combat, PC } from '../types.ts'
import { coreCardEvent, sanitizeCoreCardState } from './coreCardActions.ts'
import { pcStats } from './equipment.ts'
import { t } from '../i18n/i18n.ts'

export interface SummonAttackTarget {
  id: string; ownerId: string; name: string; kind: 'construct' | 'naturalFamiliar'; evasion?: number
}

/** Solo le evocazioni con una regola di bersagliamento: lo Spirito resta narrativo. */
export function summonAttackTargets(pcs: PC[]): SummonAttackTarget[] {
  return pcs.flatMap((pc) => sanitizeCoreCardState(pc.coreCards, pc.id).summons.flatMap((entry): SummonAttackTarget[] => {
    if (entry.kind === 'midnightSpirit') return []
    return [{ id: entry.id, ownerId: pc.id, name: `${entry.kind === 'construct' ? t('Costrutto') : t('Famiglio Naturale')} di ${pc.name}`, kind: entry.kind, ...(entry.kind === 'construct' ? { evasion: pcStats(pc).evasion } : {}) }]
  }))
}

/** Un Costrutto non ha PF o soglie: qualsiasi danno positivo lo dissolve. */
export function resolveSummonDamage(pcs: PC[], combat: Combat, targetId: string, amount: number, eventId: string): { pcs?: PC[]; combat?: Combat; note?: string; problem?: string } {
  if (![eventId, targetId].every((value) => typeof value === 'string' && !!value.trim() && value.length <= 240) || !Number.isSafeInteger(amount) || amount < 0 || amount > 100000) return { problem: t('Evento o danno dell’evocazione non valido.') }
  if (combat.resolvedEventIds !== undefined && (!Array.isArray(combat.resolvedEventIds) || !Array.from(combat.resolvedEventIds).every((value) => typeof value === 'string' && !!value.trim()))) return { problem: t('Ricevute dello scontro non valide.') }
  const receipt = `summon-damage:${JSON.stringify([eventId, targetId])}`
  if (combat.resolvedEventIds?.includes(receipt)) return { problem: t('Danno già applicato a questa evocazione.') }
  const targets = summonAttackTargets(pcs).filter((entry) => entry.id === targetId && entry.kind === 'construct'), target = targets[0]
  if (targets.length !== 1) return { problem: t('Costrutto non più disponibile o identità ambigua.') }
  return { pcs: coreCardEvent(pcs, { kind: 'damage', ownerId: target.ownerId, targetId, amount, targeted: true, eventId }), combat: { ...combat, resolvedEventIds: [...(combat.resolvedEventIds ?? []), receipt].slice(-200) }, note: `${target.name}: ${amount > 0 ? t('subisce danno e si dissolve') : t('nessun danno, resta presente')}.` }
}
