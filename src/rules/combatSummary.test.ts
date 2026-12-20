import { describe, expect, it } from 'vitest'
import { blankAdversary } from '../store/factories.ts'
import { newPc } from '../store/useStore.ts'
import type { Combat, LogEntry } from '../types.ts'
import { combatSummary } from './combatSummary.ts'

const entry = (ts: number, kind: LogEntry['kind'], text: string): LogEntry => ({ id: String(ts), ts, kind, text })

describe('riepilogo dello scontro', () => {
  it('durata, avversari, PG, Paura e voci del diario solo durante lo scontro', () => {
    const granchio = { ...blankAdversary(), name: 'Granchio', hp: 3, stress: 1 }
    const combat: Combat = {
      id: 'c',
      name: 'Il molo',
      startedAt: 60_000,
      environment: null,
      adversaries: [
        { id: 'a1', label: 'Granchio 1', template: granchio, hpMarked: 3, stressMarked: 0, conditions: [], defeated: true, acted: true, tokens: 0, notes: '' },
        { id: 'a2', label: 'Granchio 2', template: granchio, hpMarked: 1, stressMarked: 1, conditions: ['vulnerable'], defeated: false, acted: false, tokens: 0, notes: '' },
      ],
    }
    const aria = { ...newPc(), name: 'Aria', hpMarked: 2, hpMax: 6, conditions: ['hidden' as const] }
    // il diario è dal più recente
    const log = [
      entry(1_000_000, 'note', 'dopo lo scontro'),
      entry(400_000, 'fear', 'Paura -2 → 1 (Granchio 2: Chela)'),
      entry(300_000, 'roll', 'Aria: 14 con Speranza'),
      entry(200_000, 'fear', 'Paura +1 → 3 (successo con Paura)'),
      entry(120_000, 'combat', 'Inizia lo scontro: Il molo (2 avversari)'),
      entry(10_000, 'note', 'prima dello scontro'),
    ]
    const s = combatSummary(combat, [aria], log, 660_000)
    expect(s).toMatchObject({ name: 'Il molo', minutes: 10, defeated: 1, fearGained: 1, fearSpent: 2 })
    expect(s.adversaries[1]).toMatchObject({ label: 'Granchio 2', hp: '1/3', stress: '1/1', defeated: false, conditions: ['Vulnerabile'] })
    expect(s.pcs[0]).toMatchObject({ name: 'Aria', hp: '2/6', conditions: ['Nascosto'] })
    expect(s.events.map((e) => e.text)).toEqual(['Inizia lo scontro: Il molo (2 avversari)', 'Paura +1 → 3 (successo con Paura)', 'Paura -2 → 1 (Granchio 2: Chela)'])
  })
})
