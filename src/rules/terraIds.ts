import type { AdversaryInstance, PC } from '../types.ts'

/** Identificativi del Terranamante, senza dipendenze: usati anche da soglie, Speranza e danni nativi. */
export const TERRA = 'terra:'
export const FROZEN = `${TERRA}frozen:`, NAUSEA = `${TERRA}nausea:`, GROWTH = `${TERRA}growth:`, WIND = `${TERRA}wind:`, STONE = `${TERRA}stone:`

/** Pietra: soglie aumentate del rango finché non subisce danno Grave o rilancia il privilegio. */
export function terraThresholdBonus(a: Pick<AdversaryInstance, 'effects'>): number {
  const e = a.effects?.find((x) => x.id.startsWith(STONE))
  const n = e ? Number(e.id.slice(STONE.length).split(':')[0]) : 0
  return Number.isSafeInteger(n) && n > 0 && n <= 4 ? n : 0
}
/** Nauseato: niente Speranza guadagnata finché non subisce PF. */
export const nauseated = (pc: Pick<PC, 'effects'>) => !!pc.effects?.some((e) => e.id.startsWith(NAUSEA))
