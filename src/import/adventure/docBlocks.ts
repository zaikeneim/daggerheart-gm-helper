/**
 * Formato neutro in cui ogni estrattore (Markdown, Word, PDF) converte un'avventura:
 * lo strutturatore lavora solo su questi blocchi, senza sapere da che file vengono.
 */
export type DocBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  /** leadIn = attacco in grassetto ("Locanda del Gufo Cieco."), senza punteggiatura finale */
  | { kind: 'para'; text: string; style: 'body' | 'readAloud'; leadIn?: string }
  | { kind: 'table'; rows: string[][] }

/** Separa l'attacco in grassetto dal resto: "Nome. Testo" → { lead: "Nome", rest: "Testo" } */
export function splitLeadIn(text: string, leadIn: string | undefined): { lead: string; rest: string } | null {
  if (!leadIn) return null
  const lead = leadIn.trim()
  if (!lead || !text.startsWith(lead)) return null
  const rest = text
    .slice(lead.length)
    .replace(/^[\s.:;,—–-]+/, '')
    .trim()
  return { lead: cleanLeadIn(lead), rest }
}

export function cleanLeadIn(s: string): string {
  return s.trim().replace(/[\s.:;,]+$/, '')
}

/** Nome e qualifica da un attacco "Serafina Cortecciascura — Custode della Radice" */
export function splitRole(lead: string): { name: string; tag: string } {
  const m = lead.match(/^(.+?)\s+[—–-]\s+(.+)$/)
  return m ? { name: m[1].trim(), tag: m[2].trim() } : { name: lead.trim(), tag: '' }
}
