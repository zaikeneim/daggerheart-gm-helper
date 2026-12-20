import { describe, expect, it } from 'vitest'
import type { LogData, LogEntry, LogKind } from '../types.ts'
import { entryData, quietPcs, sessionStats, share } from './sessionStats.ts'

let n = 0
const entry = (kind: LogKind, text: string, data?: LogData): LogEntry => ({ id: `l${n++}`, ts: n, kind, text, ...(data ? { data } : {}) })
const pcs = [
  { id: 'a', name: 'Aria' },
  { id: 'b', name: 'Bruno' },
  { id: 'c', name: 'Cora' },
]

describe('statistiche della sessione', () => {
  it('voci vecchie: tiri, Paura e sconfitti si leggono dal testo', () => {
    expect(entryData(entry('roll', 'Aria: tiro Agilità = 15 vs 12 — Successo con Speranza (Speranza 9, Paura 4)'))).toEqual({ roll: { who: 'Aria', outcome: 'hope', reaction: false } })
    expect(entryData(entry('roll', 'Bruno: tiro di reazione Forza = 9 (Speranza 3, Paura 6)')).roll).toMatchObject({ who: 'Bruno', outcome: 'fear', reaction: true })
    expect(entryData(entry('roll', 'Cora: tiro = 14 — critico (Speranza 7, Paura 7)')).roll?.outcome).toBe('crit')
    expect(entryData(entry('roll', 'GM: d20+3 = 17'))).toEqual({})
    expect(entryData(entry('fear', 'Paura -2 → 3 (spesa)'))).toEqual({ fear: -2 })
    expect(entryData(entry('combat', 'Fine scontro: Imboscata (3/4 avversari sconfitti)'))).toEqual({ defeated: 3 })
  })

  it('totali, Paura guadagnata e spesa, scontri e riposi', () => {
    const s = sessionStats(
      [
        entry('combat', 'Inizia lo scontro: Imboscata (4 avversari)'),
        entry('roll', 'x', { roll: { pcId: 'a', who: 'Aria', outcome: 'hope', reaction: false } }),
        entry('roll', 'x', { roll: { pcId: 'a', who: 'Aria', outcome: 'fear', reaction: false } }),
        entry('roll', 'x', { roll: { pcId: 'b', who: 'Bruno', outcome: 'crit', reaction: true } }),
        entry('roll', 'x', { roll: { who: 'Tiro', outcome: 'fear', reaction: false } }),
        entry('fear', 'x', { fear: 1 }),
        entry('fear', 'x', { fear: 2 }),
        entry('fear', 'x', { fear: -1 }),
        entry('combat', 'x', { defeated: 3 }),
        entry('rest', 'Riposo breve: …'),
      ],
      pcs,
    )
    expect(s).toMatchObject({ rolls: 4, hope: 1, fear: 2, crit: 1, reactions: 1, fearGained: 3, fearSpent: 1, combats: 1, defeated: 3, rests: 1 })
    // le reazioni e i tiri senza PG non contano come riflettori; chi non ha tirato compare con 0
    expect(s.perPc).toEqual([
      { id: 'a', name: 'Aria', actions: 2 },
      { id: 'b', name: 'Bruno', actions: 0 },
      { id: 'c', name: 'Cora', actions: 0 },
    ])
  })

  it('pochi riflettori: solo con abbastanza tiri, chi sta sotto la metà della media', () => {
    const roll = (pcId: string, who: string) => entry('roll', 'x', { roll: { pcId, who, outcome: 'hope', reaction: false } })
    const few = sessionStats([roll('a', 'Aria'), roll('b', 'Bruno')], pcs)
    expect(quietPcs(few)).toEqual([])
    const many = sessionStats([...Array(5)].flatMap(() => [roll('a', 'Aria'), roll('b', 'Bruno')]).concat(roll('c', 'Cora')), pcs)
    expect(quietPcs(many)).toEqual([{ name: 'Cora', actions: 1 }])
    expect(share(1, 3)).toBe(33)
    expect(share(1, 0)).toBe(0)
  })
})
