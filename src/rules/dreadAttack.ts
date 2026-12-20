import type { Combat } from '../types.ts'
import type { AttackDefenseContext } from './attackDefenses.ts'
import { rollDamage, type Rng } from './dice.ts'
import { adjustAdversaryDamage } from './hopeFear.ts'
import { consumeDreadWithering } from './dreadSpells.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadWitheringReceipt { attackId: string; enemyId: string; effectIds: string[]; otherSources?: { enemyId: string; effectIds: string[] }[] }

export function dreadWitheringReceipt(context: Pick<AttackDefenseContext, 'id' | 'enemyId' | 'damageInst' | 'groupDamage'>): DreadWitheringReceipt | undefined {
  const sources = (context.groupDamage?.map((s) => s.instance) ?? [context.damageInst]).map((a) => ({ enemyId: a.id, effectIds: a.effects?.filter((e) => e.id.startsWith('dread:withering:')).map((e) => e.id) ?? [] }))
  if (!sources.some((s) => s.effectIds.length)) return undefined
  return { attackId: context.id, enemyId: context.enemyId, effectIds: sources.find((s) => s.enemyId === context.enemyId)?.effectIds ?? [], otherSources: sources.filter((s) => s.enemyId !== context.enemyId && s.effectIds.length) }
}

/** La fonte resta congelata sul tiro: i rilanci non perdono il dimezzamento. */
export function rollAdversaryAttackDamage(context: Pick<AttackDefenseContext, 'damageExpr' | 'damageInst' | 'roll' | 'groupDamage'>, rng: Rng = Math.random) {
  const rolled = rollDamage(context.damageExpr, context.roll.crit, rng)
  if (!rolled) return null
  const parts = (context.groupDamage ?? [{ instance: context.damageInst, amount: rolled.total }]).map(({ instance, amount }) => {
    const adjusted = adjustAdversaryDamage(instance, amount)
    const withering = instance.effects?.some((e) => e.id.startsWith('dread:withering:'))
    return { total: withering ? Math.ceil(adjusted.total / 2) : adjusted.total, notes: [...adjusted.notes, ...(withering ? [t('Folgore Avvizzente{groupDamage}: danno dimezzato prima delle protezioni', { groupDamage: context.groupDamage ? ` (${instance.label})` : '' })] : [])] }
  })
  return { damage: { ...rolled, total: parts.reduce((sum, p) => sum + p.total, 0) }, notes: parts.flatMap((p) => p.notes) }
}

/** Il primo destinatario finalizza il colpo, anche se immune. Gli altri condividono la stessa ricevuta. */
export function commitDreadWithering(combat: Combat, receipt: DreadWitheringReceipt): Combat {
  if (!receipt.effectIds.length && !receipt.otherSources?.length) return combat
  const event = `dread:withering:attack:${encodeURIComponent(receipt.attackId)}`
  if (combat.resolvedEventIds?.includes(event)) return combat
  let next = combat
  for (const source of [{ enemyId: receipt.enemyId, effectIds: receipt.effectIds }, ...receipt.otherSources ?? []]) next = consumeDreadWithering(next, source.enemyId, 0, true, source.effectIds).combat
  return { ...next, resolvedEventIds: [...next.resolvedEventIds ?? [], event].slice(-200) }
}
