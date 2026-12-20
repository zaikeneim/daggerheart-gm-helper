import { describe, expect, it } from 'vitest'
import { visiblePins } from './mapPins.ts'

describe('segnaposto sullo schermo giocatori', () => {
  it('solo i rivelati (e quelli creati prima della scelta), senza note', () => {
    const pins = [
      { id: 'a', x: 1, y: 2, label: 'Porto', note: 'il capitano mente', revealed: true },
      { id: 'b', x: 3, y: 4, label: 'Covo', note: 'segreto', revealed: false },
      { id: 'c', x: 5, y: 6, label: 'Faro', note: '' },
    ]
    expect(visiblePins(pins)).toEqual([
      { id: 'a', x: 1, y: 2, label: 'Porto' },
      { id: 'c', x: 5, y: 6, label: 'Faro' },
    ])
  })
})
