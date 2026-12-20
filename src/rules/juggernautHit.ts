import type { Combat, PC } from '../types.ts'
import type { AttackMomentChoice, AttackMomentContext, AttackMomentRequest, AttackMomentResult } from './attackMoments.ts'
import { subclassOf } from './classAccess.ts'
import { markAdversaryStress } from './adversaryEffects.ts'
import { spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { setDistance } from './stage.ts'
import { t } from '../i18n/i18n.ts'

export function juggernautHitChoices(pc: PC, context: AttackMomentContext): AttackMomentChoice[] {
  if (pc.id !== context.ownerId || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || subclassOf(pc, 'brawler') !== 'Juggernaut' || context.brawlerSubclass !== 'Juggernaut' || context.roll.success === false || context.used.includes('juggernaut-overwhelm')) return []
  return [{ id: 'juggernaut-overwhelm', name: t('Sopraffare · 1 Speranza'), costs: { hope: 1 }, target: true, hint: t('Dopo un attacco riuscito: 1 Speranza per uno Stress forzato oppure una spinta. Non ripete il danno ordinario. Il GM conferma una destinazione Ravvicinata e gli impedimenti; le altre distanze restano da valutare al tavolo.') }]
}

export function resolveJuggernautHit(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest): AttackMomentResult {
  const owner = pcs.find((p) => p.id === context.ownerId)
  const targetId = context.targetId || request.primaryId, target = combat?.adversaries.find((a) => a.id === targetId)
  if (request.kind !== 'juggernaut-overwhelm' || !owner || !juggernautHitChoices(owner, context).length || !context.id || !combat || context.combatId !== combat.id || !target || target.defeated || (context.targetId && request.primaryId && context.targetId !== request.primaryId)) return { problem: t('Sopraffare richiede il Juggernaut e il bersaglio originario ancora attivi nello scontro dell’attacco.') }
  const eventId = `moment:${context.id}:${owner.id}:juggernaut-overwhelm`
  if (combat.resolvedEventIds?.includes(eventId)) return { problem: t('Sopraffare è già stato risolto per questo attacco.') }
  if (!request.confirmed || (context.roll.success === undefined && !context.roll.crit && !request.hitConfirmed)) return { problem: t('Conferma il colpo riuscito e il momento di Sopraffare.') }
  if (request.overwhelm !== 'stress' && request.overwhelm !== 'push') return { problem: t('Scegli Stress oppure spinta.') }
  if (![target.hpMarked, target.template.hp].every((n) => Number.isSafeInteger(n) && n >= 0) || target.hpMarked >= target.template.hp) return { problem: t('PF del bersaglio non validi.') }
  if (request.overwhelm === 'stress' && (![target.stressMarked, target.template.stress].every((n) => Number.isSafeInteger(n) && n >= 0) || target.stressMarked > target.template.stress)) return { problem: t('Stress del bersaglio non valido.') }
  const stage = combat.stage
  if (request.overwhelm === 'push') {
    if (!request.pushConfirmed) return { problem: t('Conferma la destinazione Ravvicinata e che la spinta sia consentita.') }
    if (stage && [owner.id, target.id].some((id) => !stage.zones.some((z) => z.id === stage.where[id]))) return { problem: t('Aggiorna le posizioni nel Teatro della mente prima di spendere Speranza.') }
  }
  if (!Number.isSafeInteger(owner.hope) || owner.hope < 0) return { problem: t('Riserva Speranza non valida: verifica la scheda.') }
  const payment = spendPcCosts(owner, { hope: 1 }, pcStats(owner).armorScore)
  if (!payment.pc) return { problem: payment.problem }
  const marked = request.overwhelm === 'stress' ? markAdversaryStress(target, 1) : target
  const note = request.overwhelm === 'stress' ? t('1 Stress forzato{hpMarked}', { hpMarked: marked.hpMarked > target.hpMarked ? t(', 1 PF da traboccamento') : '' }) : stage ? t('distanza assegnata Ravvicinata fra Juggernaut e bersaglio; altre distanze e volo invariati') : t('spinta Ravvicinata confermata dal GM, da rappresentare al tavolo; Teatro non aperto automaticamente')
  return {
    pcs: pcs.map((p) => p.id === owner.id ? payment.pc! : p),
    combat: { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? marked : a), ...(stage && request.overwhelm === 'push' ? { stage: setDistance(stage, owner.id, target.id, 'Close') } : {}), resolvedEventIds: [...(combat.resolvedEventIds ?? []), eventId].slice(-200) },
    context: { ...context, targetId: target.id, used: [...context.used, 'juggernaut-overwhelm'], committed: true, notes: [...(context.notes ?? []), t('Sopraffare: {note}; 1 Speranza, nessun danno ordinario ripetuto', { note })] },
    note: t('{name}: Sopraffare — {note}; 1 Speranza, nessun nuovo evento di tiro', { name: owner.name, note }),
  }
}
