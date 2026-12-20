import type { Combat, PC, TraitKey } from '../types.ts'
import { coreCardEvent } from './coreCardActions.ts'
import { expireTemporaryConsumables, temporaryConsumableRollBonus, temporaryConsumableWeaponBonus } from './temporaryConsumables.ts'
import { applyOilCorrosion } from './greenOoze.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Conseguenze successive a un tiro già pagato e registrato: gettoni delle carte core consumati dall'azione
 * e scorte temporanee che scadono. Non tira dadi e non cambia l'esito del tiro.
 */
export interface RollAftermathInput {
  actorId: string
  eventId: string
  reaction: boolean
  trait: TraitKey | 'none'
  attack: boolean
  success: boolean | undefined
  weaponId?: string
  targetId?: string
}

export function settleRollAftermath(pcs: PC[], input: RollAftermathInput, combat?: Combat | null): { pcs: PC[]; notes: string[]; combat?: Combat; problem?: string } {
  const notes: string[] = []
  const actor = pcs.find((p) => p.id === input.actorId)
  if (!actor) return { pcs, notes }
  const oil = input.attack && input.success && input.weaponId ? temporaryConsumableWeaponBonus(actor, input.weaponId) : undefined
  let changedCombat: Combat | undefined
  if (oil && combat && input.targetId) {
    const result = applyOilCorrosion(combat, actor.id, oil.weaponId, input.targetId, input.eventId)
    if ('problem' in result) return { pcs, notes, problem: result.problem }
    changedCombat = result.combat
    if (result.note) notes.push(result.note)
  }
  let next = input.reaction ? pcs : coreCardEvent(pcs, { kind: 'action', ownerId: actor.id, eventId: input.eventId })
  const update = (fn: (pc: PC) => PC) => { next = next.map((p) => p.id === actor.id ? fn(p) : p) }
  if (input.trait !== 'none' && temporaryConsumableRollBonus(actor, input.trait)) {
    update((p) => expireTemporaryConsumables(p, { kind: 'agilityRoll' }))
    notes.push(t('{name}: Pozione del Viaggiatore, +1 a questo tiro di Agilità; effetto concluso', { name: actor.name }))
  }
  if (input.attack && input.success) {
    const weapon = input.weaponId ? temporaryConsumableWeaponBonus(actor, input.weaponId) : undefined
    const demiurge = actor.effects?.some((e) => e.id === 'consumable:temporary:demiurge')
    if (weapon) notes.push(t('{name}: Olio di Melma Verde, +{damageDice} magico nello stesso attacco; {condition} (−{thresholdPenalty} alle soglie){changedCombat}. Somma i danni prima delle soglie; resistenza o immunità devono coprire entrambi i tipi.', { name: actor.name, damageDice: weapon.damageDice, condition: weapon.condition, thresholdPenalty: weapon.thresholdPenalty, changedCombat: changedCombat ? t(' applicato al bersaglio') : t(' da registrare al tavolo') }))
    if (demiurge) notes.push(t('{name}: Bevanda del Demiurgo, +1 Competenza già inclusa in questo attacco riuscito; effetto concluso', { name: actor.name }))
    if (weapon || demiurge) update((p) => expireTemporaryConsumables(p, { kind: 'successfulAttack', weaponId: input.weaponId }))
  }
  return { pcs: next, notes, ...(changedCombat ? { combat: changedCombat } : {}) }
}
