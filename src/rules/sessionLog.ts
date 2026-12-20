import type { LogEntry } from '../types.ts'

export const LAST_HP_MARKER = 'ultimo PF'
export const SESSION_START_MARKER = '— Inizio sessione'

/** Eventi della sessione più recente, dal più vecchio, senza tiri del GM. */
export function currentSessionEvents(log: LogEntry[]): LogEntry[] {
  const start = log.findIndex((entry) => entry.text.startsWith(SESSION_START_MARKER))
  return (start >= 0 ? log.slice(0, start) : log)
    .filter((entry) => entry.kind !== 'roll' || !entry.text.startsWith('GM:'))
    .reverse()
}

function formatEventLine(entry: LogEntry): string | null {
  // Il diario è privato. Ricostruisci soltanto eventi meccanici, mai nomi,
  // motivazioni, trigger, beat o prosa libera (anche se sembrano innocui).
  if (entry.kind === 'roll') {
    if (/^\s*GM:/i.test(entry.text)) return null
    const roll = entry.data?.roll
    if (!roll) return null
    const outcome = { hope: 'con Speranza', fear: 'con Paura', crit: 'critico' }[roll.outcome]
    return outcome ? `Tiro${roll.reaction ? ' di reazione' : ''} ${outcome}` : null
  }
  if (entry.kind === 'damage') {
    if (!entry.text.toLowerCase().includes(LAST_HP_MARKER.toLowerCase())) {
      return null
    }
    return 'Un personaggio segna l’ultimo PF'
  }

  if (entry.kind === 'combat') {
    if (entry.text.startsWith('Inizia lo scontro:')) {
      return 'Scontro iniziato'
    }
    // Ometti fini scontro o tiri intermedi di combattimento
    return null
  }

  if (entry.kind === 'countdown') {
    return null
  }

  if (entry.kind === 'rest') {
    const type = /^Riposo (breve|lungo)\b/i.exec(entry.text)?.[1].toLowerCase()
    return type ? `Riposo ${type}` : 'Riposo effettuato'
  }

  return null
}

/** Confine pubblico: non restituisce mai il testo grezzo del diario. */
export function shareableSessionEvents(events: LogEntry[]): string[] {
  return events.map(formatEventLine).filter((line): line is string => line !== null)
}

export function draftRecapFromLog(events: LogEntry[]): string {
  const lines: string[] = []

  for (const formatted of shareableSessionEvents(events)) {

    // Rimuove duplicati consecutivi
    if (lines.length > 0 && lines[lines.length - 1] === formatted) {
      continue
    }

    lines.push(formatted)
  }

  return lines.length
    ? `Eventi della sessione (bozza da riscrivere):\n${lines.map((l) => `- ${l}`).join('\n')}`
    : ''
}
