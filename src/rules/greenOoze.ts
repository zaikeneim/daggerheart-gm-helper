import type { AdversaryInstance, Combat } from '../types.ts'
import { withAdversaryEffect } from './adversaryEffects.ts'
import { rollDamage, type DamageRoll, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'
import { EN } from '../i18n/en.ts'

export const OIL_CORROSION_PREFIX = 'consumable:green-ooze:corroded:'
const EVENT_PREFIX = 'consumable:green-ooze:event:'
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim()

/** Il nome dell'effetto, scritto con l'app in italiano o in inglese */
const isCorrodedName = (name: string) => name === 'Corroso' || name === EN['Corroso']

export function oilCorroded(inst: AdversaryInstance): boolean {
  return Array.isArray(inst.effects) && inst.effects.some((effect) => typeof effect?.id === 'string' && effect.id.startsWith(OIL_CORROSION_PREFIX) && isCorrodedName(effect.name))
}

/** Corroso non si riapplica: le soglie si calcolano senza modificare il modello. */
export function applyOilCorrosion(combat: Combat, ownerId: string, weaponId: string, targetId: string, eventId: string): { combat: Combat; note: string } | { problem: string } {
  if (![combat?.id, ownerId, weaponId, targetId, eventId].every((value) => text(value) && value.length <= 240 && !/[\uD800-\uDFFF]/u.test(value)) || !Array.isArray(combat.adversaries)) return { problem: t('Identità dello scontro, dell’olio o del bersaglio non valida.') }
  const receipts = combat.resolvedEventIds === undefined ? [] : combat.resolvedEventIds
  if (!Array.isArray(receipts) || !Array.from(receipts).every(text)) return { problem: t('Ricevute dello scontro non valide.') }
  const eventPrefix = `${EVENT_PREFIX}${encodeURIComponent(eventId)}:`
  const receipt = `${eventPrefix}${encodeURIComponent(targetId)}`
  if (receipts.some((id) => id.startsWith(eventPrefix) && id !== receipt)) return { problem: t('La corrosione di questo attacco è già stata assegnata a un altro bersaglio.') }
  if (receipts.includes(receipt)) return { combat, note: '' }
  const targets = combat.adversaries.filter((inst) => inst?.id === targetId), target = targets[0]
  if (targets.length !== 1 || target.defeated || !Number.isSafeInteger(target.hpMarked) || target.hpMarked < 0 || !Number.isSafeInteger(target.template?.hp) || target.template.hp < 1 || target.hpMarked >= target.template.hp) return { problem: t('Serve un bersaglio attivo nello scontro.') }
  if (target.effects !== undefined && (!Array.isArray(target.effects) || target.effects.some((effect) => !effect || typeof effect.id !== 'string'))) return { problem: t('Effetti del bersaglio non validi.') }
  const alreadyCorroded = oilCorroded(target)
  const corroded = alreadyCorroded ? target : withAdversaryEffect(target, { id: `${OIL_CORROSION_PREFIX}${encodeURIComponent(ownerId)}:${encodeURIComponent(weaponId)}`, name: t('Corroso'), source: 'Olio di Melma Verde', conditions: [] })
  return { combat: { ...combat, adversaries: alreadyCorroded ? combat.adversaries : combat.adversaries.map((inst) => inst === target ? corroded : inst), resolvedEventIds: [...receipts, receipt].slice(-200) }, note: alreadyCorroded ? '' : t('{label}: Corroso dall’Olio di Melma Verde.', { label: target.label }) }
}

/** Un solo attacco: il dado magico dell’olio si somma prima di risolvere le soglie. */
export function addOilDamage(base: DamageRoll, crit: boolean, rng: Rng = Math.random): { damage: DamageRoll; oil: DamageRoll } {
  const oil = rollDamage('1d8', crit, rng)!
  return { oil, damage: { expr: `${base.expr}+1d8`, rolls: [...base.rolls, ...oil.rolls], modifier: base.modifier + oil.modifier, bonusFromCrit: base.bonusFromCrit + oil.bonusFromCrit, total: base.total + oil.total } }
}
