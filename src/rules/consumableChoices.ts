import { parseConsumableEffects, type ConsumableEffect } from './equipment.ts'

/**
 * Consumabili che lo scanner immediato rifiuta: un'alternativa esplicita fra recuperi diventa una scelta,
 * tutto il resto (condizioni, tabelle, momenti successivi) diventa un promemoria da risolvere al tavolo.
 * Non si applica nulla che non sia stato deciso dal giocatore o dal GM.
 */
export type ConsumablePlan =
  | { kind: 'immediate'; effects: ConsumableEffect[] }
  | { kind: 'choice'; options: ConsumableEffect[][] }
  | { kind: 'assisted' }
  | { kind: 'none' }

/** Solo un'alternativa secca «X o Y» / «X or Y» in cui ogni ramo è un recupero immediato completo. */
export function consumablePlan(text: string): ConsumablePlan {
  const clean = text.trim()
  if (!clean) return { kind: 'none' }
  const immediate = parseConsumableEffects(clean)
  if (immediate.length) return { kind: 'immediate', effects: immediate }
  const sentence = clean.replace(/[.;]\s*$/, '')
  if (!/[.;:]/.test(sentence)) {
    const parts = sentence.split(/\s+(?:oppure|o|or)\s+/i)
    if (parts.length >= 2 && parts.length <= 4) {
      // il verbo del primo ramo vale anche per i successivi («Libera 1d4 PF o 1d4 Stress»)
      const verb = /^\p{L}+/u.exec(parts[0])?.[0] ?? ''
      const options = parts.map((p, i) => { const direct = parseConsumableEffects(p); return direct.length || i === 0 ? direct : parseConsumableEffects(`${verb} ${p}`) })
      if (options.every((o) => o.length > 0)) return { kind: 'choice', options }
    }
  }
  return { kind: 'assisted' }
}
