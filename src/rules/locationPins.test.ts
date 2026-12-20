import { describe, expect, it } from 'vitest'
import type { MapPin } from '../types.ts'
import { locationOfPin, mappablePlaces, pinNamed } from './locationPins.ts'
import { newLocation, parseLocationMarkdown } from './locations.ts'

// luogo inventato
const MD = `# Valle dei Lumi

Una valle di lanterne.

## Punti di riferimento
### Il Ponte delle Catene
Un ponte sospeso sopra la nebbia.

## Insediamenti
### Borgo Stoppino
Case basse e camini accesi.

## Fazioni
### I Custodi
Non vanno sulla mappa.
`

const pin = (label: string): MapPin => ({ id: label, x: 10, y: 10, label, note: '' })

describe('luoghi e segnaposto della mappa', () => {
  it('il luogo, i punti di riferimento e gli insediamenti si possono segnare', () => {
    const places = mappablePlaces(parseLocationMarkdown(MD))
    expect(places.map((p) => [p.name, p.section])).toEqual([
      ['Valle dei Lumi', ''],
      ['Il Ponte delle Catene', 'Punti di riferimento'],
      ['Borgo Stoppino', 'Insediamenti'],
    ])
    expect(places[1].note).toBe('Un ponte sospeso sopra la nebbia. — Luogo: Valle dei Lumi')
  })

  it('un segnaposto con lo stesso nome è collegato, anche con maiuscole diverse', () => {
    const pins = [pin('il ponte delle catene')]
    expect(pinNamed('Il Ponte delle Catene', pins)?.id).toBe('il ponte delle catene')
    expect(pinNamed('Borgo Stoppino', pins)).toBeUndefined()
    const loc = newLocation('loc-1', MD)
    expect(locationOfPin(pin('Borgo Stoppino'), [loc])?.id).toBe('loc-1')
    expect(locationOfPin(pin('I Custodi'), [loc])).toBeUndefined()
  })
})
