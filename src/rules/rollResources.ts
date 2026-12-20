import type { PC } from '../types.ts'
import { clearShaken, shaken } from './rollConditions.ts'
import type { State } from '../store/core.ts'
import type { DualityResult } from './dice.ts'
import { t } from '../i18n/i18n.ts'

/** Le risorse seguono l'evento tiro, non il cambiamento numerico della Speranza. */
export function applyRollResources(pc: PC | undefined, roll: Pick<DualityResult, 'withHope' | 'crit'>, reaction: boolean, actions: Pick<State, 'markPc' | 'changeFear'> & Partial<Pick<State, 'updatePc'>>, options: { replaceHope?: boolean } = {}): void {
  if (reaction) return
  const wolfStress = !!pc?.hf?.wolfForm && roll.withHope ? 1 : 0
  const critRelief = !!pc && roll.crit && pc.stressMarked > 0 ? 1 : 0
  // Scosso: il risultato con Speranza elimina la condizione invece di dare Speranza
  if (pc && roll.withHope && !options.replaceHope && shaken(pc) && actions.updatePc) actions.updatePc(pc.id, { effects: clearShaken(pc).effects })
  else if (pc && roll.withHope && !options.replaceHope) actions.markPc(pc.id, 'hope', 1, roll.crit ? 'critico' : t('tiro con Speranza'))
  // Critico e costo del Lupo si compensano senza un falso traboccamento intermedio.
  if (pc && wolfStress !== critRelief) actions.markPc(pc.id, 'stress', wolfStress - critRelief, wolfStress ? t('Forma di Lupo: tiro con Speranza') : 'critico')
  if (!roll.withHope) actions.changeFear(1, t('{name} tira con Paura', { name: pc?.name ?? t('Tiro') }))
}
