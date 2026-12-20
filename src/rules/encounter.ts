import type { AdversaryTemplate, BattleAdjustment, EncounterEntry, Tier } from '../types.ts'
import { ADVERSARY_TYPE_INFO } from './constants.ts'

export const ADJUSTMENTS: { key: BattleAdjustment; label: string; delta: number }[] = [
  { key: 'easier', label: 'Scontro più facile o breve', delta: -1 },
  { key: 'damageBoost', label: '+1d4 (o +2 fisso) ai danni di tutti gli avversari', delta: -2 },
  { key: 'harder', label: 'Scontro più pericoloso o lungo', delta: 2 },
]

export function baseBattlePoints(pcCount: number): number {
  return 3 * pcCount + 2
}

export interface BudgetLine {
  label: string
  delta: number
  auto: boolean
}

export interface EncounterBudget {
  base: number
  lines: BudgetLine[]
  budget: number
  spent: number
  remaining: number
  costs: { templateId: string; count: number; cost: number }[]
}

/** Costo in Punti Battaglia di un gruppo di avversari identici. */
export function entryCost(template: AdversaryTemplate, count: number, pcCount: number): number {
  if (count <= 0) return 0
  if (template.type === 'Minion') {
    // 1 punto per ogni gruppo di Seguaci pari alla dimensione del party
    return Math.ceil(count / Math.max(1, pcCount))
  }
  return ADVERSARY_TYPE_INFO[template.type].cost * count
}

export function computeBudget(
  pcCount: number,
  partyTier: Tier,
  adjustments: BattleAdjustment[],
  entries: EncounterEntry[],
  lookup: (id: string) => AdversaryTemplate | undefined,
): EncounterBudget {
  const base = baseBattlePoints(pcCount)
  const lines: BudgetLine[] = ADJUSTMENTS.filter((a) => adjustments.includes(a.key)).map((a) => ({
    label: a.label,
    delta: a.delta,
    auto: false,
  }))

  const chosen = entries
    .map((e) => ({ entry: e, template: lookup(e.templateId) }))
    .filter((x): x is { entry: EncounterEntry; template: AdversaryTemplate } => !!x.template && x.entry.count > 0)

  const solos = chosen.filter((c) => c.template.type === 'Solo').reduce((n, c) => n + c.entry.count, 0)
  if (solos >= 2) lines.push({ label: 'Due o più Solitari', delta: -2, auto: true })
  if (chosen.some((c) => c.template.tier < partyTier)) lines.push({ label: 'Avversario di tier inferiore', delta: 1, auto: true })
  const heavy = chosen.some((c) => ['Bruiser', 'Horde', 'Leader', 'Solo'].includes(c.template.type))
  if (chosen.length > 0 && !heavy) lines.push({ label: 'Nessun Bruto, Orda, Condottiero o Solitario', delta: 1, auto: true })

  const budget = base + lines.reduce((n, l) => n + l.delta, 0)
  const costs = chosen.map((c) => ({
    templateId: c.template.id,
    count: c.entry.count,
    cost: entryCost(c.template, c.entry.count, pcCount),
  }))
  const spent = costs.reduce((n, c) => n + c.cost, 0)
  return { base, lines, budget, spent, remaining: budget - spent, costs }
}
