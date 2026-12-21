import { useState } from 'react'
import { Empty } from '../common.tsx'
import { useStore } from '../../store/useStore.ts'
import { dateTimeLabel } from '../../utils.ts'
import { CampaignHistoryModal, type HistoryModalInitial } from './CampaignHistoryModal.tsx'
import { DiaryImport } from './DiaryImport.tsx'
import { TranscriptModal } from './TranscriptModal.tsx'
import { CampaignJournalModal, EntryShareButtons } from './RecapShare.tsx'
import { SnapshotView } from './SnapshotView.tsx'
import { deleteBlob } from '../../storage/blobStore.ts'
import type { CampaignHistoryEntry } from '../../types.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { matchesHistory, recapSelection, selectedRecapIds } from '../../rules/campaignHistory.ts'
import { HistoryMarkdown } from '../HistoryMarkdown.tsx'
import { HistoryAttachments } from './HistoryAttachments.tsx'
import { historyCommandProblem, historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { notify } from '../ui/dialogStore.ts'
import { EntryStarsWishes, OpenWishesPanel } from './StarsWishes.tsx'
import { sessionFeedback } from '../../rules/starsWishes.ts'
import { t } from '../../i18n/i18n.ts'

export function CampaignHistoryPanel() {
  const history = useStore((s) => s.campaign.history ?? [])
  const campaignName = useStore((s) => s.campaign.name)
  const campaignFrameName = useStore((s) => s.campaign.frame?.name)
  const currentSession = useStore((s) => s.session)
  const playerScreen = useStore((s) => s.playerScreen)
  const { removeCampaignHistoryEntry, clearCampaignHistorySnapshot, setPlayerScreen } = useStore.getState()

  const [modalInitial, setModalInitial] = useState<HistoryModalInitial | null>(null)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [importOpen, setImportOpen] = useState(false)
  const [journalOpen, setJournalOpen] = useState(false)
  const [readingTranscriptEntryId, setReadingTranscriptEntryId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])

  const sorted = [...history].sort((a, b) => b.createdAt - a.createdAt)
  const tagCounts = new Map<string, number>()
  for (const entry of history) for (const tag of entry.tags ?? []) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
  const tags = [...tagCounts.entries()].sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b)).map(([tag]) => tag)
  const activeTags = selectedTags.filter((tag) => tagCounts.has(tag))
  const filtered = sorted.filter((entry) => matchesHistory(entry, query, activeTags))
  const hasAnyRecaps = history.some((e) => e.playerRecap.trim().length > 0)

  const readingTranscriptEntry = readingTranscriptEntryId
    ? (history.find((h) => h.id === readingTranscriptEntryId) ?? null)
    : null

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleNewEntry = () => {
    setModalInitial({
      session: currentSession,
      title: t('Sessione {currentSession}', { currentSession }),
      playerRecap: '',
      gmNotes: '',
    })
  }

  const handleEdit = (entry: CampaignHistoryEntry) => {
    setModalInitial({
      id: entry.id,
      session: entry.session,
      title: entry.title,
      playerRecap: entry.playerRecap,
      gmNotes: entry.gmNotes,
      tags: entry.tags,
    })
  }

  const handleDelete = async (entry: CampaignHistoryEntry) => {
    const campaignId = useStore.getState().activeCampaignId
    const expected = historyCommandStamp()
    if ((await confirmDialog({ title: t('Eliminare questa voce dello storico?'), confirmLabel: t('Elimina'), danger: true }))) {
      const changed = historyCommandProblem(expected)
      if (changed) return void notify(changed, { kind: 'warning' })
      if (useStore.getState().activeCampaignId !== campaignId) return
      if (entry.transcript?.blobKey) {
        deleteBlob(entry.transcript.blobKey).catch(() => undefined)
      }
      removeCampaignHistoryEntry(entry.id)
      // La manutenzione rimuove i file rimasti senza riferimenti anche nelle campagne archiviate.
    }
  }

  const togglePlayerScreenRecap = (entry: CampaignHistoryEntry) => {
    const current = useStore.getState().playerScreen
    const selected = selectedRecapIds(current)
    setPlayerScreen(recapSelection(current.showCampaignRecap && selected.includes(entry.id) ? selected.filter((id) => id !== entry.id) : [...selected, entry.id]))
  }

  return (
    <div className="stack">
      <div className="row between">
        <div className="stack tight">
          <h2>{t('Storico della campagna')}</h2>
          <small className="muted">
            {t('Archivio cronologico delle sessioni ed eventi importanti. Lo storico è interamente privato al GM finché non selezioni un recap da proiettare sul secondo schermo.')}
          </small>
        </div>
        <div className="row tight">
          {hasAnyRecaps && (
            <button
              className="ghost"
              onClick={() => setJournalOpen(true)}
              title={t('Esporta o stampa il diario completo della campagna')}
            >
              <Icon name="book" />{' '}{t('Diario della campagna…')}
            </button>
          )}
          <button className="ghost" onClick={() => setImportOpen(true)} title={t('Importa il diario delle sessioni da Word, PDF o testo')}>
            <Icon name="text" />{' '}{t('Importa diario…')}
          </button>
          <button className="primary" onClick={handleNewEntry}>
            {t('+ Nuova voce nello storico')}
          </button>
        </div>
      </div>

      <OpenWishesPanel />

      {history.length > 0 && <div className="row">
        <label>{t('Cerca nello storico')}{' '}<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Sessione, titolo, recap, note o tag')} /></label>
        {tags.length > 0 && (
          <div className="row tight" role="group" aria-labelledby="history-tag-filter">
            <small id="history-tag-filter">{t('Filtra per tag')}</small>
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={activeTags.includes(tag) ? 'small active' : 'small ghost'}
                aria-pressed={activeTags.includes(tag)}
                onClick={() => setSelectedTags(activeTags.includes(tag) ? activeTags.filter((value) => value !== tag) : [...activeTags, tag])}
              >
                {tag}
              </button>
            ))}
            {activeTags.length > 0 && <button type="button" className="small ghost" onClick={() => setSelectedTags([])}>{t('Tutti i tag')}</button>}
          </div>
        )}
        <small className="muted">{t('{filteredCount} di {historyCount} voci · ricerca privata', { filteredCount: filtered.length, historyCount: history.length })}</small>
      </div>}
      {history.length > 0 && filtered.length === 0 && <p role="status">{t('Nessuna voce corrisponde ai filtri.')}</p>}
      {history.length === 0 ? (
        <Empty>
          {t('Nessuna sessione archiviata nello storico.')}
          <br />
          {t('Usa lo storico per documentare le sessioni separando con chiarezza il recap condivisibile con i giocatori dai tuoi appunti e segreti privati.')}
          <div className="row tight" style={{ marginTop: '0.8rem', justifyContent: 'center' }}>
            <button className="primary" onClick={handleNewEntry}>
              {t('+ Crea la prima voce')}
            </button>
            <button className="ghost" onClick={() => setImportOpen(true)}>
              <Icon name="text" />{' '}{t('Importa diario…')}
            </button>
          </div>
        </Empty>
      ) : (
        <div className="stack" style={{ gap: '1rem' }}>
          {filtered.map((entry) => {
            const isOnPlayerScreen = playerScreen.showCampaignRecap && selectedRecapIds(playerScreen).includes(entry.id)
            const hasGmNotes = entry.gmNotes.trim().length > 0
            const hasRecap = entry.playerRecap.trim().length > 0
            const isExpanded = expandedIds[entry.id] ?? true

            return (
              <article key={entry.id} className="panel stack" style={{ position: 'relative' }}>
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                  <div className="stack tight" style={{ cursor: 'pointer' }} onClick={() => toggleExpand(entry.id)}>
                    <div className="row tight">
                      <span className="tag" style={{ fontWeight: 600 }}>
                        {t('Sessione {session}', { session: entry.session })}
                      </span>
                      <h3 style={{ margin: 0, fontSize: '1.2rem' }}>{entry.title}</h3>
                      {(entry.tags ?? []).map((value) => <span key={value} className="tag">{value}</span>)}
                    </div>
                    <small className="muted">
                      {t('Aggiornato: {dateTimeLabel}', { dateTimeLabel: dateTimeLabel(entry.updatedAt) })}
                      {entry.updatedAt !== entry.createdAt && t(' (creato {dateTimeLabel})', { dateTimeLabel: dateTimeLabel(entry.createdAt) })}
                    </small>
                  </div>

                  <div className="row tight" style={{ alignItems: 'center' }}>
                    {isOnPlayerScreen && (
                      <span className="tag" style={{ background: 'var(--hope-dim)', borderColor: 'var(--hope)', color: 'var(--hope)' }}>
                        <Icon name="screen" />{' '}{t('Sullo schermo giocatori')}
                      </span>
                    )}
                    {entry.transcript && (
                      <span
                        className="tag"
                        style={{ cursor: 'pointer' }}
                        title={t('Trascrizione salvata: {sourceSessionName} (importata {dateTimeLabel})', { sourceSessionName: entry.transcript.sourceSessionName, dateTimeLabel: dateTimeLabel(entry.transcript.importedAt) })}
                        onClick={(e) => {
                          e.stopPropagation()
                          setReadingTranscriptEntryId(entry.id)
                        }}
                      >
                        <Icon name="text" />{' '}{t('Trascrizione')}
                      </span>
                    )}
                    {hasGmNotes && (
                      <span className="tag" title={t('Contiene appunti riservati al GM')}>
                        <Icon name="lock" />{' '}{t('Note GM')}
                      </span>
                    )}
                    {sessionFeedback(entry) && (
                      <span className="tag" title={t('Stelle e desideri raccolti a fine sessione')}><Icon name="star" />{' '}{t('Stelle e desideri')}</span>
                    )}
                    {entry.snapshot && (
                      <span className="tag" title={t('Contiene l\'istantanea dello stato del tavolo a fine sessione')}>
                        <Icon name="camera" />{' '}{t('Istantanea')}
                      </span>
                    )}
                    <button className="small ghost" onClick={() => toggleExpand(entry.id)}>
                      {isExpanded ? t('▲ Riduci') : t('▼ Espandi')}
                    </button>
                  </div>
                </div>

                {isExpanded ? (
                  <div className="stack" style={{ gap: '0.8rem', marginTop: '0.4rem' }}>
                    <div className="stack tight">
                      <b style={{ color: 'var(--hope)' }}>{t('Recap per i giocatori')}</b>
                      {hasRecap ? (
                        <div style={{ background: 'var(--panel-2)', padding: '0.7rem 0.9rem', borderRadius: 'var(--radius)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                          <HistoryMarkdown text={entry.playerRecap} />
                        </div>
                      ) : (
                        <small className="muted">{t('Nessun recap per i giocatori inserito per questa sessione.')}</small>
                      )}
                    </div>

                    {hasGmNotes && (
                      <div className="stack tight" style={{ borderLeft: '3px solid #ff7b72', paddingLeft: '0.8rem' }}>
                        <div className="row tight">
                          <b style={{ color: '#ff7b72' }}><Icon name="lock" />{' '}{t('Appunti privati del GM')}</b>
                          <small className="muted">{t('(mai visibili ai giocatori)')}</small>
                        </div>
                        <div style={{ background: 'var(--bg-2)', padding: '0.7rem 0.9rem', borderRadius: 'var(--radius)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                          <HistoryMarkdown text={entry.gmNotes} />
                        </div>
                      </div>
                    )}

                    <EntryStarsWishes entry={entry} />
                    <HistoryAttachments entry={entry} />
                    {entry.snapshot && (
                      <SnapshotView
                        snapshot={entry.snapshot}
                        prevSnapshot={
                          sorted
                            .filter(
                              (e) =>
                                e.id !== entry.id &&
                                e.snapshot &&
                                (e.session < entry.session || (e.session === entry.session && e.createdAt < entry.createdAt)),
                            )
                            .sort((a, b) => b.session - a.session || b.createdAt - a.createdAt)[0]?.snapshot
                        }
                        onClear={() => clearCampaignHistorySnapshot(entry.id)}
                      />
                    )}
                  </div>
                ) : (
                  <div className="muted" style={{ fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {hasRecap ? entry.playerRecap : t('(Nessun recap per i giocatori)')}
                  </div>
                )}

                <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: '0.6rem', marginTop: '0.4rem' }}>
                  <div className="row tight" style={{ flexWrap: 'wrap' }}>
                    {hasRecap && (
                      <button
                        className={isOnPlayerScreen ? 'ghost' : 'small'}
                        onClick={() => togglePlayerScreenRecap(entry)}
                      >
                        {isOnPlayerScreen ? <><Icon name="close" />{' '}{t('Togli dallo schermo')}</> : <><Icon name="screen" />{' '}{t('Mostra ai giocatori')}</>}
                      </button>
                    )}
                    {hasRecap && <EntryShareButtons entry={entry} />}
                    {entry.transcript && (
                      <button
                        className="small ghost"
                        onClick={() => setReadingTranscriptEntryId(entry.id)}
                        title={t('Leggi la trascrizione integrale con parlanti e timestamp')}
                      >
                        <Icon name="text" />{' '}{t('Leggi trascrizione')}
                      </button>
                    )}
                  </div>
                  <div className="row tight">
                    <button className="small" onClick={() => handleEdit(entry)}>
                      {t('Modifica')}
                    </button>
                    <button className="small ghost" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(entry)}>
                      {t('Elimina')}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {modalInitial && (
        <CampaignHistoryModal
          initial={modalInitial}
          onClose={() => setModalInitial(null)}
        />
      )}

      {importOpen && (
        <DiaryImport onClose={() => setImportOpen(false)} onImported={() => setImportOpen(false)} />
      )}

      {readingTranscriptEntry && (
        <TranscriptModal
          entry={readingTranscriptEntry}
          onClose={() => setReadingTranscriptEntryId(null)}
          onUnlink={() => setReadingTranscriptEntryId(null)}
        />
      )}

      {journalOpen && (
        <CampaignJournalModal
          campaignName={campaignName}
          campaignFrameName={campaignFrameName}
          entries={sorted}
          onClose={() => setJournalOpen(false)}
        />
      )}
    </div>
  )
}
