import type { Combat, PC } from '../types.ts'
import { resolveDamage, minionsDefeated, SEVERITY_LABEL, type Resistance } from './damage.ts'
import { effectiveThresholds } from './hopeFear.ts'
import { colossusOf } from './colossusCombat.ts'
import { colossusSegmentHp, releaseSlam, SLAM, slamHeldBy } from './colossusFeatures.ts'
import { afterTerraDamage } from './terranamancer.ts'
import { t } from '../i18n/i18n.ts'

export interface EnemyDamageRequest {
  eventId: string
  targetId: string
  amount: number
  resistance: Resistance
  source: 'melee' | 'ranged' | 'other'
  massiveRule?: boolean
}

/** Anteprima pura e risoluzione condivisa fra scheda dell'avversario e console. */
export function resolveEnemyDamage(pcs: PC[], combat: Combat, request: EnemyDamageRequest) {
  const enemy = combat.adversaries.find((a) => a.id === request.targetId)
  const receipt = `damage:${request.eventId}:${request.targetId}`
  if (!enemy || enemy.defeated || enemy.hpMarked >= enemy.template.hp) return { problem: t('Bersaglio non più disponibile.') }
  if (combat.resolvedEventIds?.includes(receipt)) return { problem: t('Danno già applicato a questo bersaglio.') }
  if (!request.eventId || !Number.isSafeInteger(request.amount) || request.amount < 0) return { problem: t('Danno non valido.') }
  const thresholds = effectiveThresholds(enemy)
  const result = resolveDamage({ amount: request.amount, major: enemy.template.type === 'Minion' ? null : thresholds.major, severe: enemy.template.type === 'Minion' ? null : thresholds.severe, resistance: request.resistance, massiveRule: request.massiveRule })
  const segment = colossusOf(combat, enemy.id) ? colossusSegmentHp(enemy, result.hp, { attack: request.source !== 'other', melee: request.source === 'melee' }) : { hp: result.hp, notes: [] as string[] }
  const minion = enemy.template.type === 'Minion'
  const hp = minion ? result.effectiveDamage > 0 ? enemy.template.hp - enemy.hpMarked : 0 : segment.hp
  const hpMarked = Math.min(enemy.template.hp, enemy.hpMarked + hp)
  // Terranamante: il Vento cade con qualsiasi danno, la Pietra con un danno Grave
  const next = afterTerraDamage(enemy, hp, result.severity === 'severe' || result.severity === 'massive')
  // Schianto: un danno Maggiore o superiore al braccio libera chi tratteneva
  const held = enemy.template.features.some((f) => SLAM.test(f.name.trim())) && ['major', 'severe', 'massive'].includes(result.severity) ? slamHeldBy(pcs, enemy.id) : []
  const extraMinions = minion && hp > 0 ? minionsDefeated(result.effectiveDamage, enemy.template.minionThreshold) - 1 : 0
  const defeated = hpMarked >= enemy.template.hp
  const feedback = minion && hp > 0 ? t('{dmg} danni: abbattuto{n}', { dmg: request.amount, n: extraMinions ? t(', e fino a {n} altri gregari entro portata', { n: extraMinions }) : '' }) : undefined
  const note = minion && hp > 0 ? t('{label} abbattuto ({dmg} danni{n})', { label: enemy.label, dmg: request.amount, n: extraMinions ? t(', +{n} gregari', { n: extraMinions }) : '' }) : t('{label}: {effectiveDamage} danni ({SEVERITY_LABEL}) → segna {hp} PF{defeated}{v}{v2}', { label: enemy.label, effectiveDamage: result.effectiveDamage, SEVERITY_LABEL: SEVERITY_LABEL[result.severity], hp, defeated: defeated ? t(' — SCONFITTO') : '', v: segment.notes.length ? ` · ${segment.notes.join(' · ')}` : '', v2: held.length ? t(' · Schianto: liberati {v}', { v: held.map((p) => p.name).join(', ') }) : '' })
  return {
    hp, hpMarked, extraMinions, note, feedback, severity: result.severity,
    pcs: held.length ? releaseSlam(pcs, enemy.id) : pcs,
    combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? { ...next, hpMarked, defeated: hpMarked >= enemy.template.hp } : a), resolvedEventIds: [...(combat.resolvedEventIds ?? []), receipt] },
  }
}
