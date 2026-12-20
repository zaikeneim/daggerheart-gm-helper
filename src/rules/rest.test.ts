import { describe, expect, it } from 'vitest'
import type { LogEntry } from '../types.ts'
import { extendedFear, projectTicks, shortRestsSinceLong } from './rest.ts'

const rest = (text: string): LogEntry => ({ id: text, ts: 0, kind: 'rest', text })

describe('interludi', () => {
  it('conta i riposi brevi dall\'ultimo lungo, ignorando quelli interrotti', () => {
    const log = [
      rest('Riposo breve: a'),
      rest('Riposo lungo: b'),
      rest('Riposo breve: c'),
      { id: 'n', ts: 0, kind: 'note' as const, text: 'Riposo breve finto' },
      rest('Riposo breve interrotto: nessun beneficio'),
      rest('Riposo breve (riposo lungo interrotto): d'),
    ]
    // La fixture sopra è cronologica; lo store la espone dal più recente.
    expect(shortRestsSinceLong([...log].reverse())).toBe(2)
    expect(shortRestsSinceLong([rest('Interludio esteso: e'), ...[...log].reverse()])).toBe(0)
  })

  it('interludio esteso: 1d6 per PG', () => {
    expect(extendedFear(3, () => 0.5)).toEqual({ rolls: [4, 4, 4], total: 12 })
  })

  it('progetti: una tacca senza tiro; con la variante avanzano anche fallendo', () => {
    expect(projectTicks('auto', false)).toBe(1)
    expect(projectTicks('failFear', false)).toBe(0)
    expect(projectTicks('failFear', true)).toBe(1)
    expect(projectTicks('crit', true)).toBe(4)
  })
})
