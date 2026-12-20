import type { PC } from '../types.ts'
import { hasClass } from './classAccess.ts'
import { withEffects } from './effects.ts'
import { BEAST_INFO_PREFIX } from './beastformFeatures.ts'
import { t } from '../i18n/i18n.ts'

export const ENTRY_EXIT_PREFIX = 'hf:entry-exit:'
export function entryExitInfos(pc: PC) {
  return pc.effects?.filter((e) => e.id.startsWith(BEAST_INFO_PREFIX) || hasClass(pc, 'assassin') && e.id.startsWith(ENTRY_EXIT_PREFIX)) ?? []
}
export function entryExitInfo(pc: PC) {
  return entryExitInfos(pc)[0]
}
/** Ogni risposta resta indipendente. Il riferimento è privato, non il testo della risposta del GM. */
export function grantEntryExitInfo(pc: PC, id: string, label = ''): PC {
  const title = label.trim().slice(0, 80) || t('Informazione {toUpperCase}', { toUpperCase: id.slice(-6).toUpperCase() })
  return withEffects(pc, [{ id: `${ENTRY_EXIT_PREFIX}${id}`, name: t('Entra & Esci · {title}', { title }), source: 'Assassino', expires: 'manual', conditions: [] }])
}
/** Scelta esplicita sul tiro pertinente; i tiri diversi non consumano l’informazione. */
export function prepareEntryExitRoll(pc: PC, selectedId?: string | readonly string[]): { pc?: PC; advantage: number; problem?: string } {
  const ids = typeof selectedId === 'string' ? selectedId ? [selectedId] : [] : selectedId ?? []
  if (!ids.length) return { pc, advantage: 0 }
  const available = entryExitInfos(pc)
  if (pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || new Set(ids).size !== ids.length || ids.some((id) => !available.some((e) => e.id === id))) return { advantage: 0, problem: t('Informazione di Entra & Esci non più disponibile: verifica la scheda e selezionala di nuovo.') }
  return { pc: { ...pc, effects: pc.effects?.filter((e) => !ids.includes(e.id)) }, advantage: 1 }
}
/** Mantiene i riferimenti meccanici senza esportare le etichette narrative private. */
export const withoutEntryExitReferences = (effects: PC['effects']): PC['effects'] => effects?.map((e) => e.id.startsWith(ENTRY_EXIT_PREFIX) ? { ...e, name: t('Entra & Esci · riferimento locale omesso'), source: 'Assassino' } : e)
