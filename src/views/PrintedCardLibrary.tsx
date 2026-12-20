import { useMemo, useState } from 'react'
import { Empty } from '../components/common.tsx'
import { CatalogCards, CatalogLayoutButtons } from '../components/cards/CatalogCards.tsx'
import { PRINTED_DECK, PRINTED_KIND, printedCatalogEntry } from '../components/cards/catalogEntries.ts'
import { PrintedCardPreview } from '../components/cards/PrintedCardPreview.tsx'
import { useCatalogLayout } from '../components/cards/useCatalogLayout.ts'
import { PrintedCardsImport } from '../components/PrintedCardsImport.tsx'
import { fold } from '../storage/bookIndex.ts'
import { cardImageKey, usePrintedCards } from '../storage/printedCards.ts'
import { t } from '../i18n/i18n.ts'

export function PrintedCardLibrary() {
  const { cards, index, loading } = usePrintedCards()
  const [query, setQuery] = useState('')
  const [family, setFamily] = useState('')
  const [deck, setDeck] = useState('')
  const [order, setOrder] = useState<'deck' | 'name'>('name')
  const { layout, chooseLayout } = useCatalogLayout('cards')
  const listings = useMemo(() => index?.cards.map((card) => ({ ...printedCatalogEntry(card), image: cardImageKey(card.code, card.imageId) })) ?? [], [index])
  const words = fold(query.trim()).split(/\s+/).filter(Boolean)
  const filtered = listings
    .filter(({ card, title, terms }) => {
      if (family && card.kind !== family) return false
      if (deck && (card.deck ?? 'core') !== deck) return false
      const text = fold([title, ...terms].join(' '))
      return words.every((word) => text.includes(word))
    })
    .sort((a, b) => {
      const byDeck = (a.card.deck ?? 'core').localeCompare(b.card.deck ?? 'core') || a.card.code - b.card.code
      return order === 'deck' ? byDeck : a.title.localeCompare(b.title, 'it') || byDeck
    })

  if (loading) return <p role="status">{t('Caricamento delle carte stampabili…')}</p>

  return (
    <section className="stack" aria-labelledby="carte-stampabili">
      <div className="row between">
        <h2 id="carte-stampabili">{t('Carte stampabili')}</h2>
        {cards.length > 0 && <CatalogLayoutButtons layout={layout} onChange={chooseLayout} />}
      </div>
      {cards.length === 0 ? <Empty><PrintedCardsImport /></Empty> : <>
        <div className="row">
          <input className="grow" type="search" aria-label={t('Cerca carte stampabili')} placeholder={t('Cerca per nome o nel testo…')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label={t('Filtra per famiglia')} value={family} onChange={(e) => setFamily(e.target.value)}>
            <option value="">{t('Tutte le famiglie')}</option>
            {Object.entries(PRINTED_KIND).map(([id, kind]) => <option key={id} value={id}>{kind.filter}</option>)}
          </select>
          <select aria-label={t('Filtra per mazzo')} value={deck} onChange={(e) => setDeck(e.target.value)}>
            <option value="">{t('Tutti i mazzi')}</option>
            {Object.entries(PRINTED_DECK).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <label>{t('Ordina per')}{' '}<select value={order} onChange={(e) => setOrder(e.target.value === 'deck' ? 'deck' : 'name')}>
            <option value="name">{t('Nome')}</option>
            <option value="deck">{t('Mazzo e numero')}</option>
          </select></label>
        </div>
        <p className="muted catalog-count" role="status">{filtered.length} {filtered.length === 1 ? 'carta' : 'carte'}</p>
        <CatalogCards cards={filtered} layout={layout} details={({ card }) => <PrintedCardPreview card={card} />} />
        <details className="panel stack tight">
          <summary>{t('Gestisci mazzi stampabili')}</summary>
          <PrintedCardsImport />
        </details>
      </>}
    </section>
  )
}
