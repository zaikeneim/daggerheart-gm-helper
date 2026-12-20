import type { RollOutcome } from './constants.ts'

export type Rng = () => number

export function rollDie(sides: number, rng: Rng = Math.random): number {
  return Math.floor(rng() * sides) + 1
}

export interface DiceTerm {
  count: number
  sides: number
}

export interface DiceExpr {
  dice: DiceTerm[]
  modifier: number
}

/** Interpreta espressioni come "2d8+3", "d20", "1d4+2d6-1", "7". */
export function parseDice(expr: string): DiceExpr | null {
  const clean = expr.replace(/\s+/g, '').replace(/[−–]/g, '-').toLowerCase()
  if (!clean) return null
  const terms = clean.match(/[+-]?[^+-]+/g)
  if (!terms) return null
  const out: DiceExpr = { dice: [], modifier: 0 }
  for (const term of terms) {
    const sign = term.startsWith('-') ? -1 : 1
    const body = term.replace(/^[+-]/, '')
    const d = body.match(/^(\d*)d(\d+)$/)
    if (d) {
      const count = d[1] ? parseInt(d[1], 10) : 1
      const sides = parseInt(d[2], 10)
      if (sides < 1 || count < 1) return null
      out.dice.push({ count: count * sign, sides })
    } else if (/^\d+$/.test(body)) {
      out.modifier += sign * parseInt(body, 10)
    } else {
      return null
    }
  }
  return out
}

export interface DamageRoll {
  expr: string
  rolls: number[]
  bonusFromCrit: number
  modifier: number
  total: number
}

/**
 * Tiro di danno. Con critico si parte dal massimo possibile dei dadi e si
 * aggiunge un tiro normale (regola dei critici di PG e avversari).
 */
export function rollDamage(expr: string, crit = false, rng: Rng = Math.random): DamageRoll | null {
  const parsed = parseDice(expr)
  if (!parsed) return null
  const rolls: number[] = []
  let sum = 0
  let max = 0
  for (const term of parsed.dice) {
    const sign = Math.sign(term.count)
    for (let i = 0; i < Math.abs(term.count); i++) {
      const r = rollDie(term.sides, rng)
      rolls.push(r * sign)
      sum += r * sign
      max += term.sides * sign
    }
  }
  const bonusFromCrit = crit ? max : 0
  return { expr, rolls, bonusFromCrit, modifier: parsed.modifier, total: Math.max(0, sum + bonusFromCrit + parsed.modifier) }
}

/** Sostituisce il numero di dadi con la Competenza: "d8+2" + Competenza 3 -> "3d8+2" */
export function withProficiency(weaponDice: string, proficiency: number): string {
  return weaponDice.replace(/^(\d*)d(\d+)/, (_m, _n: string, sides: string) => `${proficiency}d${sides}`)
}

export interface DualityInput {
  modifier: number
  /** Fonti di vantaggio (es. Aiutare un alleato conta come una) */
  advantage: number
  /** Fonti di svantaggio */
  disadvantage: number
  difficulty?: number
  /** Dadi extra da sommare (es. Rally Die) */
  extraDice?: string
  /** Facce del Dado Paura (Vampiro di Hope & Fear: d20) */
  fearDie?: number
  /** Eccezioni esplicite, per esempio Raccogliere la Sfida. Assente = d12. */
  hopeDie?: 12 | 20
  /**
   * Dadi tirati al tavolo: si usano questi valori invece di tirare. `advantageDie` è il d6 tenuto
   * (vantaggio) o sottratto (svantaggio); `extra` la somma dei dadi extra.
   */
  table?: { hope: number; fear: number; advantageDie?: number; extra?: number }
}

export interface DualityResult {
  /** Conserva le eccezioni per rilanciare gli stessi dadi, non sempre d12. */
  hopeSides?: 12 | 20
  fearSides?: number
  hope: number
  fear: number
  advantageDice: number[]
  advantageApplied: number
  extra: number
  modifier: number
  total: number
  difficulty?: number
  withHope: boolean
  crit: boolean
  success?: boolean
  outcome?: RollOutcome
}

/**
 * Tiro d'azione con i Dadi della Dualità (2d12).
 * Vantaggio e svantaggio si annullano uno a uno; con più vantaggi si tira un d6
 * per fonte e si tiene il più alto; lo svantaggio sottrae un solo d6.
 */
export function rollDuality(input: DualityInput, rng: Rng = Math.random): DualityResult {
  const t = input.table
  const hope = t ? t.hope : rollDie(input.hopeDie ?? 12, rng)
  const fear = t ? t.fear : rollDie(input.fearDie ?? 12, rng)
  const net = input.advantage - input.disadvantage
  const advantageDice: number[] = []
  let advantageApplied = 0
  if (t && net !== 0) {
    const d6 = t.advantageDie ?? 0
    advantageDice.push(d6)
    advantageApplied = net > 0 ? d6 : -d6
  } else if (net > 0) {
    for (let i = 0; i < net; i++) advantageDice.push(rollDie(6, rng))
    advantageApplied = Math.max(...advantageDice)
  } else if (net < 0) {
    advantageDice.push(rollDie(6, rng))
    advantageApplied = -advantageDice[0]
  }
  const extra = t ? (t.extra ?? 0) : input.extraDice ? (rollDamage(input.extraDice, false, rng)?.total ?? 0) : 0
  const total = hope + fear + advantageApplied + extra + input.modifier
  const crit = hope === fear
  const withHope = crit || hope > fear
  const result: DualityResult = {
    ...(input.hopeDie && input.hopeDie !== 12 ? { hopeSides: input.hopeDie } : {}),
    ...(input.fearDie && input.fearDie !== 12 ? { fearSides: input.fearDie } : {}),
    hope,
    fear,
    advantageDice,
    advantageApplied,
    extra,
    modifier: input.modifier,
    total,
    difficulty: input.difficulty,
    withHope,
    crit,
  }
  if (input.difficulty !== undefined) {
    const success = crit || total >= input.difficulty
    result.success = success
    result.outcome = outcomeOf(success, withHope, crit)
  }
  return result
}

export function outcomeOf(success: boolean, withHope: boolean, crit: boolean): RollOutcome {
  if (crit) return 'crit'
  if (success) return withHope ? 'successHope' : 'successFear'
  return withHope ? 'failHope' : 'failFear'
}

export interface D20Input {
  modifier: number
  /** 1 = vantaggio, -1 = svantaggio, 0 = normale */
  advantage: -1 | 0 | 1
  /** Dadi aggiuntivi al modificatore (es. "2d4") */
  extraDice?: string
  target?: number
  /** Facce del dado d'attacco (Prosciugato di Hope & Fear: d12) */
  die?: number
}

export interface D20Result {
  rolls: number[]
  kept: number
  extra: number
  modifier: number
  total: number
  crit: boolean
  target?: number
  success?: boolean
}

/** Tiro del GM: d20 (+ un d20 extra per vantaggio/svantaggio). Un 20 naturale è critico e riesce sempre (col d12 non può esserci). */
export function rollD20(input: D20Input, rng: Rng = Math.random): D20Result {
  const sides = input.die ?? 20
  const rolls = [rollDie(sides, rng)]
  if (input.advantage !== 0) rolls.push(rollDie(sides, rng))
  const kept = input.advantage > 0 ? Math.max(...rolls) : input.advantage < 0 ? Math.min(...rolls) : rolls[0]
  const extra = input.extraDice ? (rollDamage(input.extraDice, false, rng)?.total ?? 0) : 0
  const total = kept + extra + input.modifier
  const crit = kept === 20
  const result: D20Result = { rolls, kept, extra, modifier: input.modifier, total, crit, target: input.target }
  if (input.target !== undefined) result.success = crit || total >= input.target
  return result
}

export function formatModifier(n: number): string {
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`
}
