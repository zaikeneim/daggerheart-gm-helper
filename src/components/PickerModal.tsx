import { useMemo, useState, type ReactNode } from 'react'
import { Modal } from './common.tsx'
import { t } from '../i18n/i18n.ts'

export interface PickerItem {
  id: string
  title: string
  subtitle?: string
  detail?: string
  tier?: number
  tags?: ReactNode
  disabled?: boolean
}

/** Scelta da una lista del compendio con ricerca e filtro per tier. */
export function PickerModal({
  title,
  items,
  onPick,
  onClose,
  empty,
  footer,
  initialTier,
}: {
  title: string
  items: PickerItem[]
  onPick: (id: string) => void
  onClose: () => void
  empty?: ReactNode
  footer?: ReactNode
  initialTier?: number
}) {
  const [query, setQuery] = useState('')
  const hasTiers = items.some((i) => i.tier)
  const [tier, setTier] = useState<number>(initialTier ?? 0)
  const [open, setOpen] = useState<string | null>(null)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items
      .filter((i) => !tier || i.tier === tier)
      .filter((i) => !q || i.title.toLowerCase().includes(q) || (i.detail ?? '').toLowerCase().includes(q) || (i.subtitle ?? '').toLowerCase().includes(q))
  }, [items, query, tier])

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="row">
        <input className="grow" autoFocus placeholder={t('Cerca…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        {hasTiers && (
          <select value={tier} onChange={(e) => setTier(parseInt(e.target.value, 10))} aria-label={t('Filtra per rango')}>
            <option value={0}>{t('Tutti i ranghi')}</option>
            {[1, 2, 3, 4].map((tierNum) => (
              <option key={tierNum} value={tierNum}>
                {t('Rango {tierNum}', { tierNum })}
              </option>
            ))}
          </select>
        )}
      </div>
      {items.length === 0 ? (
        <div className="empty">{empty ?? t('Nessun elemento.')}</div>
      ) : (
        <div className="stack tight" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {filtered.map((i) => (
            <div key={i.id} className="card" style={{ padding: '0.45rem 0.7rem', opacity: i.disabled ? 0.55 : 1 }}>
              <div className="row between">
                <span className="row tight">
                  <b>{i.title}</b>
                  {i.tier ? <span className="tag" title={t('Rango')}>R{i.tier}</span> : null}
                  {i.tags}
                </span>
                <span className="row tight">
                  {i.detail && (
                    <button className="small ghost" onClick={() => setOpen(open === i.id ? null : i.id)}>
                      {open === i.id ? t('Chiudi') : t('Dettagli')}
                    </button>
                  )}
                  <button className="small" disabled={i.disabled} onClick={() => onPick(i.id)}>
                    {t('Scegli')}
                  </button>
                </span>
              </div>
              {i.subtitle && <small className="muted">{i.subtitle}</small>}
              {open === i.id && i.detail && <p style={{ whiteSpace: 'pre-line', margin: '0.3rem 0 0' }}>{i.detail}</p>}
            </div>
          ))}
          {filtered.length === 0 && <p className="muted">{t('Nessun risultato.')}</p>}
        </div>
      )}
      {footer}
    </Modal>
  )
}
