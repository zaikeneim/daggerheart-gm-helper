import type { MapPin } from '../types.ts'

/** Il segnaposto si vede sullo schermo giocatori: quelli creati prima della scelta restano visibili */
export function isPinRevealed(pin: MapPin): boolean {
  return pin.revealed !== false
}

/** Segnaposto per lo schermo giocatori: solo i rivelati, e mai le note del GM */
export function visiblePins(pins: MapPin[]): Pick<MapPin, 'id' | 'x' | 'y' | 'label'>[] {
  return pins.filter(isPinRevealed).map(({ id, x, y, label }) => ({ id, x, y, label }))
}
