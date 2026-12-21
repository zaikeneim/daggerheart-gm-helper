import { type ReactNode, useRef } from 'react'
import { ADVENTURE_ACCEPT, type AdventureFileState } from './useAdventureFile.ts'
import { t } from '../../i18n/i18n.ts'

/** Scelta del file dell'avventura: pulsante, pagine del PDF, avanzamento ed errori */
export function AdventureFileSource({ file, hasDraft, children }: { file: AdventureFileState; hasDraft: boolean; children?: ReactNode }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { pdf, range, setRange, busy } = file
  return (
    <>
      <div className="row between">
        {children}
        <button className="primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          {hasDraft || pdf ? t('Scegli un altro file…') : t('Scegli il file…')}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ADVENTURE_ACCEPT}
          hidden
          aria-label={t('File dell’avventura')}
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            void file.pick(picked)
          }}
        />
      </div>
      {pdf && (
        <div className="row tight">
          <small>
            <b>{pdf.name}</b> · {t('{pages} pagine. Scegli le pagine dell’avventura (salta schede dei personaggi, guide e mappe):', { pages: pdf.pages })}
          </small>
          <label>
            {t('da')}{' '}
            <input type="number" min={1} max={pdf.pages} value={range.from} style={{ width: '4.5rem' }} onChange={(e) => setRange({ ...range, from: Math.max(1, Math.min(pdf.pages, Number(e.target.value) || 1)) })} />
          </label>
          <label>
            a{' '}
            <input type="number" min={1} max={pdf.pages} value={range.to} style={{ width: '4.5rem' }} onChange={(e) => setRange({ ...range, to: Math.max(1, Math.min(pdf.pages, Number(e.target.value) || pdf.pages)) })} />
          </label>
          <button disabled={busy || range.from > range.to} onClick={() => void file.analysePdf(pdf, range.from, range.to)}>
            {hasDraft ? t('Rianalizza le pagine') : t('Analizza le pagine')}
          </button>
        </div>
      )}
      {busy && <small role="status">{file.progress || t('Lettura in corso…')}</small>}
      {file.error && <div className="callout fear">{file.error}</div>}
    </>
  )
}
