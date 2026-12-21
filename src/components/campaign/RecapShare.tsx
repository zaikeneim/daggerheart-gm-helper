import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Field, Modal, NumberField } from '../common.tsx'
import { formatEntryTitle, journalMarkdown, recapToMarkdown, recapToText } from '../../rules/recapExport.ts'
import { copyText, downloadText } from '../../utils.ts'
import type { CampaignHistoryEntry } from '../../types.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

export function EntryShareButtons({ entry }: { entry: CampaignHistoryEntry }) {
  const [copiedKind, setCopiedKind] = useState<'text' | 'md' | null>(null)
  const [fallbackText, setFallbackText] = useState<string | null>(null)

  const hasRecap = entry.playerRecap.trim().length > 0
  if (!hasRecap) return null

  const handleCopyText = async () => {
    const text = recapToText(entry)
    const ok = await copyText(text)
    if (ok) {
      setCopiedKind('text')
      setTimeout(() => setCopiedKind(null), 2000)
    } else {
      setFallbackText(text)
    }
  }

  const handleCopyMd = async () => {
    const md = recapToMarkdown(entry)
    const ok = await copyText(md)
    if (ok) {
      setCopiedKind('md')
      setTimeout(() => setCopiedKind(null), 2000)
    } else {
      setFallbackText(md)
    }
  }

  return (
    <>
      <div className="row tight">
        <button
          className="small ghost"
          onClick={handleCopyText}
          title={t('Copia per la chat (WhatsApp, Telegram o email)')}
        >
          {copiedKind === 'text' ? <><Icon name="check" />{' '}{t('Copiato!')}</> : <><Icon name="chat" />{' '}{t('Copia per chat')}</>}
        </button>
        <button
          className="small ghost"
          onClick={handleCopyMd}
          title={t('Copia in Markdown (per Discord o Obsidian)')}
        >
          {copiedKind === 'md' ? <><Icon name="check" />{' '}{t('Copiato!')}</> : <><Icon name="copy" />{' '}{t('Markdown')}</>}
        </button>
      </div>

      {fallbackText && (
        <Modal title={t('Copia testo del recap')} onClose={() => setFallbackText(null)}>
          <div className="stack" style={{ gap: '0.8rem' }}>
            <small className="muted">
              {t('Gli appunti automatici non sono disponibili in questa finestra. Premi')}{' '}<b>{t('Ctrl+C')}</b>{' '}{t('(o Cmd+C) per copiare il testo selezionato:')}
            </small>
            <textarea
              readOnly
              rows={8}
              value={fallbackText}
              autoFocus
              onFocus={(e) => e.target.select()}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.9rem' }}
            />
            <div className="row end">
              <button className="primary" onClick={() => setFallbackText(null)}>
                {t('Chiudi')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function CampaignJournalModal({
  campaignName,
  campaignFrameName,
  entries,
  onClose,
}: {
  campaignName: string
  campaignFrameName?: string
  entries: CampaignHistoryEntry[]
  onClose: () => void
}) {
  const recapEntries = useMemo(() => {
    return entries.filter((e) => e.playerRecap.trim().length > 0)
  }, [entries])

  const sessionNumbers = useMemo(() => {
    return recapEntries.map((e) => e.session).sort((a, b) => a - b)
  }, [recapEntries])

  const minSession = sessionNumbers[0] ?? 1
  const maxSession = sessionNumbers[sessionNumbers.length - 1] ?? 1

  const [rangeMode, setRangeMode] = useState<'all' | 'custom'>('all')
  const [fromSession, setFromSession] = useState(minSession)
  const [toSession, setToSession] = useState(maxSession)
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [copied, setCopied] = useState(false)
  const [fallbackText, setFallbackText] = useState<string | null>(null)

  const selectedEntries = useMemo(() => {
    return recapEntries.filter((e) => {
      if (rangeMode === 'custom') {
        if (e.session < fromSession || e.session > toSession) return false
      }
      return true
    })
  }, [recapEntries, rangeMode, fromSession, toSession])

  const sortedSelectedEntries = useMemo(() => {
    return [...selectedEntries].sort((a, b) => {
      return order === 'asc' ? a.session - b.session : b.session - a.session
    })
  }, [selectedEntries, order])

  const markdown = useMemo(() => {
    return journalMarkdown(campaignName, selectedEntries, {
      from: rangeMode === 'custom' ? fromSession : undefined,
      to: rangeMode === 'custom' ? toSession : undefined,
      order,
    })
  }, [campaignName, selectedEntries, rangeMode, fromSession, toSession, order])

  const handleCopy = async () => {
    const ok = await copyText(markdown)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } else {
      setFallbackText(markdown)
    }
  }

  const handleDownload = () => {
    const safeName = (campaignName.trim() || 'campagna')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/gi, '_')
      .replace(/_+/g, '_')
    downloadText(`${safeName}_diario.md`, markdown, 'text/markdown;charset=utf-8')
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <>
      <Modal title={t('Diario della campagna')} onClose={onClose} wide>
        <div className="stack" style={{ gap: '1rem' }}>
          <div className="stack tight">
            <small className="muted">
              {t('Esporta o stampa la cronologia dei recap per i giocatori. Le note private del GM, le istantanee e le trascrizioni non sono mai incluse.')}
            </small>
            {campaignFrameName && (
              <small className="muted">
                {t('Ambientazione:')}{' '}<b>{campaignFrameName}</b>
              </small>
            )}
          </div>

          {recapEntries.length === 0 ? (
            <p className="muted" style={{ padding: '1.5rem 0', textAlign: 'center' }}>
              {t('Nessun recap compilato nello storico. Aggiungi un recap a una o più sessioni per creare il diario della campagna.')}
            </p>
          ) : (
            <>
              {/* Opzioni di filtro e ordine */}
              <div className="grid two" style={{ gap: '0.8rem' }}>
                <Field label={t('Sessioni da includere')}>
                  <select
                    value={rangeMode}
                    onChange={(e) => setRangeMode(e.target.value as 'all' | 'custom')}
                  >
                    <option value="all">{t('Tutte le sessioni con recap ({recapEntriesCount})', { recapEntriesCount: recapEntries.length })}</option>
                    <option value="custom">{t('Intervallo personalizzato…')}</option>
                  </select>
                </Field>

                <Field label={t('Ordine cronologico')}>
                  <select
                    value={order}
                    onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')}
                  >
                    <option value="asc">{t('Dalla prima all\'ultima (cronologico)')}</option>
                    <option value="desc">{t('Dall\'ultima alla prima (inverso)')}</option>
                  </select>
                </Field>
              </div>

              {rangeMode === 'custom' && (
                <div className="grid two" style={{ gap: '0.8rem' }}>
                  <NumberField
                    label={t('Dalla sessione')}
                    value={fromSession}
                    min={1}
                    max={toSession}
                    onChange={setFromSession}
                  />
                  <NumberField
                    label={t('Alla sessione')}
                    value={toSession}
                    min={fromSession}
                    max={maxSession + 10}
                    onChange={setToSession}
                  />
                </div>
              )}

              {/* Anteprima contatore */}
              <div className="panel tight" style={{ background: 'var(--panel-2)', padding: '0.6rem 0.9rem' }}>
                <small className="muted">
                  {selectedEntries.length === 0 ? (
                    <span style={{ color: 'var(--danger)' }}>{t('Nessuna sessione trovata nell\'intervallo selezionato.')}</span>
                  ) : (
                    <span>
                      <b>{selectedEntries.length}</b>{' '}{t('sessioni selezionate su {recapEntriesCount} totali.', { recapEntriesCount: recapEntries.length })}
                    </span>
                  )}
                </small>
              </div>

              {/* Anteprima Markdown scrollabile */}
              <div className="stack tight">
                <small className="muted">{t('Anteprima del testo Markdown:')}</small>
                <textarea
                  readOnly
                  rows={9}
                  value={markdown}
                  style={{
                    width: '100%',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    background: 'var(--bg-2)',
                  }}
                />
              </div>

              {/* Barra delle azioni */}
              <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: '0.8rem' }}>
                <div className="row tight">
                  <button
                    className="primary"
                    disabled={selectedEntries.length === 0}
                    onClick={handleCopy}
                    title={t('Copia l\'intero diario in Markdown negli appunti')}
                  >
                    {copied ? <><Icon name="check" />{' '}{t('Copiato!')}</> : <><Icon name="copy" />{' '}{t('Copia Markdown')}</>}
                  </button>
                  <button
                    disabled={selectedEntries.length === 0}
                    onClick={handleDownload}
                    title={t('Scarica il diario come file .md')}
                  >
                    <Icon name="download" />{' '}{t('Scarica .md')}
                  </button>
                  <button
                    disabled={selectedEntries.length === 0}
                    onClick={handlePrint}
                    title={t('Stampa o salva come PDF tramite la stampa del browser')}
                  >
                    <Icon name="print" />{' '}{t('Stampa / Salva PDF')}
                  </button>
                </div>
                <button className="ghost" onClick={onClose}>
                  {t('Chiudi')}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Modale fallback se Clipboard API è bloccata */}
      {fallbackText && (
        <Modal title={t('Copia diario in Markdown')} onClose={() => setFallbackText(null)}>
          <div className="stack" style={{ gap: '0.8rem' }}>
            <small className="muted">
              {t('Gli appunti automatici non sono disponibili in questa finestra. Premi')}{' '}<b>{t('Ctrl+C')}</b>{' '}{t('per copiare:')}
            </small>
            <textarea
              readOnly
              rows={12}
              value={fallbackText}
              autoFocus
              onFocus={(e) => e.target.select()}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.85rem' }}
            />
            <div className="row end">
              <button className="primary" onClick={() => setFallbackText(null)}>
                {t('Chiudi')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Contenitore invisibile a schermo, renderizzato a livello body per la stampa pulita (@media print) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="print-only">
            <header style={{ marginBottom: '2rem', borderBottom: '2px solid #222', paddingBottom: '1rem' }}>
              <h1 style={{ margin: '0 0 0.4rem 0', fontSize: '2rem', color: '#000' }}>
                {t('Diario della campagna:')}{' '}{campaignName.trim() || t('Campagna')}
              </h1>
              {campaignFrameName && (
                <p style={{ margin: 0, fontStyle: 'italic', color: '#555', fontSize: '1.1rem' }}>
                  {t('Ambientazione: {campaignFrameName}', { campaignFrameName })}
                </p>
              )}
            </header>
            <main>
              {sortedSelectedEntries.map((entry) => (
                <article key={entry.id} className="print-entry">
                  <h2>{formatEntryTitle(entry.session, entry.title)}</h2>
                  <div className="print-recap">{entry.playerRecap}</div>
                </article>
              ))}
            </main>
          </div>,
          document.body,
        )}
    </>
  )
}
