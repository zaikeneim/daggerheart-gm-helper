import type { CardUsageRule, PcDomainCard, PcEvent } from '../types.ts'

export function safeCardUsage(raw: unknown): CardUsageRule | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const x = raw as Partial<CardUsageRule>
  const bounded = (v: unknown, max: number) => typeof v === 'number' && Number.isSafeInteger(v) ? Math.max(0, Math.min(max, v)) : 0
  const max = Math.max(1, bounded(x.max, 100))
  return { max, used: bounded(x.used, 100), refresh: ['manual', 'scene', 'rest', 'longRest', 'session'].includes(String(x.refresh)) ? x.refresh! : 'manual', hopeCost: bounded(x.hopeCost, 12), stressCost: bounded(x.stressCost, 12), armorCost: bounded(x.armorCost, 12) }
}
export function refreshCardUsage(card: PcDomainCard, event: PcEvent): PcDomainCard {
  const u = card.usage
  const refresh = u && (u.refresh === event || (u.refresh === 'rest' && (event === 'shortRest' || event === 'longRest')))
  return refresh ? { ...card, exhausted: false, usage: { ...u, used: 0 } } : card
}
