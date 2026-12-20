import type { PrintedCard } from '../../import/printedCards.ts'
import { PrintedCardImage } from './CardFace.tsx'
import { t } from '../../i18n/i18n.ts'

export function PrintedCardPreview({ card }: { card: PrintedCard }) {
  return (
    <div className="stack tight">
      {card.description && <p className="search-preview-text">{card.description}</p>}
      {card.features.map((feature, i) => (
        <p key={i} className="search-preview-text"><b>{feature.name}</b> {feature.text}</p>
      ))}
      {!card.description && !card.features.length && <p className="search-preview-text">{card.text}</p>}
      <div className="catalog-printed-image">
        <PrintedCardImage code={card.code} imageId={card.imageId} alt={card.name || card.title} />
      </div>
      <small className="muted">{t('Pagina {page} del PDF importato', { page: card.page })}</small>
    </div>
  )
}
