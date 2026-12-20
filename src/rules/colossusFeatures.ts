import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { SHAKEN } from './rollConditions.ts'
import { colossusOf, colossusProblem, type ColossusCombat } from './colossusCombat.ts'
import { markStress } from './damage.ts'
import { withEffects } from './effects.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Caratteristiche dei Colossi riconosciute dal titolo della caratteristica del segmento (IT/EN),
 * applicate solo ai segmenti di un colosso configurato nello scontro.
 */
const named = (a: AdversaryInstance | undefined, re: RegExp) => !!a?.template.features.some((f) => re.test(f.name.trim()))
const segments = (combat: Combat, group: ColossusCombat) => combat.adversaries.filter((a) => group.segmentIds.includes(a.id))
/** Caratteristica del colosso intero: presente su uno qualsiasi dei suoi segmenti. */
export function colossusHas(combat: Combat, segmentId: string, re: RegExp): boolean {
  const group = colossusOf(combat, segmentId)
  return !!group && segments(combat, group).some((a) => named(a, re))
}
export const COLOSSAL_STRENGTH = /^(forza colossale|colossal strength)\b/i
export const SWAT_BUGS = /^(schiacciare gli insetti|swat the bugs)\b/i
export const SHRUG_OFF = /^(scrollarsi di dosso|shrug off)\b/i
export const FURY = /^(furia di|fury of)\b/i
export const SLAM = /^(schianto|slam)\b/i
export const FOLLOW_UP = /^(di seguito|follow[- ]up)\b/i

/** Attacchi (Portata): immune ai danni degli attacchi effettuati oltre quella portata. */
export function segmentAttackRange(a: AdversaryInstance): string | undefined {
  const f = a.template.features.find((x) => /^(attacchi|attacks)\s*\(([^)]+)\)/i.test(x.name.trim()))
  return f ? /\(([^)]+)\)/.exec(f.name)![1].trim() : undefined
}
export const segmentArmored = (a: AdversaryInstance) => named(a, /^(corazzato|corazzata|armored)\b/i)
export const segmentWeakPoint = (a: AdversaryInstance) => named(a, /^(punto debole|weak point)\b/i)
/** Arrampicata (+N): modifica della Difficoltà contro i tiri per scalare il segmento. */
export function segmentClimbBonus(a: AdversaryInstance): number {
  const f = a.template.features.find((x) => /^(arrampicata|climbable)\s*\(/i.test(x.name.trim()))
  const n = f ? Number(/\(\s*([+\-−]?\d+)\s*\)/.exec(f.name)?.[1].replace('−', '-')) : 0
  return Number.isSafeInteger(n) ? n : 0
}

export interface SegmentHit { attack: boolean; melee: boolean }
/** PF effettivi sul segmento: immunità di portata, poi Corazzato (−1) e Punto Debole in Mischia (+1). */
export function colossusSegmentHp(a: AdversaryInstance, hp: number, hit: SegmentHit): { hp: number; notes: string[] } {
  const notes: string[] = []
  if (hp <= 0 || !hit.attack) return { hp, notes }
  const range = segmentAttackRange(a)
  if (range && /^(mischia|melee)$/i.test(range) && !hit.melee) { notes.push(t('{label}: immune agli attacchi non in Mischia', { label: a.label })); return { hp: 0, notes } }
  let next = hp
  if (segmentArmored(a)) { next = Math.max(0, next - 1); notes.push(t('{label}: Corazzato, 1 PF in meno', { label: a.label })) }
  if (segmentWeakPoint(a) && hit.melee && next > 0) { next += 1; notes.push(t('{label}: Punto Debole colpito in Mischia, 1 PF in più', { label: a.label })) }
  return { hp: next, notes }
}

/** Collasso: tutte le gambe o zampe indicate hanno al massimo 1 PF residuo. */
export function collapseReady(combat: Combat, group: ColossusCombat): boolean {
  const legs = combat.adversaries.filter((a) => group.legIds?.includes(a.id))
  return legs.length > 0 && legs.every((a) => a.template.hp - a.hpMarked <= 1)
}

export { clearShaken, SHAKEN, shaken } from './rollConditions.ts'

/** Schianto: il PG resta Trattenuto dal braccio finché il braccio non subisce un danno Maggiore o superiore. */
export const SLAM_HOLD = 'colossus:slam:'
export const slamHeldBy = (pcs: PC[], armId: string) => pcs.filter((p) => p.effects?.some((e) => e.id === `${SLAM_HOLD}${encodeURIComponent(armId)}`))
export const holdBySlam = (pc: PC, arm: AdversaryInstance): PC => withEffects(pc, [{ id: `${SLAM_HOLD}${encodeURIComponent(arm.id)}`, name: t('Trattenuto da {label} · Schianto', { label: arm.label }), source: arm.label, expires: 'manual', conditions: ['restrained'] }])
export function releaseSlam(pcs: PC[], armId: string): PC[] {
  const id = `${SLAM_HOLD}${encodeURIComponent(armId)}`
  return pcs.map((p) => p.effects?.some((e) => e.id === id) ? { ...p, effects: p.effects.filter((e) => e.id !== id) } : p)
}

export interface ShrugOffRequest { groupId: string; segmentId: string; failedIds: string[]; confirmed: boolean; eventId: string }
/** Scrollarsi di Dosso: 1 Paura; chi fallisce cade a terra e segna 1 PF, chi riesce segna 1 Stress. */
export function resolveShrugOff(pcs: PC[], combat: Combat, fear: number, request: ShrugOffRequest): { pcs?: PC[]; combat?: Combat; fearDelta?: number; note?: string; problem?: string } {
  const group = combat.colossi?.find((g) => g?.id === request.groupId), segment = combat.adversaries.find((a) => a.id === request.segmentId)
  if (!group || colossusProblem(combat, group) || !segment || !group.segmentIds.includes(segment.id) || !named(segment, SHRUG_OFF) || segment.defeated || group.brokenIds.includes(segment.id)) return { problem: t('Serve un segmento attivo del colosso con Scrollarsi di Dosso.') }
  if (request.confirmed !== true || !request.eventId) return { problem: t('Conferma i Tiri Reazione di Forza delle creature sul colosso.') }
  if (combat.resolvedEventIds?.includes(`shrug:${request.eventId}`)) return { problem: t('Azione già risolta.') }
  if (!(fear >= 1)) return { problem: t('Serve 1 Paura.') }
  const occupants = Object.keys(group.positions ?? {})
  if (!occupants.length) return { problem: t('Nessuna creatura sul colosso.') }
  if (!Array.isArray(request.failedIds) || request.failedIds.some((id) => !occupants.includes(id))) return { problem: t('Chi fallisce deve trovarsi sul colosso.') }
  const positions = { ...group.positions }
  for (const id of request.failedIds) delete positions[id]
  const next = pcs.map((p) => {
    if (!occupants.includes(p.id)) return p
    if (request.failedIds.includes(p.id)) return { ...p, hpMarked: Math.min(p.hpMax, p.hpMarked + 1) }
    const s = markStress({ marked: p.stressMarked, max: p.stressMax }, 1)
    return { ...p, stressMarked: s.stressMarked, hpMarked: Math.min(p.hpMax, p.hpMarked + s.hpOverflow) }
  })
  const names = (ids: string[]) => ids.map((id) => pcs.find((p) => p.id === id)?.name ?? id).join(', ')
  const stayed = occupants.filter((id) => !request.failedIds.includes(id))
  return { pcs: next, combat: { ...combat, colossi: combat.colossi!.map((g) => g.id === group.id ? { ...g, positions } : g), resolvedEventIds: [...combat.resolvedEventIds ?? [], `shrug:${request.eventId}`].slice(-200) }, fearDelta: -1,
    note: t('{name}: Scrollarsi di Dosso (1 Paura){v}{v2}', { name: group.name, v: request.failedIds.length ? t('; cadono a terra con 1 PF: {names}', { names: names(request.failedIds) }) : '', v2: stayed.length ? t('; restano con 1 Stress: {names}', { names: names(stayed) }) : '' }) }
}

/** Furia: 2 Paure; chi fallisce la reazione di Presenza diventa Scosso. */
export function resolveColossusFury(pcs: PC[], combat: Combat, fear: number, request: { segmentId: string; failedIds: string[]; confirmed: boolean; eventId: string }): { pcs?: PC[]; combat?: Combat; fearDelta?: number; note?: string; problem?: string } {
  const segment = combat.adversaries.find((a) => a.id === request.segmentId)
  if (!segment || !colossusOf(combat, segment.id) || !named(segment, FURY) || segment.defeated) return { problem: t('Serve un segmento attivo del colosso con la Furia.') }
  if (request.confirmed !== true || !request.eventId) return { problem: t('Conferma i PG entro Remota e i Tiri Reazione di Presenza.') }
  if (combat.resolvedEventIds?.includes(`fury:${request.eventId}`)) return { problem: t('Azione già risolta.') }
  if (!(fear >= 2)) return { problem: t('Servono 2 Paure.') }
  if (!Array.isArray(request.failedIds) || request.failedIds.some((id) => !pcs.some((p) => p.id === id && !p.dead))) return { problem: t('PG non validi.') }
  const next = pcs.map((p) => request.failedIds.includes(p.id) ? withEffects(p, [{ id: `${SHAKEN}${encodeURIComponent(request.eventId)}`, name: t('Scosso · il prossimo risultato con Speranza elimina la condizione invece di dare Speranza'), source: segment.label, expires: 'manual', conditions: [] }]) : p)
  return { pcs: next, combat: { ...combat, resolvedEventIds: [...combat.resolvedEventIds ?? [], `fury:${request.eventId}`].slice(-200) }, fearDelta: -2, note: t('{label}: Furia (2 Paure){v}', { label: segment.label, v: request.failedIds.length ? t('; Scossi: {v}', { v: request.failedIds.map((id) => pcs.find((p) => p.id === id)?.name).join(', ') }) : t('; nessun PG Scosso') }) }
}
