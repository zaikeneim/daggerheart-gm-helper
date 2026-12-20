import type { Campaign, Combat, PC } from '../types.ts'
import type { DamageRoll, DualityResult, Rng } from './dice.ts'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentChoice, type AttackMomentContext, type AttackMomentKind, type AttackMomentRequest, type AttackMomentResult } from './attackMoments.ts'
import { canDeathStrike } from './deathStrike.ts'
import { hfOf, isMartialArtist } from './hopeFear.ts'
import { cooperativeAttackers, cooperativeAttackId, cooperativeWeaponId, type CooperationDraft } from './cooperation.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Capacità sul contributo del suo autore in un tiro cooperativo: gli stessi risolutori del tiro singolo
 * (Primo Colpo, Colpo Mortale, veleni dell'Assassino; pose Favorita, Aggressiva, Stringente, Rinvigorente e
 * Spaventosa dell'Artista Marziale), applicati soltanto ai suoi dadi e mai al dado Aiuto.
 * Le altre capacità sul danno modificherebbero un danno condiviso: restano al tavolo.
 */
export const COOPERATIVE_MOMENTS: readonly AttackMomentKind[] = ['assassin-first-strike', 'assassin-death-strike', 'assassin-poison', 'stance-favored', 'stance-aggressive', 'stance-exacting', 'stance-invigorating', 'stance-scary']

export function cooperativeMomentContext(draft: CooperationDraft, owner: PC, roll: DualityResult, damage: DamageRoll, damageType: 'phy' | 'mag', combatId?: string): AttackMomentContext | undefined {
  const attacker = cooperativeAttackers(draft).find((a) => a.id === owner.id), id = cooperativeAttackId(draft, owner.id)
  if (!attacker || !id) return undefined
  const weaponId = cooperativeWeaponId(draft.request.actors[attacker.index], owner)
  const weapon = [owner.primaryWeapon, owner.secondaryWeapon].find((w) => !!w && w.id === weaponId)
  // la posa conta solo se era già attiva quando il tiro è stato preparato
  const atRoll = draft.pcs.find((p) => p.id === owner.id) ?? owner
  return { id, ownerId: owner.id, combatId, roll, damage, magic: damageType === 'mag', damageType, weaponId, meleeWeapon: weapon?.range === 'Melee', weaponDice: damage.rolls.length, used: [], deathStrike: canDeathStrike(owner), martialStance: isMartialArtist(atRoll) ? hfOf(atRoll).activeStance : null }
}

export function cooperativeAttackMoments(pc: PC, context: AttackMomentContext, party: PC[]): AttackMomentChoice[] {
  return availableAttackMoments(pc, context, party).filter((c) => COOPERATIVE_MOMENTS.includes(c.id))
}

export function resolveCooperativeAttackMoment(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest, rng: Rng = Math.random, party: PC[] = pcs, campaign?: Campaign): AttackMomentResult {
  if (!COOPERATIVE_MOMENTS.includes(request.kind)) return { problem: t('Nel tiro cooperativo qui si risolvono soltanto le capacità dell’Assassino e le pose dell’Artista Marziale che modificano il proprio contributo.') }
  return resolveAttackMoment(pcs, combat, context, request, rng, party, campaign)
}
