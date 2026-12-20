import type { Condition, EffectExpiry, PC, PcEffect, PcEvent, PcResource } from '../types.ts'
import { classEvent, isUnstoppable } from './classState.ts'
import { refreshCardUsage } from './cardUsageRules.ts'
import { dreadStateEvent } from './dreadStates.ts'
import { resourcesOf } from './pcCosts.ts'
import { clearArmorCostEvents } from './armorCostEvents.ts'
import { t } from '../i18n/i18n.ts'
export { resourcesOf, spendPcCosts } from './pcCosts.ts'

export const EXPIRY_LABEL: Record<EffectExpiry, string> = { manual: t('Finché lo rimuove il GM'), scene: t('Fine scena'), shortRest: t('Prossimo riposo'), longRest: t('Prossimo riposo lungo'), session: t('Fine sessione'), action: t('Prossimo tiro azione'), attack: t('Prossimo tiro attacco'), hit: t('Prossimo attacco che colpisce o riposo'), rollFear: t('Prossimo tiro con Paura') }
export const REFRESH_LABEL: Record<PcResource['refresh'], string> = { manual: t('Manuale'), scene: t('Nuova scena'), rest: t('Ogni riposo'), longRest: t('Riposo lungo'), session: t('Nuova sessione') }
export const effectsOf = (pc: Pick<PC, 'effects'>): PcEffect[] => Array.isArray(pc.effects) ? pc.effects : []

/** Le fonti restano indipendenti: recuperare Stress non cancella una maledizione o una nota. */
export function conditionSources(pc: PC): { condition: Condition; source: string }[] {
  const out = pc.conditions.map((condition) => ({ condition, source: 'Annotazione manuale' }))
  if (pc.classState?.cloaked) out.push({ condition: 'hidden', source: 'Ammantato (Fuorilegge)' })
  if (pc.stressMax > 0 && pc.stressMarked >= pc.stressMax) out.push({ condition: 'vulnerable', source: 'Stress pieno' })
  if (pc.hf?.curse === 'petrified') out.push({ condition: 'restrained', source: 'Maledizione Pietrificante' }, { condition: 'vulnerable', source: 'Maledizione Pietrificante' })
  for (const effect of effectsOf(pc)) for (const condition of effect.conditions) out.push({ condition, source: effect.name })
  return out
}
export function conditionsOf(pc: PC): Condition[] {
  return [...new Set(conditionSources(pc).map((s) => s.condition))].filter((c) => !isUnstoppable(pc) || (c !== 'restrained' && c !== 'vulnerable'))
}

export function expiresOn(expiry: EffectExpiry, event: PcEvent): boolean {
  return expiry !== 'manual' && (expiry === event || (event === 'longRest' && expiry === 'shortRest') || ((event === 'shortRest' || event === 'longRest') && expiry === 'hit'))
}
export function applyPcEvent(pc: PC, event: PcEvent): PC {
  pc = clearArmorCostEvents(pc, event)
  const effects = effectsOf(pc).filter((e) => !expiresOn(e.expires, event))
  const resources = resourcesOf(pc).map((r) => {
    const refresh = r.refresh === event || (r.refresh === 'rest' && (event === 'shortRest' || event === 'longRest'))
    return refresh ? { ...r, current: r.max } : r
  })
  return dreadStateEvent(classEvent({ ...pc, ...(event === 'session' && pc.hf?.lunarPhase ? { hf: { ...pc.hf, lunarPhase: null } } : {}), domainCards: pc.domainCards.map((d) => refreshCardUsage(d, event)), ...(pc.effects ? { effects } : {}), ...(pc.resources ? { resources } : {}) }, event), event)
}

export function withEffects(pc: PC, effects: PcEffect[]): PC {
  const ids = new Set(effects.map((e) => e.id))
  return { ...pc, effects: [...effectsOf(pc).filter((e) => !ids.has(e.id)), ...effects] }
}

/** Import di schede: valori limitati e nessun oggetto di regole eseguibile dal file. */
export function safeEffects(value: unknown): PcEffect[] {
  if (!Array.isArray(value)) return []
  const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(-20, Math.min(20, Math.trunc(v))) : 0
  return value.slice(0, 100).filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string').map((e) => ({
    id: e.id, name: e.name.slice(0, 120), source: typeof e.source === 'string' ? e.source.slice(0, 120) : 'Manuale',
    ...(typeof e.cardId === 'string' ? { cardId: e.cardId.slice(0, 160) } : {}),
    expires: Object.hasOwn(EXPIRY_LABEL, e.expires) ? e.expires : 'manual',
    conditions: Array.isArray(e.conditions) ? e.conditions.filter((c: unknown) => ['hidden', 'restrained', 'vulnerable'].includes(String(c))) : [],
    ...(Number.isSafeInteger(e.restMoves) && e.restMoves > 0 ? { restMoves: Math.min(4, e.restMoves) } : {}),
    modifiers: e.modifiers ? { proficiency: number(e.modifiers.proficiency), evasion: number(e.modifiers.evasion), armorScore: number(e.modifiers.armorScore), major: number(e.modifiers.major), severe: number(e.modifiers.severe), attack: number(e.modifiers.attack), damage: number(e.modifiers.damage), traits: Object.fromEntries(['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'].map((k) => [k, number(e.modifiers.traits?.[k])])) } : undefined,
  }))
}
export function safeResources(value: unknown): PcResource[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 100).filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string').map((r) => {
    const max = Number.isFinite(r.max) ? Math.max(0, Math.min(100, Math.trunc(r.max))) : 0
    return { id: r.id, name: r.name.slice(0, 120), source: typeof r.source === 'string' ? r.source.slice(0, 120) : 'Manuale', max, current: Number.isFinite(r.current) ? Math.max(0, Math.min(max, Math.trunc(r.current))) : 0, refresh: Object.hasOwn(REFRESH_LABEL, r.refresh) ? r.refresh : 'manual' }
  })
}
