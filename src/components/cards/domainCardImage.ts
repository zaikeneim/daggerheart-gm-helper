import type { PrintedCard } from '../../import/printedCards.ts'
import { domainPrintedCard } from '../../rules/heritage.ts'
import { cardImageKey } from '../../storage/printedCards.ts'
import type { DomainCard } from '../../types.ts'

/**
 * Immagine di una carta dominio: prima la sua (carte homebrew lette da un PDF), poi quella della carta stampabile
 * con lo stesso nome e livello. `null` se non ce n'è nessuna.
 */
export function domainCardImageKey(card: Pick<DomainCard, 'name' | 'level' | 'domain' | 'image'>, printed: PrintedCard[]): string | null {
  if (card.image) return card.image
  const match = printed.length ? domainPrintedCard(printed, card) : undefined
  return match ? cardImageKey(match.code, match.imageId) : null
}
