import type { Combat, LogEntry, PC } from '../types.ts'
import { ADVERSARY_TYPE_INFO, CONDITIONS } from './constants.ts'
import { conditionsOf } from './effects.ts'

/** Riepilogo di uno scontro, da stampare o tenere come promemoria del GM */
export interface CombatSummary {
  name: string
  startedAt: number
  endedAt: number
  minutes: number
  environment: string | null
  adversaries: { label: string; type: string; hp: string; stress: string; defeated: boolean; conditions: string[] }[]
  defeated: number
  pcs: { name: string; hp: string; stress: string; hope: number; conditions: string[]; dead: boolean }[]
  fearGained: number
  fearSpent: number
  /** Voci del diario dall'inizio dello scontro, dalla più vecchia */
  events: { ts: number; text: string }[]
}

const conditionNames = (list: string[]) => list.map((c) => CONDITIONS.find((x) => x.key === c)?.name ?? c)

/** «Paura +2 → 5 (…)» o «Paura -1 → 3 (…)», scritte da changeFear */
const FEAR_RE = /^Paura ([+-]?\d+)/

export function combatSummary(combat: Combat, pcs: PC[], log: LogEntry[], now: number): CombatSummary {
  // il diario è dal più recente: si prendono le voci dello scontro e si rimettono in ordine
  const during = log.filter((e) => e.ts >= combat.startedAt && e.ts <= now).reverse()
  let fearGained = 0
  let fearSpent = 0
  for (const e of during) {
    const m = e.kind === 'fear' ? FEAR_RE.exec(e.text) : null
    if (!m) continue
    const delta = Number(m[1])
    if (delta > 0) fearGained += delta
    else fearSpent -= delta
  }
  return {
    name: combat.name,
    startedAt: combat.startedAt,
    endedAt: now,
    minutes: Math.max(0, Math.round((now - combat.startedAt) / 60000)),
    environment: combat.environment?.name ?? null,
    adversaries: combat.adversaries.map((a) => ({
      label: a.label,
      type: ADVERSARY_TYPE_INFO[a.template.type]?.name ?? a.template.type,
      hp: `${a.hpMarked}/${a.template.hp}`,
      stress: `${a.stressMarked}/${a.template.stress}`,
      defeated: a.defeated,
      conditions: conditionNames(a.conditions),
    })),
    defeated: combat.adversaries.filter((a) => a.defeated).length,
    pcs: pcs.map((p) => ({
      name: p.name,
      hp: `${p.hpMarked}/${p.hpMax}`,
      stress: `${p.stressMarked}/${p.stressMax}`,
      hope: p.hope,
      conditions: conditionNames(conditionsOf(p)),
      dead: !!p.dead,
    })),
    fearGained,
    fearSpent,
    events: during.filter((e) => e.kind !== 'roll' || /critic/i.test(e.text)).map((e) => ({ ts: e.ts, text: e.text })),
  }
}
