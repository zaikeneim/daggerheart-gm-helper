import type { PC } from '../types.ts'

/** Scosso (Furia di un colosso): un risultato con Speranza non dà Speranza ma elimina la condizione. Modulo senza dipendenze. */
export const SHAKEN = 'colossus:shaken:'
export const shaken = (pc: Pick<PC, 'effects'>) => !!pc.effects?.some((e) => e.id.startsWith(SHAKEN))
export const clearShaken = <T extends Pick<PC, 'effects'>>(pc: T): T => ({ ...pc, effects: pc.effects?.filter((e) => !e.id.startsWith(SHAKEN)) })
