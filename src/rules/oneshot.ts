import type { OneShotBlank } from '../data/oneshot.ts'

/** Sostituisce i segnaposto con le scelte; quelli ancora vuoti restano come linea da riempire */
export function fillPrologue(template: string, choices: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, id: string) => choices[id]?.trim() || '______')
}

/** Assegna gli spazi vuoti ai giocatori a turno */
export function assignBlanks(blanks: OneShotBlank[], players: string[]): Record<string, string> {
  if (players.length === 0) return {}
  return Object.fromEntries(blanks.map((b, i) => [b.id, players[i % players.length]]))
}

export function randomChoices(blanks: OneShotBlank[], rng: () => number = Math.random): Record<string, string> {
  return Object.fromEntries(blanks.map((b) => [b.id, b.options[Math.floor(rng() * b.options.length)]]))
}
