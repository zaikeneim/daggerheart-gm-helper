import { useState, type ReactNode } from 'react'
import { cardImageKey } from '../../storage/printedCards.ts'
import { useBlobUrl } from '../../storage/useBlobUrl.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

/** Immagine di una carta stampabile importata */
/** `zoom={false}` quando la carta sta già dentro un pulsante (selettori): niente pulsanti annidati. */
export function PrintedCardImage({ code, imageId, alt, caption, zoom = true }: { code: number; imageId?: string; alt: string; caption?: string; zoom?: boolean }) {
  return <CardImage blobKey={cardImageKey(code, imageId)} alt={alt} caption={caption} zoom={zoom} />
}

/** Immagine di una carta nell'archivio locale; `fallback` prende il posto del messaggio se il file manca */
export function CardImage({ blobKey, alt, caption, zoom = true, fallback }: { blobKey: string; alt: string; caption?: string; zoom?: boolean; fallback?: ReactNode }) {
  const { url, missing } = useBlobUrl(blobKey)
  const [open, setOpen] = useState(false)
  if (missing && fallback !== undefined) return <>{fallback}</>
  return (
    <figure className="card-face">
      {/* in miniatura il testo stampato è troppo piccolo: un clic apre la carta a grandezza leggibile */}
      {url && !zoom ? (
        <img className="printed-card" src={url} alt={alt} loading="lazy" />
      ) : url ? (
        <button type="button" className="card-zoom" aria-label={t('Ingrandisci {alt}', { alt })} onClick={() => setOpen(true)}>
          <img className="printed-card" src={url} alt={alt} loading="lazy" />
        </button>
      ) : (
        <div className="text-card muted">{missing ? t('Immagine non trovata: reimporta le carte.') : t('Caricamento…')}</div>
      )}
      {caption && <figcaption>{caption}</figcaption>}
      {open && url && (
        <Modal title={caption && caption !== alt ? t('{alt} · {caption}', { alt, caption }) : alt} onClose={() => setOpen(false)}>
          <img className="printed-card large" src={url} alt={alt} />
        </Modal>
      )}
    </figure>
  )
}

export interface TextCardFeature {
  name: string
  text: string
  /** Da dove viene il privilegio ("superiore da Goblin") */
  note?: string
}

/**
 * Carta disegnata dall'app col testo registrato sulla scheda. Le carte personalizzate (origini e
 * comunità create dal gruppo, origini miste) sono tratteggiate e marcate, per non confonderle con
 * quelle ufficiali.
 */
export function TextCard({
  kind,
  title,
  subtitle,
  description,
  features = [],
  custom,
  caption,
  children,
}: {
  kind: string
  title: string
  subtitle?: string
  description?: string
  features?: TextCardFeature[]
  custom?: string
  caption?: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const body = (large: boolean) => (
      <div className={`text-card ${custom ? 'custom' : ''} ${large ? 'large' : ''}`}>
        <div className="text-card-kind">
          {kind}
          {custom && <span className="tag warn">{custom}</span>}
        </div>
        <div className="text-card-title">{title || '—'}</div>
        {subtitle && <small className="muted">{subtitle}</small>}
        {description && <p className="text-card-desc">{description}</p>}
        {features.map((f, i) => (
          <p key={i} className="text-card-feature">
            {f.name ? <b>{f.name}: </b> : null}
            {f.text || <i className="muted">{t('testo non registrato')}</i>}
            {f.note && <small className="muted"> ({f.note})</small>}
          </p>
        ))}
        {children}
      </div>
  )
  return (
    <figure className="card-face">
      {body(false)}
      {caption && <figcaption>{caption}</figcaption>}
      <button type="button" className="small ghost card-read" onClick={() => setOpen(true)} aria-label={t('Leggi per intero {title}', { title: title || kind })}>
        {t('Leggi per intero')}
      </button>
      {open && (
        <Modal title={`${kind}: ${title || '—'}`} onClose={() => setOpen(false)}>
          {body(true)}
        </Modal>
      )}
    </figure>
  )
}
