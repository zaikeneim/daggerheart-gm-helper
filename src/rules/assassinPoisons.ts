import type { AdversaryInstance, Combat, PC } from '../types.ts'
import type { AttackMomentContext, AttackMomentRequest, AttackMomentResult } from './attackMoments.ts'
import { subclassOf } from './classAccess.ts'
import { addMark, hopeFearStage, marksOf, removeMark } from './hopeFear.ts'
import { hfPoolPatch, hfPoolValue } from './hopeFearPools.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { parseDice, rollDamage, type Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

/** Nomi ufficiali e promemoria meccanici originali; nessun testo importato nel catalogo. */
export const ASSASSIN_POISONS = [
  { id: 'petal', name: t('Petalo Spettrale'), stage: 'foundation', hint: t('Causa temporanea di Vulnerabile, terminata dal GM.') },
  { id: 'spore', name: t('Spora del Sepolcro'), stage: 'foundation', hint: t('1 Stress forzato; se non è marcabile, 1 PF.') },
  { id: 'leech', name: t('Erba della Sanguisuga'), stage: 'foundation', hint: t('Aggiunge un d6 al danno di questo attacco, con il massimo se critico.') },
  { id: 'vine', name: t('Viticcio della Mezzanotte'), stage: 'specialization', hint: t('Svantaggio agli attacchi; liberazione volontaria pagando 1 Stress.') },
  { id: 'root', name: t('Radice della Gorgone'), stage: 'specialization', hint: t('Causa temporanea di Trattenuto, terminata dal GM.') },
  { id: 'seed', name: t('Seme della Rovina'), stage: 'mastery', hint: t('Soglie −3 fino a fine scena, senza cumulo con altri Semi.') },
  { id: 'leaf', name: t('Foglia della Paura'), stage: 'mastery', hint: t('Aggiunge il valore del Dado Paura originale, non un nuovo dado.') },
  { id: 'thorn', name: t('Spina Cadaverica'), stage: 'mastery', hint: t('Svantaggio alle reazioni fino a fine scena.') },
] as const
export function availableAssassinPoisons(pc: PC) {
  if (subclassOf(pc, 'assassin') !== 'Gilda degli Avvelenatori') return []
  const stage = hopeFearStage(pc, 'assassin'), rank = ['foundation', 'specialization', 'mastery'].indexOf(stage)
  return ASSASSIN_POISONS.filter((p) => ['foundation', 'specialization', 'mastery'].indexOf(p.stage) <= rank)
}
export function twinFangsAvailable(pc: PC, target?: AdversaryInstance): boolean {
  return availableAssassinPoisons(pc).length > 3 && !!target && marksOf(target).some((m) => m.kind === 'markedForDeath' && m.pcId === pc.id)
}
/** Ultimo passaggio prima del danno ordinario: un costo atomico, nessuna seconda applicazione dell’attacco. */
export function resolveAssassinPoison(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest, rng: Rng): AttackMomentResult {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.ownerId), targetId = context.targetId || request.primaryId
  const target = combat?.adversaries.find((a) => a.id === targetId), ids = request.poisonIds ?? []
  const event = `moment:${context.id}:${context.ownerId}:assassin-poison`
  if (!owner || owner.dead || owner.unconscious || owner.hpMarked >= owner.hpMax || !combat || context.combatId !== combat.id || !context.id || context.committed || context.used.includes('assassin-poison') || combat.resolvedEventIds?.includes(event)) return fail(t('Attacco o personaggio non più disponibili.'))
  if (!context.weaponId || context.roll.success === false || !request.confirmed || (!context.roll.success && !context.roll.crit && !request.hitConfirmed) || !request.poisonable) return fail(t('Conferma il colpo con arma e che il bersaglio possa subire questi veleni.'))
  if (!target || target.defeated || target.hpMarked >= target.template.hp || (context.targetId && request.primaryId && request.primaryId !== context.targetId)) return fail(t('Scegli il bersaglio originario, ancora disponibile nello scontro.'))
  const available = availableAssassinPoisons(owner)
  if (!ids.length || ids.length > (twinFangsAvailable(owner, target) ? 2 : 1) || new Set(ids).size !== ids.length || ids.some((id) => !available.some((p) => p.id === id))) return fail(t('Scegli veleni diversi e realmente conosciuti; Zanne Gemelle richiede il tuo Marchio.'))
  const tokens = hfPoolValue(owner, 'toxins')
  if (tokens < ids.length) return fail(t('Servono {idsCount} tossine: nessun veleno applicato.', { idsCount: ids.length }))
  const parsed = parseDice(context.damage.expr)
  if (!parsed || !Number.isSafeInteger(context.damage.total) || context.damage.total < 0) return fail(t('Danno originario non valido.'))
  if (request.values !== undefined && (ids.includes('leech') ? request.values.length !== 1 || !Number.isInteger(request.values[0]) || request.values[0] < 1 || request.values[0] > 6 : request.values.length !== 0)) return fail(t('Erba richiede un solo d6 valido; gli altri veleni non richiedono dadi aggiuntivi.'))
  const fearSides = context.roll.fearSides ?? 12
  if (ids.includes('leaf') && (![12, 20].includes(fearSides) || !Number.isInteger(context.roll.fear) || context.roll.fear < 1 || context.roll.fear > fearSides)) return fail(t('Dado Paura originario non ricostruibile.'))
  let nextTarget = target, damage = { ...context.damage, rolls: [...context.damage.rolls] }
  const notes: string[] = []
  for (const id of ids) {
    const poison = available.find((p) => p.id === id)!
    if (id === 'petal' || id === 'root') nextTarget = withAdversaryEffect(nextTarget, { id: `hf:poison:${id}:${owner.id}`, name: poison.name, source: owner.name, conditions: [id === 'petal' ? 'vulnerable' : 'restrained'] })
    if (id === 'spore') nextTarget = markAdversaryStress(nextTarget, 1)
    const mark = id === 'vine' ? 'attackPoison' : id === 'seed' ? 'blighted' : id === 'thorn' ? 'reactionPoison' : null
    if (mark) nextTarget = addMark([nextTarget], target.id, { kind: mark, pcId: owner.id })[0]
    if (id === 'leech') {
      const extra = request.values ? { rolls: request.values, bonusFromCrit: context.roll.crit ? 6 : 0 } : rollDamage('d6', context.roll.crit, rng)!
      damage = { ...damage, expr: `${damage.expr}+d6`, rolls: [...damage.rolls, ...extra.rolls], bonusFromCrit: damage.bonusFromCrit + extra.bonusFromCrit }
      notes.push(t('d6 aggiuntivo {rolls}{bonusFromCrit}', { rolls: extra.rolls[0], bonusFromCrit: extra.bonusFromCrit ? t(' +6 critico') : '' }))
    }
    if (id === 'leaf') { damage = { ...damage, expr: `${damage.expr}+${context.roll.fear}`, modifier: damage.modifier + context.roll.fear }; notes.push(t('Dado Paura originale +{fear}', { fear: context.roll.fear })) }
  }
  damage.total = Math.max(0, damage.rolls.reduce((a, b) => a + b, 0) + damage.modifier + damage.bonusFromCrit)
  const paid: PC = { ...owner, hf: { ...owner.hf, ...hfPoolPatch(owner, 'toxins', tokens - ids.length) } }
  const note = t('{name}: {v} su {label}, −{idsCount} tossine{v2}. Danno ordinario non applicato; nessun nuovo tiro azione.', { name: owner.name, v: ids.map((id) => available.find((p) => p.id === id)!.name).join(' + '), label: target.label, idsCount: ids.length, v2: notes.length ? `; ${notes.join('; ')}` : '' })
  return { pcs: pcs.map((p) => p.id === paid.id ? paid : p), combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? nextTarget : a), resolvedEventIds: [...(combat.resolvedEventIds ?? []), event].slice(-200) }, context: { ...context, damage, targetId, used: [...context.used, 'assassin-poison'], committed: true, notes: [...(context.notes ?? []), note] }, note }
}
export function clearAttackPoison(combat: Combat, enemyId: string, ownerId?: string): { combat?: Combat; note?: string; problem?: string } {
  const target = combat.adversaries.find((a) => a.id === enemyId)
  if (!target || target.defeated || !marksOf(target).some((m) => m.kind === 'attackPoison' && m.pcId === ownerId) || !Number.isSafeInteger(target.stressMarked) || target.stressMarked < 0 || !Number.isSafeInteger(target.template.stress) || target.stressMarked >= target.template.stress) return { problem: t('Serve 1 Stress disponibile e la fonte del Viticcio ancora attiva; nessun PF da costo volontario.') }
  const next = { ...target, stressMarked: target.stressMarked + 1, marks: removeMark(target, 'attackPoison', ownerId) }
  return { combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? next : a) }, note: t('{label}: 1 Stress per liberarsi dal Viticcio della Mezzanotte; altre fonti conservate.', { label: target.label }) }
}
