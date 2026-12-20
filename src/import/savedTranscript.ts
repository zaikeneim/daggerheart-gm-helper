/**
 * Trascrizioni già salvate nello storico dalle versioni precedenti (import da Tessitura, rimosso).
 * Restano consultabili in sola lettura; i nuovi testi si importano dal diario delle sessioni.
 */
export interface SavedTranscriptTurn {
  id: string
  speakerId: string
  speakerName?: string
  startMs?: number
  endMs?: number
  text: string
}

export interface SavedTranscript {
  schemaVersion: 1
  source: 'tessitura'
  exportedAt?: string
  session: { id: string; name: string; createdAt?: string; language?: string; durationMs?: number }
  speakers: { id: string; name: string }[]
  turns: SavedTranscriptTurn[]
}

export interface GroupedTurns {
  speakerId: string
  speakerName?: string
  startMs?: number
  endMs?: number
  turns: SavedTranscriptTurn[]
}

/** Turni consecutivi della stessa voce in un unico blocco di lettura. */
export function groupConsecutiveTurns(turns: SavedTranscriptTurn[]): GroupedTurns[] {
  const groups: GroupedTurns[] = []
  for (const turn of turns) {
    const last = groups[groups.length - 1]
    if (last && last.speakerId === turn.speakerId) {
      last.turns.push(turn)
      if (turn.endMs !== undefined) last.endMs = turn.endMs
    } else {
      groups.push({ speakerId: turn.speakerId, speakerName: turn.speakerName, startMs: turn.startMs, endMs: turn.endMs, turns: [turn] })
    }
  }
  return groups
}
