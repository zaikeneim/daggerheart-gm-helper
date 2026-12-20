/**
 * Forma Bestiale del Druido. Le forme arrivano dal manuale importato (restano nel browser);
 * qui ci sono solo le regole: quali forme sono disponibili, il costo, i valori della forma in corso
 * (anche Bestia Leggendaria/Mitica e Ibrido) e l'attacco con la Competenza.
 */
import type { ActiveBeastform, Beastform, BeastformAttack, PC, Tier, TraitKey } from '../types.ts'
import { tierOfLevel } from './constants.ts'
import { rangeLabel, traitLabel } from '../i18n/labels.ts'
import { withProficiency } from './dice.ts'
import { hasClass } from './classAccess.ts'
import { t } from '../i18n/i18n.ts'

export const isDruid = (pc: Pick<PC, 'classId' | 'multiclass'>) => hasClass(pc, 'druid')

/** Bestia Leggendaria (rango 3) e Mitica (rango 4): bonus sulla forma di partenza */
export const EVOLVED_RULES: Record<3 | 4, { fromTiers: Tier[]; damage: number; trait: number; evasion: number; dieSteps: number }> = {
  3: { fromTiers: [1], damage: 6, trait: 1, evasion: 2, dieSteps: 0 },
  4: { fromTiers: [1, 2], damage: 9, trait: 2, evasion: 3, dieSteps: 1 },
}

/** Ibrido Leggendario (3) e Mitico (4): Stress in più, quante forme unire, quanti vantaggi e privilegi */
export const HYBRID_RULES: Record<3 | 4, { extraStress: number; forms: number; maxTier: Tier; advantages: number; features: number }> = {
  3: { extraStress: 1, forms: 2, maxTier: 2, advantages: 4, features: 2 },
  4: { extraStress: 2, forms: 3, maxTier: 3, advantages: 5, features: 3 },
}

/** Forme disponibili per il rango del PG (rango della forma ≤ rango del personaggio) */
export function availableForms(forms: Beastform[], pc: Pick<PC, 'level'>): Beastform[] {
  const tier = tierOfLevel(pc.level)
  return forms.filter((f) => f.tier <= tier).sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'it'))
}

const DICE = [4, 6, 8, 10, 12, 20]

/** Dado aumentato di `steps` taglie: d6 → d8 */
export function stepDie(damage: string, steps: number): string {
  if (!steps) return damage
  return damage.replace(/d(\d+)/, (m, sides: string) => {
    const i = DICE.indexOf(Number(sides))
    return i < 0 ? m : `d${DICE[Math.min(DICE.length - 1, i + steps)]}`
  })
}

/** Aggiunge un bonus fisso ai danni: «d8+2» + 6 → «d8+8» */
export function addDamageBonus(damage: string, bonus: number): string {
  if (!bonus) return damage
  const m = /^(.*?d\d+)\s*(?:([+\-−])\s*(\d+))?$/.exec(damage.trim())
  if (!m) return `${damage}+${bonus}`
  const current = m[3] ? Number(m[3]) * (m[2] === '+' ? 1 : -1) : 0
  const total = current + bonus
  return total ? `${m[1]}${total > 0 ? '+' : '−'}${Math.abs(total)}` : m[1]
}

/** Bonus o penalità alle soglie scritti nei privilegi (italiano e inglese) */
export function thresholdBonus(features: { text: string }[]): number {
  let total = 0
  for (const f of features) {
    const t = f.text
    const bonus = /\+(\d+) (?:a tutte le soglie|alle soglie)|bonus \+(\d+) (?:a tutte le |alle )soglie|\+(\d+) bonus to (?:all )?(?:your )?damage thresholds/i.exec(t)
    const penalty = /penalit[àa] [−-](\d+) alle soglie|[−-](\d+) penalty to (?:your )?damage thresholds/i.exec(t)
    if (bonus) total += Number(bonus[1] ?? bonus[2] ?? bonus[3])
    if (penalty) total -= Number(penalty[1] ?? penalty[2])
  }
  return total
}

/** La forma termina con un danno Maggiore o superiore */
export function isFragile(features: { name: string; text: string }[]): boolean {
  return features.some((f) => /(?:Maggiore|Major)\b.{0,40}(?:abbandon|drop out)/i.test(f.text))
}

export interface BeastformChoice {
  form: Beastform
  /** Bestia Leggendaria/Mitica: la forma di partenza */
  base?: Beastform
  /** Ibrido: le forme unite, i vantaggi e i privilegi scelti */
  parts?: Beastform[]
  advantages?: string[]
  features?: string[]
  /** Evoluzione: 3 Speranza invece di 1 Stress, +1 a questo tratto */
  evolution?: TraitKey
}

/** Costo per entrare nella forma: Stress (anche quelli dell'Ibrido) e Speranza con Evoluzione */
export function enterCost(choice: Pick<BeastformChoice, 'form' | 'evolution'>): { stress: number; hope: number } {
  const extra = choice.form.kind === 'hybrid' && (choice.form.tier === 3 || choice.form.tier === 4) ? HYBRID_RULES[choice.form.tier].extraStress : 0
  return choice.evolution ? { stress: extra, hope: 3 } : { stress: 1 + extra, hope: 0 }
}

/** Che cosa manca per poter scegliere (testo per il GM), o null se la scelta è completa */
export function choiceProblem(choice: BeastformChoice): string | null {
  const { form } = choice
  if (form.kind === 'evolved') {
    const rules = EVOLVED_RULES[form.tier as 3 | 4]
    if (!choice.base) return t('Scegli la forma da potenziare.')
    if (rules && !rules.fromTiers.includes(choice.base.tier)) return t('La forma da potenziare dev’essere di rango {v}.', { v: rules.fromTiers.join(' o ') })
  }
  if (form.kind === 'hybrid') {
    const rules = HYBRID_RULES[form.tier as 3 | 4]
    if (!rules) return null
    const parts = choice.parts ?? []
    if (parts.length !== rules.forms) return t('Scegli {forms} forme da unire (rango 1–{maxTier}).', { forms: rules.forms, maxTier: rules.maxTier })
    if ((choice.advantages ?? []).length !== rules.advantages) return t('Scegli {advantages} vantaggi.', { advantages: rules.advantages })
    if ((choice.features ?? []).length !== rules.features) return t('Scegli {features} privilegi.', { features: rules.features })
  }
  return null
}

/** Valori della forma in corso, pronti da salvare sul PG */
export function buildActiveBeastform(choice: BeastformChoice, now = Date.now()): ActiveBeastform {
  const { form } = choice
  let name = form.name
  let trait = form.trait
  let traitBonus = form.traitBonus
  let evasion = form.evasion
  let attack: BeastformAttack | null = form.attack
  let damageBonus = 0
  let advantages = form.advantages
  let features = form.features
  const formIds = [form.id]

  if (form.kind === 'evolved' && choice.base) {
    const rules = EVOLVED_RULES[form.tier as 3 | 4] ?? EVOLVED_RULES[3]
    const base = choice.base
    name = `${form.name}: ${base.name}`
    trait = base.trait
    traitBonus = base.traitBonus + rules.trait
    evasion = base.evasion + rules.evasion
    attack = base.attack ? { ...base.attack, damage: stepDie(base.attack.damage, rules.dieSteps) } : null
    damageBonus = rules.damage
    advantages = base.advantages
    features = base.features
    formIds.push(base.id)
  } else if (form.kind === 'hybrid') {
    const parts = choice.parts ?? []
    name = parts.length ? `${form.name} (${parts.map((p) => p.name).join(' + ')})` : form.name
    const allFeatures = parts.flatMap((p) => p.features)
    advantages = choice.advantages ?? []
    features = (choice.features ?? []).map((n) => allFeatures.find((f) => f.name === n)).filter((f): f is { name: string; text: string } => !!f)
    formIds.push(...parts.map((p) => p.id))
  }

  const traitBonuses: Partial<Record<TraitKey, number>> = {}
  if (trait && traitBonus) traitBonuses[trait] = traitBonus
  if (choice.evolution) traitBonuses[choice.evolution] = (traitBonuses[choice.evolution] ?? 0) + 1

  return {
    name,
    formIds,
    tier: form.tier,
    kind: form.kind,
    traitBonuses,
    evasion,
    attack,
    damageBonus,
    thresholds: thresholdBonus(features),
    advantages,
    features,
    fragile: isFragile(features),
    ...(choice.evolution ? { evolution: choice.evolution } : {}),
    since: now,
  }
}

/** Attacco nella forma: tratto della forma, dadi con la Competenza del PG, bonus fisso */
export function beastformAttack(pc: Pick<PC, 'proficiency'>, active: ActiveBeastform, traits: Record<TraitKey, number>, proficiency = pc.proficiency): { trait: TraitKey; modifier: number; damage: string; range: string; damageType: 'phy' | 'mag' } | null {
  const a = active.attack
  if (!a) return null
  return { trait: a.trait, modifier: traits[a.trait], damage: addDamageBonus(withProficiency(a.damage, proficiency), active.damageBonus), range: a.range, damageType: a.damageType }
}

/** Riga breve dei bonus della forma: «Agilità +1 · Evasione +2» */
export function beastformSummary(active: Pick<ActiveBeastform, 'traitBonuses' | 'evasion' | 'thresholds'>): string {
  const parts = Object.entries(active.traitBonuses).map(([k, v]) => `${traitLabel(k as TraitKey)} ${v! >= 0 ? '+' : ''}${v}`)
  if (active.evasion) parts.push(t('Evasione {value}', { value: `${active.evasion >= 0 ? '+' : ''}${active.evasion}` }))
  if (active.thresholds) parts.push(t('Soglie {value}', { value: `${active.thresholds >= 0 ? '+' : ''}${active.thresholds}` }))
  return parts.join(' · ')
}

/** Riga dei valori di una forma del compendio */
export function formLine(f: Beastform): string {
  const parts = [f.trait ? `${traitLabel(f.trait)} +${f.traitBonus}` : '', f.evasion ? t('Evasione +{evasion}', { evasion: f.evasion }) : '']
  if (f.attack) parts.push(`${rangeLabel(f.attack.range)}, ${traitLabel(f.attack.trait)}, ${f.attack.damage} ${f.attack.damageType === 'mag' ? t('magico') : t('fisico')}`)
  return parts.filter(Boolean).join(' · ')
}
