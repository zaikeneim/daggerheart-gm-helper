import type { PC, PcDomainCard } from '../types.ts'
import { isCoreCard } from './coreCardRules.ts'
import { armorProperty } from './armorProperties.ts'
import { t } from '../i18n/i18n.ts'

export const MAX_LOADOUT = 5

/** Capacity is a leaf rule: leveling must not import rest, effects or campaign setup. */
export function effectiveLoadoutMax(pc: Pick<PC, 'reanimatedLoadoutMax'> & Partial<Pick<PC, 'armor'>>): { max?: number; problem?: string } {
  if (!pc || typeof pc !== 'object' || Array.isArray(pc)) return { problem: t('PG non valido: verifica la dotazione massima.') }
  const max = pc.reanimatedLoadoutMax
  if (max !== undefined && (!Number.isSafeInteger(max) || max < 1 || max > MAX_LOADOUT)) return { problem: t('Dotazione massima del Rianimato non valida: serve un intero da 1 a 5.') }
  return { max: Math.max(0, (max ?? MAX_LOADOUT) - (armorProperty(pc.armor) === 'attuned' ? 1 : 0)) }
}

/** Famigerato resta attivo senza occupare un posto, anche con capacità ridotta. */
export const loadoutExempt = (entry: Pick<PcDomainCard, 'card'>): boolean => isCoreCard(entry.card, 'infamous')
export const loadoutCount = (cards: PcDomainCard[]): number => cards.filter((d) => d.inLoadout && !d.permanentVault && !loadoutExempt(d)).length
