import { cursedActionProblem } from './pcAction.ts'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { colossusDefeated, colossusOf, colossusProblem } from './colossusCombat.ts'
import { t } from '../i18n/i18n.ts'

/** Solo gli attacchi del PG contro il segmento occupato ricevono questa fonte. */
export function colossusAttackBonus(combat: Combat | null | undefined, pcId: string, targetId: string): 0 | 1 {
  if (!combat || !targetId) return 0
  const group = colossusOf(combat, targetId)
  return group && group.positions?.[pcId] === targetId && combat.adversaries.some((a) => a.id === targetId && !a.defeated) && !colossusDefeated(combat, group) ? 1 : 0
}

export function colossusOccupant(combat: Combat, segmentId: string, pcId: string): boolean {
  return colossusOf(combat, segmentId)?.positions?.[pcId] === segmentId
}

/** Gli effetti sull'intero colosso usano la Difficoltà effettiva più alta, inclusi i segmenti distrutti. */
export function colossusWholeDifficulty(combat: Combat, groupId: string, difficulty: (a: AdversaryInstance) => number): number | null {
  const group = combat.colossi?.find((g) => g?.id === groupId)
  return group && !colossusProblem(combat, group) ? Math.max(...combat.adversaries.filter((a) => group.segmentIds.includes(a.id)).map(difficulty)) : null
}

export interface ColossusMoveRequest {
  groupId: string; pcId: string; targetId: string; confirmed: boolean; overrideReason?: string
}

/** Registra un movimento già risolto con il GM, senza ripetere tiri o pagare altri costi. */
export function resolveColossusMove(combat: Combat, pcs: PC[], request: ColossusMoveRequest): { combat?: Combat; note?: string; problem?: string } {
  const group = combat.colossi?.find((g) => g?.id === request.groupId), pc = pcs.find((p) => p.id === request.pcId)
  if (!group || colossusProblem(combat, group)) return { problem: t('Colosso non disponibile: verifica il legame dei segmenti.') }
  const reason = request.overrideReason?.trim() ?? ''
  if (reason && (reason.length < 5 || reason.length > 400)) return { problem: t('Descrivi il movimento speciale o la correzione GM in 5–400 caratteri.') }
  if (!pc || ((pc.dead || pc.unconscious) && !reason)) return { problem: t('PG non disponibile per il movimento: una correzione o un movimento forzato richiedono una motivazione.') }
  const blocked = cursedActionProblem(pc)
  if (blocked && !reason) return { problem: blocked }
  if (request.confirmed !== true) return { problem: t('Conferma di aver già risolto movimento e relativo tiro, se necessario, con il GM.') }
  if (request.targetId && !group.segmentIds.includes(request.targetId)) return { problem: t('Scegli un segmento di questo colosso o il terreno.') }
  const old = combat.colossi?.find((g) => g?.positions && Object.hasOwn(g.positions, pc.id))
  const from = old?.positions?.[pc.id]
  if (old?.id === group.id && from === request.targetId) return { problem: t('Il PG occupa già questo segmento; muoversi al suo interno non richiede una nuova posizione.') }
  if (!request.targetId && old?.id !== group.id) return { problem: t('Il PG non si trova su questo colosso.') }
  if (request.targetId && !reason) {
    if (old && old.id !== group.id) return { problem: t('Passare fra colossi richiede un movimento speciale confermato dal GM.') }
    if (group.unclimbableIds?.includes(request.targetId) && !group.collapsed) return { problem: t('Questo segmento non è scalabile finché il colosso non crolla.') }
    if (from && (!Object.hasOwn(group.adjacency ?? {}, from) || !group.adjacency![from].includes(request.targetId))) return { problem: t('I segmenti non sono adiacenti: registra prima il collegamento o indica il movimento speciale.') }
  }
  const colossi = combat.colossi!.map((g) => {
    if (!g || (g.id !== group.id && !Object.hasOwn(g.positions ?? {}, pc.id))) return g
    const positions = { ...g.positions }
    delete positions[pc.id]
    if (g.id === group.id && request.targetId) Object.defineProperty(positions, pc.id, { value: request.targetId, enumerable: true, writable: true, configurable: true })
    return { ...g, positions }
  })
  const label = combat.adversaries.find((a) => a.id === request.targetId)?.label ?? 'terreno'
  return { combat: { ...combat, colossi }, note: t('{name}: posizione su {name2}, {label}; movimento già risolto{reason}', { name: pc.name, name2: group.name, label, reason: reason ? ` · GM: ${reason}` : '' }) }
}
