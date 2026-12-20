import type { PC } from '../types.ts'
import { hfOf } from './hopeFear.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Preparazione delle trasformazioni Hope & Fear per un singolo tiro, comune al pannello dadi e ai tiri cooperativi.
 * - azione: tiro azione del partecipante (anche entrambi i tiri del Combinato);
 * - reazione: tiro di reazione (per esempio i partecipanti del Tiro di Gruppo);
 * - aiuto: dado Aiuto, che non è un tiro azione né una reazione e non riceve nulla.
 */
export type TransformationRollKind = 'action' | 'reaction' | 'help'

export interface TransformationRollOptions {
  /** Il tiro è un attacco (Forma di Lupo: +1d10 al tiro e al danno) */
  attack?: boolean
  /** Nutrirsi: un gettone per un Dado Paura d20, solo prima di un tiro azione */
  feed?: boolean
  /** Stress che il personaggio segnerà prima del tiro (es. Esperienze): se arriva all'ultimo, la Forma di Lupo finisce prima */
  stressBeforeRoll?: number
}

export interface TransformationRoll {
  /** Semidio, Benedetto: +1 ai tiri azione e alle reazioni */
  modifier: number
  /** Vampiro senza gettoni: svantaggio ai tiri azione e alle reazioni */
  disadvantage: number
  fearSides: 12 | 20
  /** Un gettone Nutrirsi da consumare con il tiro */
  feed: boolean
  /** Dadi aggiunti al tiro (Forma di Lupo in attacco) */
  rollDice: string
  /** Aggiunte al danno dell'attacco: Benedetto «1», Forma di Lupo «1d10» */
  damageExtras: string[]
  notes: string[]
  problem?: string
}

const NONE: TransformationRoll = { modifier: 0, disadvantage: 0, fearSides: 12, feed: false, rollDice: '', damageExtras: [], notes: [] }

export function transformationRoll(pc: PC, kind: TransformationRollKind, options: TransformationRollOptions = {}): TransformationRoll {
  const hf = hfOf(pc)
  const vampire = hf.transformation === 'vampire', tokens = vampire && Number.isSafeInteger(hf.feedTokens) ? hf.feedTokens : 0
  if (options.feed && (kind !== 'action' || !vampire || tokens < 1)) return { ...NONE, problem: t('{name}: Nutrirsi trasforma il Dado Paura solo prima di un tiro azione, con almeno un gettone.', { name: pc.name }) }
  if (kind === 'help') return NONE
  const demigod = hf.transformation === 'demigod'
  const starved = vampire && tokens === 0
  const stressBefore = Math.max(0, options.stressBeforeRoll ?? 0)
  // L'ultimo Stress segnato prima del tiro scatena Furia Ululante: la forma termina e il d10 non si aggiunge
  const wolf = !!hf.wolfForm && (!stressBefore || pc.stressMarked + stressBefore < pc.stressMax)
  const wolfAttack = wolf && !!options.attack
  const notes = [
    demigod && t('{name}: Semidio +1', { name: pc.name }),
    wolfAttack && t('{name}: Forma di Lupo +1d10 all’attacco e al danno', { name: pc.name }),
    starved && t('{name}: Vampiro senza gettoni, svantaggio', { name: pc.name }),
    options.feed && t('{name}: Nutrirsi, Dado Paura d20 (1 gettone)', { name: pc.name }),
  ].filter((n): n is string => !!n)
  return {
    modifier: demigod ? 1 : 0,
    disadvantage: starved ? 1 : 0,
    fearSides: options.feed ? 20 : 12,
    feed: !!options.feed,
    rollDice: wolfAttack ? '1d10' : '',
    damageExtras: [demigod ? '1' : '', wolf ? '1d10' : ''].filter(Boolean),
    notes,
  }
}

/** Fardello della Divinità: un tiro fallito, non un critico, del Semidio che ha tirato. */
export function demigodBurdenDue(pc: PC, roll: { crit: boolean; success?: boolean }): boolean {
  return hfOf(pc).transformation === 'demigod' && !roll.crit && roll.success === false
}
