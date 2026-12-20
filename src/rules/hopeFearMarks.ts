import type { Campaign } from '../types.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import type { AdversaryMarkKind, Combat, PC } from '../types.ts'
import { hasClass } from './classAccess.ts'
import { tierOfLevel } from './constants.ts'
import type { Rng } from './dice.ts'
import { pcStats } from './equipment.ts'
import { ADVERSARY_MARKS, addMark, hexCount, hexLimit, marksOf } from './hopeFear.ts'
import { spendHfCosts } from './hopeFearCosts.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export interface HfMarkRequest {
  kind: AdversaryMarkKind
  enemyId: string
  ownerId?: string
  mode: 'ability' | 'manual'
  confirmed: boolean
  weaponHitConfirmed?: boolean
  reason?: string
}
/** Conferme del tavolo esplicite; nessun costo parziale o Stress volontario convertito in PF. */
export function applyHfMark(pcs: PC[], combat: Combat, request: HfMarkRequest, rng: Rng = Math.random, campaign?: Campaign): { pcs?: PC[]; combat?: Combat; note?: string; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const info = ADVERSARY_MARKS[request.kind], target = combat.adversaries.find((a) => a.id === request.enemyId)
  const owner = pcs.find((p) => p.id === request.ownerId)
  if (!info || !target || target.defeated || target.hpMarked >= target.template.hp) return fail(t('Bersaglio assente o sconfitto.'))
  if (!request.confirmed) return fail(t('Conferma portata e presupposti narrativi.'))
  if (request.ownerId && !owner) return fail(t('Il personaggio non è più disponibile.'))
  let next = owner, suffix = ''
  if (request.mode === 'manual') {
    if (!request.reason?.trim()) return fail(t('La correzione manuale richiede una motivazione GM.'))
    if (info.byClass && !owner) return fail(t('Attribuisci l’effetto a un personaggio.'))
    suffix = t(' · Correzione GM: {slice} (costo non addebitato)', { slice: request.reason.trim().slice(0, 500) })
  } else {
    if (!info.byClass) return fail(t('Questo effetto richiede una risoluzione specifica o la correzione manuale GM.'))
    if (!owner || !hasClass(owner, info.byClass)) return fail(t('Serve la classe pertinente, anche dalla multiclasse.'))
    if (owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax) return fail(t('Il personaggio non è in grado di agire.'))
    const blocked = cursedActionProblem(owner)
    if (blocked) return fail(blocked)
    if (request.kind === 'markedForDeath' && !request.weaponHitConfirmed) return fail(t('Conferma un attacco riuscito con un’arma contro questo bersaglio.'))
    if (marksOf(target).some((m) => m.kind === request.kind && m.pcId === owner.id)) return fail(t('Questo effetto è già applicato dallo stesso personaggio.'))
    if (request.kind === 'hexed' && hexCount(combat.adversaries, owner.id) >= hexLimit(owner)) return fail(t('Raggiunto il limite di {hexLimit} creature sotto Maledizione.', { hexLimit: hexLimit(owner) }))
    const paid = spendHfCosts(owner, { stress: 1 }, pcStats(owner).armorScore)
    if (!paid.pc) return fail(paid.problem!)
    const scars = prepareFuryBonus(paid.pc, campaign, !!owner.hf?.wolfForm && paid.pc.stressMarked === paid.pc.stressMax)
    if (scars.problem) return fail(scars.problem)
    next = paid.pc
    suffix = t(' · −1 Stress disponibile')
    if (owner.hf?.wolfForm && next.stressMarked === next.stressMax) {
      next = { ...next, hf: { ...next.hf, wolfForm: false } }
      suffix += `; ${rollFuryDamage(next, scars.bonus, rng).note}`
    }
  }
  const mark = { kind: request.kind, pcId: owner?.id, tier: owner ? tierOfLevel(owner.level) : undefined }
  return { pcs: pcs.map((p) => p.id === owner?.id ? next! : p), combat: { ...combat, adversaries: addMark(combat.adversaries, target.id, mark) }, note: `${target.label}: ${info.name}${owner ? ` (${owner.name})` : ''}${suffix}` }
}
