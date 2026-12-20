import type { TraitKey } from '../types.ts'
import type { DualityResult } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export const DREAD_ADVANCED_SPELLS = {
  'dread-withering-bolt': { name: t('Folgore Avvizzente'), level: 1, recall: 1, range: t('Lontana') },
  'dread-horrid-retribution': { name: t('Castigo Orribile'), level: 2, recall: 2, range: t('Ravvicinata dall’alleato; aggressore visibile') },
  'dread-essence-drain': { name: t('Risucchio d’Essenza'), level: 2, recall: 1, range: t('Prossima') },
  'dread-summon-horror': { name: t('Evocare Orrore'), level: 4, recall: 2, range: t('Lontana') },
  'dread-dark-fire': { name: t('Fuoco Oscuro'), level: 6, recall: 2, range: t('Ravvicinata') },
  'dread-fear-jolt': { name: t('Sobbalzo di Paura'), level: 6, recall: 1, range: t('Mischia dopo il teletrasporto') },
  'dread-hungry-wall': { name: t('Muro della Fame'), level: 7, recall: 2, range: t('Due punti entro Lontana') },
  'dread-damnation': { name: t('Dannazione'), level: 9, recall: 2, range: t('Lontana') },
} as const
export type DreadAdvancedMechanic = keyof typeof DREAD_ADVANCED_SPELLS
export interface DreadSpellState {
  pending?: DreadSpellPending
  wall?: { id: string; combatId: string; cardId: string }
}
export interface DreadSpellPending {
  id: string; mechanic: DreadAdvancedMechanic; cardId: string; combatId: string; targetIds: string[]
  roll: DualityResult | null; trait: TraitKey; traitDice: number; paidSignature: string; targetSignature: string; notes: string[]
}
const integer = (value: unknown, min = 0): value is number => Number.isSafeInteger(value) && (value as number) >= min
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const traits = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']
/** I dati pagati non vengono ricostruiti, ritirati o normalizzati dall’importazione. */
export function dreadSpellStateProblem(value: unknown): string | undefined {
  if (!record(value)) return t('Stato degli incantesimi Terrore non valido.')
  if (value.wall !== undefined && (!record(value.wall) || !text(value.wall.id) || !text(value.wall.cardId) || !text(value.wall.combatId))) return t('Muro della Fame salvato non valido.')
  if (value.pending === undefined) return undefined
  const pending = value.pending
  if (!record(pending) || !text(pending.id) || !text(pending.cardId) || !text(pending.combatId) || typeof pending.mechanic !== 'string' || !Object.hasOwn(DREAD_ADVANCED_SPELLS, pending.mechanic) || pending.mechanic === 'dread-fear-jolt' || !Array.isArray(pending.targetIds) || !Array.from(pending.targetIds).every(text) || new Set(pending.targetIds).size !== pending.targetIds.length || !text(pending.paidSignature) || !text(pending.targetSignature) || !Array.isArray(pending.notes) || !Array.from(pending.notes).every((note) => typeof note === 'string') || !traits.includes(pending.trait as string) || !Number.isSafeInteger(pending.traitDice)) return t('Il risultato Terrore già pagato è incompleto: verifica i dati senza tirare nuovamente.')
  if (!['dread-hungry-wall', 'dread-dark-fire'].includes(pending.mechanic) && pending.targetIds.length !== 1 || pending.mechanic === 'dread-dark-fire' && pending.targetIds.length === 0) return t('Bersagli dell’incantesimo pagato non validi.')
  if (['dread-dark-fire', 'dread-summon-horror'].includes(pending.mechanic) && (!integer(pending.traitDice, 1) || pending.traitDice > 100)) return t('Numero di dadi del Tratto salvato non valido.')
  if (pending.mechanic === 'dread-dark-fire') return pending.roll === null ? undefined : t('Fuoco Oscuro non conserva un Tiro Incantesimo del possessore.')
  const roll = pending.roll
  if (!record(roll) || !integer(roll.hope, 1) || roll.hope > 12 || !integer(roll.fear, 1) || roll.fear > 12 || !Number.isSafeInteger(roll.modifier) || !Number.isSafeInteger(roll.extra) || !Number.isSafeInteger(roll.advantageApplied) || Math.abs(roll.advantageApplied as number) > 6 || !Number.isSafeInteger(roll.total) || !integer(roll.difficulty, 1) || !Array.isArray(roll.advantageDice) || roll.advantageDice.some((die) => !integer(die, 1) || die > 6)) return t('Dadi dell’incantesimo pagato non validi.')
  const crit = roll.hope === roll.fear, withHope = crit || roll.hope > roll.fear, success = crit || (roll.total as number) >= roll.difficulty
  if (roll.total !== roll.hope + roll.fear + (roll.modifier as number) + (roll.extra as number) + (roll.advantageApplied as number) || roll.crit !== crit || roll.withHope !== withHope || roll.success !== success) return t('Esito salvato incoerente con i dadi: nessuna correzione o nuovo tiro automatici.')
  return undefined
}
export function safeDreadSpellState(value: unknown): DreadSpellState | undefined {
  return dreadSpellStateProblem(value) ? undefined : structuredClone(value as DreadSpellState)
}
export function copyDreadSpellState(value: DreadSpellState | undefined, cardIds: ReadonlyMap<string, string>): DreadSpellState | undefined {
  if (value === undefined) return undefined
  const state = safeDreadSpellState(value)
  if (!state) return undefined
  if (state.pending) state.pending.cardId = cardIds.get(state.pending.cardId) ?? state.pending.cardId
  if (state.wall) state.wall.cardId = cardIds.get(state.wall.cardId) ?? state.wall.cardId
  return state
}
