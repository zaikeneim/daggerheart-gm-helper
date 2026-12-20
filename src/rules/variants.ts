import type { Combat, CombatPace, PaceMode } from '../types.ts'
import type { RollOutcome } from './constants.ts'
import { t } from '../i18n/i18n.ts'

/** Voce delle impostazioni: le varianti non ufficiali sono dichiarate "della casa" */
export interface VariantInfo {
  label: string
  source: 'manuale' | 'casa'
  /** Pagina stampata del Manuale Base, se ufficiale */
  page?: number
  hint: string
}

export const PACE_MODES: Record<PaceMode, VariantInfo> = {
  spotlight: {
    label: t('Riflettori (regola base)'),
    source: 'manuale',
    page: 89,
    hint: t('Nessun turno: i riflettori passano seguendo la storia; il GM agisce dopo un tiro con Paura, un fallimento o spendendo Paura.'),
  },
  tokens: {
    label: t('Azioni dei protagonisti (gettoni azione)'),
    source: 'manuale',
    page: 89,
    hint: t('Ogni PG ha un numero di gettoni (consigliati 3) e ne spende uno per ogni tiro azione o azione importante. Quando tutti li hanno finiti, si ricaricano.'),
  },
  popcorn: {
    label: t('Iniziativa a catena'),
    source: 'casa',
    hint: t('Chi ha appena agito sceglie chi agisce dopo, anche il GM. Ognuno agisce una volta per giro; l\'ultimo a muoversi apre il giro seguente.'),
  },
  alternating: {
    label: t('Iniziativa alternata PG–GM'),
    source: 'casa',
    hint: t('Dopo ogni azione di un PG tocca al GM, poi di nuovo ai PG. I PG scelgono tra loro chi va, senza ripetersi finché non hanno agito tutti.'),
  },
  fixed: {
    label: t('Ordine fisso'),
    source: 'casa',
    hint: t('Un ordine stabilito a inizio scontro (di base per Agilità) con il turno del GM inserito dove vuoi. Si ripete a ogni giro.'),
  },
}

export const GM_SLOT = 'gm'

/** Nell'ordine fisso il GM può avere più turni: "gm", "gm-2", … */
export function isGmSlot(id: string): boolean {
  return id === GM_SLOT || id.startsWith(`${GM_SLOT}-`)
}

/** Caselle da 2,5 cm della regola opzionale "Distanze precise" */
export const RANGE_SQUARES: Record<string, string> = {
  Melee: t('1 casella'),
  'Very Close': t('3 caselle'),
  Close: t('6 caselle'),
  Far: t('12 caselle'),
  'Very Far': t('13+ caselle'),
}

export function rangeWithGrid(label: string, en: string, grid: boolean | undefined): string {
  const squares = RANGE_SQUARES[en]
  return grid && squares ? `${label} (${squares})` : label
}

// --- Ritmo dello scontro ------------------------------------------------------

export interface PaceParticipant {
  id: string
  name: string
  agility: number
}

export function newPace(mode: PaceMode, pcs: PaceParticipant[], tokensPerPc = 3): CombatPace {
  const byAgility = [...pcs].sort((a, b) => b.agility - a.agility).map((p) => p.id)
  return {
    mode,
    round: 1,
    acted: [],
    tokens: Object.fromEntries(pcs.map((p) => [p.id, tokensPerPc])),
    tokensPerPc,
    order: mode === 'fixed' ? [...byAgility, GM_SLOT] : [],
    current: 0,
    nextSide: 'pc',
  }
}

/** Il PG spende un gettone azione; quando nessuno ne ha più, tutti si ricaricano */
export function spendToken(pace: CombatPace, pcId: string): CombatPace {
  const left = pace.tokens[pcId] ?? 0
  if (left <= 0) return pace
  const tokens = { ...pace.tokens, [pcId]: left - 1 }
  if (Object.values(tokens).every((n) => n <= 0)) {
    return { ...pace, round: pace.round + 1, tokens: Object.fromEntries(Object.keys(tokens).map((id) => [id, pace.tokensPerPc])) }
  }
  return { ...pace, tokens }
}

/**
 * Segna chi ha agito. A catena: tutti (GM compreso) una volta per giro. Alternata: il GM
 * agisce tra un PG e l'altro e il giro si chiude quando hanno agito tutti i PG.
 */
export function markActed(pace: CombatPace, id: string, pcIds: string[]): CombatPace {
  if (pace.mode === 'alternating') {
    if (id === GM_SLOT) return { ...pace, nextSide: 'pc' }
    if (pace.acted.includes(id)) return pace
    const acted = [...pace.acted, id]
    const done = pcIds.every((p) => acted.includes(p))
    return { ...pace, acted: done ? [] : acted, round: done ? pace.round + 1 : pace.round, nextSide: 'gm' }
  }
  if (pace.acted.includes(id)) return pace
  const acted = [...pace.acted, id]
  const everyone = [...pcIds, GM_SLOT]
  if (everyone.every((p) => acted.includes(p))) return { ...pace, acted: [], round: pace.round + 1 }
  return { ...pace, acted }
}

export function advanceFixed(pace: CombatPace, step: 1 | -1 = 1): CombatPace {
  const n = pace.order.length
  if (n === 0) return pace
  const raw = pace.current + step
  if (raw >= n) return { ...pace, current: 0, round: pace.round + 1 }
  if (raw < 0) return { ...pace, current: n - 1, round: Math.max(1, pace.round - 1) }
  return { ...pace, current: raw }
}

export function moveInOrder(pace: CombatPace, index: number, step: 1 | -1): CombatPace {
  const to = index + step
  if (to < 0 || to >= pace.order.length) return pace
  const order = [...pace.order]
  ;[order[index], order[to]] = [order[to], order[index]]
  const current = pace.current === index ? to : pace.current === to ? index : pace.current
  return { ...pace, order, current }
}

/** Nuovi PG aggiunti a scontro iniziato: gettoni pieni e un posto in coda all'ordine */
export function syncPace(pace: CombatPace, pcIds: string[]): CombatPace {
  const tokens = Object.fromEntries(pcIds.map((id) => [id, pace.tokens[id] ?? pace.tokensPerPc]))
  const order = pace.mode === 'fixed' ? [...pace.order.filter((id) => isGmSlot(id) || pcIds.includes(id)), ...pcIds.filter((id) => !pace.order.includes(id))] : pace.order
  return { ...pace, tokens, order, current: Math.min(pace.current, Math.max(0, order.length - 1)) }
}

export function paceOf(combat: Combat | null): CombatPace | null {
  return combat?.pace ?? null
}

// --- Progetti e tiri del fato --------------------------------------------------

/** Variante del manuale (p. 183): il progetto avanza sempre, anche fallendo */
export const GUARANTEED_PROJECT_TICKS: Record<RollOutcome, number> = {
  crit: 4,
  successHope: 3,
  successFear: 2,
  failHope: 1,
  failFear: 1,
}

export interface FateRoll {
  die: 'hope' | 'fear'
  value: number
  /** Esito rispetto a una soglia dichiarata prima del tiro ("con 4 o meno…") */
  hit?: boolean
}

export function rollFate(die: 'hope' | 'fear', atMost?: number, rng: () => number = Math.random): FateRoll {
  const value = Math.floor(rng() * 12) + 1
  return atMost === undefined ? { die, value } : { die, value, hit: value <= atMost }
}

/** Preimpostazione del respiro sott'acqua (p. 170) */
export const UNDERWATER_COUNTDOWN = {
  name: t('Fiato sott\'acqua'),
  start: 3,
  trigger: t('Finito il fiato: chi è sott\'acqua segna 1 Stress a ogni azione'),
}
