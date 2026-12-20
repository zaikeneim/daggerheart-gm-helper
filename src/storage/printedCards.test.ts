import { describe, expect, it } from 'vitest'
import { cardImageKey, mergePrintedDeck } from './printedCards.ts'
import type { PrintedCard, PrintedCardsIndex } from '../import/printedCards.ts'
const card = (deck?: 'hope-fear', code = 1): PrintedCard => ({ code, ...(deck ? { deck } : {}), kind: 'subclass', name: 'Via inventata', title: 'VIA INVENTATA', description: '', text: 'Originale.', features: [], page: 1, rect: { x: 0, y: 0, w: 10, h: 10 } })
const index = (cards: PrintedCard[], fileName: string): PrintedCardsIndex => ({ version: 1, importedAt: 1, cards, fileName })
describe('mazzi stampabili indipendenti', () => {
  it('mantiene i vecchi codici e non confonde immagini nuove e precedenti', () => {
    expect(cardImageKey(1)).toBe('card:1')
    expect(cardImageKey(1, 'hope-fear:import-a:1')).not.toBe(cardImageKey(1))
    expect(cardImageKey(1, 'hope-fear:import-a:1')).not.toBe(cardImageKey(1, 'hope-fear:import-b:1'))
  })
  it('aggiunge HF senza perdere MB e aggiorna soltanto il mazzo ricaricato', () => {
    const core = index([card()], 'base-originale.pdf'), hf = index([card('hope-fear')], 'supplemento-originale.pdf')
    const both = mergePrintedDeck(core, hf)
    expect(both.cards).toHaveLength(2)
    expect(both.sources).toHaveLength(2)
    const reloaded = mergePrintedDeck(both, index([{ ...card('hope-fear'), name: 'Aggiornata' }], 'supplemento-aggiornato.pdf'))
    expect(reloaded.cards).toHaveLength(2)
    expect(reloaded.cards[0]).toEqual(core.cards[0])
    expect(reloaded.cards[1].name).toBe('Aggiornata')
    expect(reloaded.fileName).not.toContain('supplemento-originale')
    expect(mergePrintedDeck(reloaded, core).cards).toHaveLength(2)
  })
})
