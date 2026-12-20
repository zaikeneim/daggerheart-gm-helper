import { t } from '../i18n/i18n.ts'
export type Severity = 'none' | 'minor' | 'major' | 'severe' | 'massive'

export const SEVERITY_HP: Record<Severity, number> = { none: 0, minor: 1, major: 2, severe: 3, massive: 4 }

export const SEVERITY_LABEL: Record<Severity, string> = {
  none: t('Nessun danno'),
  minor: t('Minore'),
  major: t('Maggiore'),
  severe: t('Grave'),
  massive: t('Massiccio'),
}

const ORDER: Severity[] = ['none', 'minor', 'major', 'severe', 'massive']

export type Resistance = 'none' | 'resistant' | 'immune'

export interface DamageInput {
  amount: number
  /** null = soglia assente (es. Seguaci: qualsiasi danno li abbatte) */
  major: number | null
  severe: number | null
  resistance?: Resistance
  /** Regola opzionale: danno >= doppio della soglia Grave segna 4 PF */
  massiveRule?: boolean
  /** Il PG segna uno Slot Armatura (una sola volta per attacco) */
  useArmor?: boolean
  /** Danno diretto: l'armatura non può ridurlo */
  direct?: boolean
  /** Riduzione di gravità prima dell'armatura (es. Inarrestabile contro danni fisici). */
  severityReduction?: number
}

export interface DamageResult {
  effectiveDamage: number
  severityBeforeArmor: Severity
  severity: Severity
  hp: number
  armorUsed: boolean
}

export function applyResistance(amount: number, resistance: Resistance = 'none'): number {
  if (resistance === 'immune') return 0
  // niente frazioni: si arrotonda per eccesso
  if (resistance === 'resistant') return Math.ceil(amount / 2)
  return amount
}

export function severityOf(amount: number, major: number | null, severe: number | null, massiveRule = false): Severity {
  if (amount <= 0) return 'none'
  if (severe !== null && massiveRule && amount >= severe * 2) return 'massive'
  if (severe !== null && amount >= severe) return 'severe'
  if (major !== null && amount >= major) return 'major'
  return 'minor'
}

/** Calcola quanti PF segnare: resistenza prima, poi soglie, poi eventuale Slot Armatura. */
export function resolveDamage(input: DamageInput): DamageResult {
  const effectiveDamage = applyResistance(input.amount, input.resistance)
  const initial = severityOf(effectiveDamage, input.major, input.severe, input.massiveRule)
  const reduction = Number.isFinite(input.severityReduction) ? Math.max(0, Math.trunc(input.severityReduction!)) : 0
  const before = ORDER[Math.max(0, ORDER.indexOf(initial) - reduction)]
  const canUseArmor = !!input.useArmor && !input.direct && before !== 'none'
  const severity = canUseArmor ? ORDER[ORDER.indexOf(before) - 1] : before
  return {
    effectiveDamage,
    severityBeforeArmor: before,
    severity,
    hp: SEVERITY_HP[severity],
    armorUsed: canUseArmor,
  }
}

export interface TrackState {
  marked: number
  max: number
}

/**
 * Segna Stress: se gli slot sono pieni l'eccedenza diventa 1 PF
 * (indipendentemente da quanto Stress eccede).
 */
export function markStress(stress: TrackState, amount: number): { stressMarked: number; hpOverflow: number } {
  const free = stress.max - stress.marked
  if (amount <= free) return { stressMarked: stress.marked + amount, hpOverflow: 0 }
  return { stressMarked: stress.max, hpOverflow: 1 }
}

/** Seguaci: per ogni X danni ne cade uno aggiuntivo entro portata. */
export function minionsDefeated(damage: number, threshold: number | undefined): number {
  if (damage <= 0) return 0
  if (!threshold || threshold <= 0) return 1
  return 1 + Math.floor(damage / threshold)
}

/** L'Orda usa il danno ridotto quando ha segnato metà o più dei PF (arrotondato per eccesso). */
export function hordeIsWeakened(hpMarked: number, hpMax: number): boolean {
  return hpMarked >= Math.ceil(hpMax / 2)
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}
