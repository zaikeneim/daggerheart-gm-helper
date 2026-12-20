import { describe, expect, it } from 'vitest'
import {
  currentSessionEvents,
  draftRecapFromLog,
  LAST_HP_MARKER,
  SESSION_START_MARKER,
} from './sessionLog.ts'
import type { LogEntry } from '../types.ts'

describe('sessionLog: estrazione eventi e bozza recap', () => {
  it('taglia al marcatore di inizio sessione più recente e ordina dal più vecchio', () => {
    // Log in ordine inverso (indice 0 = evento più recente)
    const log: LogEntry[] = [
      { id: '4', ts: 400, kind: 'note', text: 'Nota sessione 2' },
      { id: '3', ts: 300, kind: 'combat', text: 'Inizia lo scontro: I lupi' },
      { id: '2', ts: 200, kind: 'note', text: `${SESSION_START_MARKER} 2 —` },
      { id: '1', ts: 100, kind: 'note', text: 'Nota sessione 1' },
      { id: '0', ts: 50, kind: 'note', text: `${SESSION_START_MARKER} 1 —` },
    ]

    const events = currentSessionEvents(log)
    expect(events.map((e) => e.id)).toEqual(['3', '4'])
  })

  it('senza marcatore di inizio sessione usa tutto il diario', () => {
    const log: LogEntry[] = [
      { id: '2', ts: 200, kind: 'rest', text: 'Riposo breve' },
      { id: '1', ts: 100, kind: 'note', text: 'Incontro al mercato' },
    ]

    const events = currentSessionEvents(log)
    expect(events.map((e) => e.id)).toEqual(['1', '2'])
  })

  it('esclude i tiri privati del GM ("GM:") ma mantiene i tiri dei PG', () => {
    const log: LogEntry[] = [
      { id: '3', ts: 300, kind: 'roll', text: 'GM: d20+2 = 18' },
      { id: '2', ts: 200, kind: 'roll', text: 'Tabitha: tiro Astuzia = 14 (Speranza)' },
      { id: '1', ts: 100, kind: 'roll', text: 'GM: d20-1 = 9' },
    ]

    const events = currentSessionEvents(log)
    expect(events.map((e) => e.id)).toEqual(['2'])
  })

  it('draftRecapFromLog filtra per tipo e include danni solo con il marcatore ultimo PF', () => {
    const events: LogEntry[] = [
      { id: '1', ts: 100, kind: 'combat', text: 'Inizia lo scontro: Imboscata al guado (3 avversari)' },
      { id: '2', ts: 150, kind: 'fear', text: 'Paura +1 → 3' }, // escluso
      { id: '3', ts: 200, kind: 'countdown', text: 'La marea sale: −1 → 0 — SCATTATO! Trappola attiva' },
      { id: '4', ts: 250, kind: 'hope', text: 'Rune spende 1 Speranza' }, // escluso
      { id: '5', ts: 300, kind: 'rest', text: 'Riposo breve: riparate armature' },
      { id: '6', ts: 350, kind: 'damage', text: 'Rune subisce 2 danni' }, // escluso (non ultimo PF)
      { id: '7', ts: 400, kind: 'damage', text: `Tabitha segna 1 PF (ferita grave) — ${LAST_HP_MARKER}: mossa finale!` },
    ]

    const draft = draftRecapFromLog(events)
    expect(draft).toBe(
      'Eventi della sessione (bozza da riscrivere):\n' +
        '- Scontro iniziato\n' +
        '- Riposo breve\n' +
        '- Un personaggio segna l’ultimo PF',
    )
  })

  it('rimuove duplicati consecutivi e restituisce stringa vuota se non ci sono eventi utili', () => {
    const duplicateEvents: LogEntry[] = [
      { id: '1', ts: 100, kind: 'rest', text: 'Riposo breve' },
      { id: '2', ts: 200, kind: 'rest', text: 'Riposo breve' },
      { id: '3', ts: 300, kind: 'note', text: 'Trovata la gemma' },
    ]

    const draft = draftRecapFromLog(duplicateEvents)
    expect(draft).toBe(
      'Eventi della sessione (bozza da riscrivere):\n' +
        '- Riposo breve',
    )

    const uselessEvents: LogEntry[] = [
      { id: '1', ts: 100, kind: 'fear', text: 'Paura +1' },
      { id: '2', ts: 200, kind: 'hope', text: 'Speranza +1' },
      { id: '3', ts: 300, kind: 'damage', text: 'Segna 2 Stress' },
    ]
    expect(draftRecapFromLog(uselessEvents)).toBe('')
  })
})
