import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { SnapshotView } from './SnapshotView.tsx'
import type { SessionSnapshot } from '../../types.ts'

describe('SnapshotView: rendering dello stato del tavolo e confronto diff', () => {
  const baseSnapshot: SessionSnapshot = {
    takenAt: 1600000000000,
    fear: 4,
    pcs: [
      {
        id: 'pc-1',
        name: 'Vaelin',
        level: 2,
        hpMarked: 1,
        hpMax: 6,
        stressMarked: 2,
        stressMax: 5,
        hope: 3,
        conditions: ['vulnerable'],
        dead: false,
        unconscious: false,
        gold: { handfuls: 2, bags: 1, chests: 0 },
      },
    ],
    countdowns: [{ id: 'cd-1', name: 'Marea crescente', current: 4, start: 6 }],
    trackers: [{ id: 'tr-1', name: 'Allerta della guardia', value: 2, pcValues: {} }],
  }

  it('mostra i dati congelati della sessione senza diff se prevSnapshot manca', () => {
    const html = renderToString(<SnapshotView snapshot={baseSnapshot} />)

    expect(html).toContain('Stato del tavolo a fine sessione')
    expect(html).toContain('Solo GM')
    expect(html).toContain('Vaelin')
    expect(html).toContain('Liv. 2')
    expect(html).toContain('1/6')
    expect(html).toContain('2/5')
    expect(html).toContain('2m • 1b')
    expect(html).toContain('Vulnerabile')
    expect(html).toContain('Marea crescente')
    expect(html).toContain('Allerta della guardia')
  })

  it('mostra le differenze quando prevSnapshot è presente', () => {
    const nextSnapshot: SessionSnapshot = {
      takenAt: 1600001000000,
      fear: 7,
      pcs: [
        {
          id: 'pc-1',
          name: 'Vaelin',
          level: 3,
          hpMarked: 3,
          hpMax: 6,
          stressMarked: 0,
          stressMax: 5,
          hope: 5,
          conditions: [],
          dead: false,
          unconscious: false,
          gold: { handfuls: 5, bags: 2, chests: 0 },
        },
      ],
      countdowns: [{ id: 'cd-1', name: 'Marea crescente', current: 2, start: 6 }],
      trackers: [{ id: 'tr-1', name: 'Allerta della guardia', value: 5, pcValues: {} }],
    }

    const html = renderToString(
      <SnapshotView snapshot={nextSnapshot} prevSnapshot={baseSnapshot} />,
    )

    // Differenza Paura: 4 → 7
    expect(html).toContain('4 → 7')
    // Differenza Livello: +1
    expect(html).toContain('(+1)')
    // Differenza Conti alla rovescia: 4 → 2
    expect(html).toContain('4 → 2')
    // Differenza Tracciati: 2 → 5
    expect(html).toContain('2 → 5')
    // Condizione rimossa: -Vulnerabile
    expect(html).toContain('-Vulnerabile')
  })
})
