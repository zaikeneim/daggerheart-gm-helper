import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from '../common.tsx'
import { groupConsecutiveTurns, type SavedTranscript } from '../../import/savedTranscript.ts'
import { deleteBlob, getBlob } from '../../storage/blobStore.ts'
import { useStore } from '../../store/useStore.ts'
import { dateTimeLabel, msToTime } from '../../utils.ts'
import type { CampaignHistoryEntry } from '../../types.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

interface StoredTranscriptPayload {
  package: SavedTranscript
  speakerMap: Record<string, string>
}

export function TranscriptModal({
  entry,
  onClose,
  onUnlink,
}: {
  entry: CampaignHistoryEntry
  onClose: () => void
  onUnlink?: () => void
}) {
  const pcs = useStore((s) => s.pcs)
  const { updateCampaignHistoryEntry } = useStore.getState()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [payload, setPayload] = useState<StoredTranscriptPayload | null>(null)
  const [search, setSearch] = useState('')
  const [speakerFilter, setSpeakerFilter] = useState<string>('all')
  // passaggi già portati negli appunti o nel riassunto (chiave: campo + inizio del gruppo)
  const [noted, setNoted] = useState<Set<string>>(new Set())

  /** Aggiunge un passaggio agli appunti del GM o al riassunto per i giocatori della voce dello storico */
  function addToNotes(field: 'gmNotes' | 'playerRecap', line: string, key: string) {
    const fresh = useStore.getState().campaign.history.find((h) => h.id === entry.id) ?? entry
    const current = fresh[field].trimEnd()
    updateCampaignHistoryEntry(entry.id, { [field]: current ? `${current}
${line}` : line })
    setNoted((n) => new Set([...n, `${field}:${key}`]))
  }

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!entry.transcript?.blobKey) {
        setError(t('Nessuna chiave di archiviazione associata a questa trascrizione.'))
        setLoading(false)
        return
      }

      try {
        const blob = await getBlob(entry.transcript.blobKey)
        if (cancelled) return

        if (!blob) {
          setError(t('Il file della trascrizione non è stato trovato nell\'archivio locale IndexedDB di questo browser.'))
          setLoading(false)
          return
        }

        const text = await blob.text()
        const data = JSON.parse(text) as StoredTranscriptPayload
        setPayload(data)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('Errore nel caricamento della trascrizione.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [entry.transcript?.blobKey])

  const resolveSpeaker = useCallback(
    (speakerId: string, fallbackName?: string): { label: string; isGm: boolean; isPc: boolean } => {
      const mapped = payload?.speakerMap[speakerId] ?? entry.transcript?.speakerMap[speakerId] ?? 'unknown'

      if (mapped === 'gm') {
        return { label: 'GM', isGm: true, isPc: false }
      }
      if (mapped.startsWith('pc:')) {
        const pcId = mapped.slice(3)
        const pc = pcs.find((p) => p.id === pcId)
        return { label: pc?.name || 'PG', isGm: false, isPc: true }
      }
      if (mapped.startsWith('other:')) {
        return { label: mapped.slice(6), isGm: false, isPc: false }
      }

      return { label: fallbackName || speakerId, isGm: false, isPc: false }
    },
    [payload?.speakerMap, entry.transcript?.speakerMap, pcs],
  )

  const filteredTurns = useMemo(() => {
    if (!payload) return []
    const term = search.trim().toLowerCase()

    return payload.package.turns.filter((turn) => {
      if (speakerFilter !== 'all' && turn.speakerId !== speakerFilter) {
        return false
      }
      if (!term) return true
      const spk = resolveSpeaker(turn.speakerId, turn.speakerName)
      return turn.text.toLowerCase().includes(term) || spk.label.toLowerCase().includes(term)
    })
  }, [payload, search, speakerFilter, resolveSpeaker])

  const groups = useMemo(() => {
    return groupConsecutiveTurns(filteredTurns)
  }, [filteredTurns])

  const handleUnlink = async () => {
    if (!(await confirmDialog({ title: t('Eliminare la trascrizione di questa sessione?'), message: t('Il testo completo viene cancellato anche dall’archivio del browser.'), confirmLabel: t('Elimina'), danger: true }))) {
      return
    }

    if (entry.transcript?.blobKey) {
      await deleteBlob(entry.transcript.blobKey).catch(() => undefined)
    }

    updateCampaignHistoryEntry(entry.id, { transcript: undefined })
    onUnlink?.()
    onClose()
  }

  return (
    <Modal title={t('Trascrizione: {title}', { title: entry.title })} onClose={onClose} wide>
      <div className="stack" style={{ gap: '1rem', maxHeight: '78vh' }}>
        {/* Intestazione metadati */}
        {entry.transcript && (
          <div className="panel row between" style={{ background: 'var(--panel-2)', padding: '0.6rem 0.9rem' }}>
            <div className="stack tight">
              <div className="row tight">
                <span className="tag" style={{ background: 'var(--hope-dim)', color: 'var(--hope)' }}>
                  {t('Trascrizione salvata')}
                </span>
                <b>{entry.transcript.sourceSessionName}</b>
              </div>
              <small className="muted">
                {t('Importata il {dateTimeLabel}', { dateTimeLabel: dateTimeLabel(entry.transcript.importedAt) })}
                {payload && t(' · {turnsCount} turni di parlato', { turnsCount: payload.package.turns.length })}
                {payload?.package.session.durationMs !== undefined && t(' · Durata: {msToTime}', { msToTime: msToTime(payload.package.session.durationMs) })}
              </small>
            </div>

            <div className="row tight">
              <button className="small ghost" style={{ color: 'var(--danger)' }} onClick={handleUnlink}>
                {t('Rimuovi trascrizione')}
              </button>
            </div>
          </div>
        )}

        {/* Ricerca e Filtri */}
        <div className="row" style={{ gap: '0.5rem' }}>
          <input
            className="grow"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Cerca parole o parlanti nella trascrizione…')}
          />
          <select
            value={speakerFilter}
            onChange={(e) => setSpeakerFilter(e.target.value)}
            style={{ minWidth: '180px' }}
            aria-label={t('Filtra per parlante')}
          >
            <option value="all">{t('Tutti i parlanti')}</option>
            {payload?.package.speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {resolveSpeaker(s.id, s.name).label}
              </option>
            ))}
          </select>
          {(search || speakerFilter !== 'all') && (
            <button
              className="small ghost"
              onClick={() => {
                setSearch('')
                setSpeakerFilter('all')
              }}
            >
              {t('Reimposta')}
            </button>
          )}
        </div>

        {/* Contenuto trascrizione */}
        {loading && <p className="muted">{t('Caricamento trascrizione da IndexedDB…')}</p>}
        {error && <div className="callout danger">{error}</div>}

        {!loading && !error && payload && (
          <div
            className="stack"
            style={{
              overflowY: 'auto',
              maxHeight: '52vh',
              paddingRight: '0.4rem',
              gap: '0.8rem',
            }}
          >
            {groups.length === 0 ? (
              <p className="muted" style={{ textAlign: 'center', padding: '2rem 0' }}>
                {t('Nessun turno trovato per la ricerca "{search}', { search })}".
              </p>
            ) : (
              groups.map((grp, idx) => {
                const spk = resolveSpeaker(grp.speakerId, grp.speakerName)
                const timeString =
                  grp.startMs !== undefined
                    ? msToTime(grp.startMs) + (grp.endMs !== undefined ? ` - ${msToTime(grp.endMs)}` : '')
                    : null

                return (
                  <article
                    key={idx}
                    className="stack tight"
                    style={{
                      background: spk.isGm ? 'var(--bg-2)' : 'var(--panel)',
                      border: '1px solid var(--line)',
                      borderLeft: spk.isGm || spk.isPc ? '3px solid var(--hope)' : '3px solid var(--line)',
                      borderRadius: 'var(--radius)',
                      padding: '0.6rem 0.9rem',
                    }}
                  >
                    <div className="row between" style={{ fontSize: '0.85rem' }}>
                      <b style={{ color: spk.isGm || spk.isPc ? 'var(--hope)' : 'inherit' }}>
                        {spk.isGm && <Icon name="session-gm-move" />} {spk.isPc && <Icon name="resource-experience" />}
                        {spk.label}
                      </b>
                      <span className="row tight">
                        {timeString && <span className="muted" style={{ fontFamily: 'var(--font-mono)' }}>{timeString}</span>}
                        {(['gmNotes', 'playerRecap'] as const).map((field) => {
                          const key = `${grp.startMs ?? idx}-${grp.speakerId}`
                          const done = noted.has(`${field}:${key}`)
                          const line = `${grp.startMs !== undefined ? `[${msToTime(grp.startMs)}] ` : ''}${spk.label}: ${grp.turns.map((item) => item.text).join(' ')}`
                          return (
                            <button
                              key={field}
                              className="small ghost"
                              disabled={done}
                              onClick={() => addToNotes(field, line, key)}
                              title={field === 'gmNotes' ? t('Aggiungi il passaggio agli appunti del GM della sessione') : t('Aggiungi il passaggio al riassunto per i giocatori')}
                            >
                              {done ? <Icon name="check" /> : <Icon name="forward" />} {field === 'gmNotes' ? t('Appunti GM') : t('Riassunto')}
                            </button>
                          )
                        })}
                      </span>
                    </div>

                    <div style={{ lineHeight: 1.5, fontSize: '1rem', whiteSpace: 'pre-wrap' }}>
                      {grp.turns.map((item) => item.text).join('\n')}
                    </div>
                  </article>
                )
              })
            )}
          </div>
        )}

        <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: '0.6rem' }}>
          <small className="muted">
            <Icon name="lock" />{' '}{t('La trascrizione completa è visibile solo al GM e non raggiunge mai lo schermo giocatori.')}
          </small>
          <button className="primary" onClick={onClose}>
            {t('Chiudi')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
