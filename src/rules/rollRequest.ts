/** Richiesta di tiro sullo schermo giocatori: testo da mostrare e chiusura quando il tiro arriva */
import type { RollRequest } from '../types.ts'
import { traitLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

export const ADVANTAGE_LABEL: Record<RollRequest['advantage'], string> = { none: '', advantage: t('con vantaggio'), disadvantage: t('con svantaggio') }

/** «Tiro di reazione di Agilità», «Tiro d'azione» */
export function requestTitle(req: Pick<RollRequest, 'trait' | 'reaction'>): string {
  const kind = req.reaction ? t('Tiro di reazione') : t('Tiro')
  return req.trait ? t('{kind} di {trait}', { kind, trait: traitLabel(req.trait) }) : req.reaction ? kind : t('Tiro d’azione')
}

/** Riga per i giocatori: chi tira, vantaggio, Difficoltà se il GM la mostra */
export function requestDetails(req: RollRequest): string[] {
  return [t(ADVANTAGE_LABEL[req.advantage]), req.difficulty !== null && req.showDifficulty ? t('Difficoltà {difficulty}', { difficulty: req.difficulty }) : req.difficulty !== null ? t('Difficoltà nascosta') : ''].filter(Boolean)
}

/**
 * Dopo un tiro di un PG: la richiesta per un PG si chiude quando tira lui; quella per il gruppo
 * segna chi ha tirato e si chiude quando hanno tirato tutti. Restituisce la richiesta aggiornata.
 */
export function afterRoll(req: RollRequest | null | undefined, who: string, partyNames: string[]): RollRequest | null | undefined {
  if (!req) return req
  if (req.pcName) return req.pcName === who ? null : req
  if (!partyNames.includes(who) || req.rolled.includes(who)) return req
  const rolled = [...req.rolled, who]
  return partyNames.every((n) => rolled.includes(n)) ? null : { ...req, rolled }
}
