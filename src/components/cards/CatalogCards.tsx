import { useId, useState, type ReactNode } from 'react'
import { useBlobUrl } from '../../storage/useBlobUrl.ts'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { CardImage } from './CardFace.tsx'
import type { CatalogLayout } from './useCatalogLayout.ts'
import { t } from '../../i18n/i18n.ts'

interface CatalogCard {
  id: string
  title: string
  icon: IconName
  subtitle: string
  text: string
  /** Immagine della carta nell'archivio locale: prende il posto dell'icona */
  image?: string | null
}

/** Miniatura nell'elenco; finché l'immagine non c'è resta l'icona */
function Thumb({ blobKey, icon }: { blobKey: string; icon: IconName }) {
  const { url } = useBlobUrl(blobKey)
  return url ? <img className="domain-card-thumb" src={url} alt="" loading="lazy" /> : <Icon name={icon} />
}

export function CatalogLayoutButtons({ layout, onChange, listLabel = t('Elenco'), label = t('Vista delle carte') }: {
  layout: CatalogLayout
  onChange: (layout: CatalogLayout) => void
  listLabel?: string
  label?: string
}) {
  return (
    <div className="row tight" role="group" aria-label={label}>
      <button type="button" className={layout === 'grid' ? 'active' : undefined} aria-pressed={layout === 'grid'} onClick={() => onChange('grid')}><Icon name="grid" />{' '}{t('Griglia')}</button>
      <button type="button" className={layout === 'list' ? 'active' : undefined} aria-pressed={layout === 'list'} onClick={() => onChange('list')}><Icon name="list" /> {listLabel}</button>
    </div>
  )
}

export function CatalogCards<T extends CatalogCard>({ cards, layout, details }: {
  cards: readonly T[]
  layout: CatalogLayout
  details: (card: T) => ReactNode
}) {
  const [open, setOpen] = useState<string | null>(null)
  const listId = useId()
  if (!cards.length) return <p className="muted" role="status">{t('Nessun risultato.')}</p>

  return (
    <div className={`domain-card-list is-${layout}`}>
      {cards.map((card, i) => {
        const expanded = open === card.id
        const contentId = `${listId}-${i}`
        const snippet = card.text ? <small className="muted">{card.text.slice(0, 110)}{card.text.length > 110 ? '…' : ''}</small> : null
        // in griglia la carta si vede per intero; in elenco la miniatura sta al posto dell'icona
        const picture = layout === 'grid' && card.image ? card.image : null
        return (
          <article key={card.id} className={`card domain-card${picture ? ' has-picture' : ''}`}>
            <button type="button" className="ghost domain-card-heading" aria-expanded={expanded} aria-controls={contentId} onClick={() => setOpen(expanded ? null : card.id)}>
              <span className={`domain-card-icon${layout === 'list' && card.image ? ' has-thumb' : ''}`}>{layout === 'list' && card.image ? <Thumb blobKey={card.image} icon={card.icon} /> : <Icon name={card.icon} />}</span>
              <span><b>{card.title}</b><small>{card.subtitle}</small></span>
              <Icon name={expanded ? 'collapse' : 'expand'} />
            </button>
            <div id={contentId} className="domain-card-content stack tight" hidden={!expanded && !picture && (layout === 'list' || !card.text)}>
              {expanded ? details(card) : picture ? <div className="domain-card-picture"><CardImage blobKey={picture} alt={card.title} fallback={snippet} /></div> : snippet}
            </div>
          </article>
        )
      })}
    </div>
  )
}
