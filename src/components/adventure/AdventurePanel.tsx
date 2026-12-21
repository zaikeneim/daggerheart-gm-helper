import { useEffect, useState } from 'react'
import { adventureToMarkdown, sceneNotesToMarkdown } from '../../import/adventure/toMarkdown.ts'
import { adventureFileName, bestiaryFor, libraryEntryOf } from '../../rules/adventure.ts'
import { loadAdventure, saveAdventure } from '../../storage/adventureStore.ts'
import { useStore } from '../../store/useStore.ts'
import type { Adventure, CampaignAdventure } from '../../types.ts'
import { downloadText } from '../../utils.ts'
import { Empty } from '../common.tsx'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import type { AdventureProgress, ApplyEdit } from './AdventureEditor.tsx'
import { AdventureGroup } from './AdventureGroup.tsx'
import { AdventureImport } from './AdventureImport.tsx'
import { AdventureLibrary } from './AdventureLibrary.tsx'
import { AdventureReader } from './AdventureReader.tsx'
import { AdventureUpdate } from './AdventureUpdate.tsx'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

const NO_ADVENTURES: CampaignAdventure[] = []

const STATUS_LABEL: Record<CampaignAdventure['status'], string> = { active: t('In corso'), planned: t('Da giocare'), done: t('Conclusa') }

type Loaded = { id: string; adventure: Adventure | null } | null
type Dialog = 'import' | 'library' | 'update' | null

const progressOf = (link: CampaignAdventure): AdventureProgress => ({ currentSceneId: link.currentSceneId, playedSceneIds: link.playedSceneIds, sceneNotes: link.sceneNotes })
const MARKDOWN = 'text/markdown;charset=utf-8'

/** Tab "Avventura" della campagna: elenco, importazione, archivio, lettura e correzioni */
export function AdventurePanel() {
  const links = useStore((s) => s.campaign.adventures ?? NO_ADVENTURES)
  const libraryCount = useStore((s) => s.adventureLibrary.length)
  const { updateCampaignAdventure, removeCampaignAdventure } = useStore.getState()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [openId, setOpenId] = useState<string | null>(() => links.find((l) => l.status === 'active')?.adventureId ?? links[0]?.adventureId ?? null)
  const [loaded, setLoaded] = useState<Loaded>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [undo, setUndo] = useState<{ adventure: Adventure; progress: AdventureProgress }[]>([])

  useEffect(() => {
    if (!openId) return
    let cancelled = false
    loadAdventure(openId)
      .then((adventure) => {
        if (!cancelled) setLoaded({ id: openId, adventure })
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoaded({ id: openId, adventure: null })
          setError(e instanceof Error ? e.message : String(e))
        }
      })
    return () => {
      cancelled = true
    }
  }, [openId])

  const openLink = links.find((l) => l.adventureId === openId) ?? null
  const doc = loaded && loaded.id === openId ? loaded.adventure : undefined

  const open = (id: string | null) => {
    setOpenId(id)
    setEditing(false)
    setUndo([])
  }

  /** Salva il documento corretto e ne aggiorna la copia in campagna e nell'archivio */
  function persist(next: Adventure, link: CampaignAdventure) {
    setLoaded({ id: next.id, adventure: next })
    saveAdventure(next).catch((e: unknown) => notify(t('Modifica non salvata: {e}', { e: e instanceof Error ? e.message : String(e) }), { kind: 'error' }))
    if (next.title !== link.title || next.shareable !== link.shareable) updateCampaignAdventure(next.id, { title: next.title, shareable: next.shareable })
    useStore.getState().upsertLibraryAdventure(libraryEntryOf(next))
  }

  const apply: ApplyEdit = (next, progress) => {
    if (!doc || !openLink) return
    setUndo((u) => [...u.slice(-29), { adventure: doc, progress: progressOf(openLink) }])
    persist(next, openLink)
    if (progress) updateCampaignAdventure(openLink.adventureId, progress)
  }

  function undoLast() {
    const last = undo.at(-1)
    if (!last || !openLink) return
    setUndo((u) => u.slice(0, -1))
    persist(last.adventure, openLink)
    updateCampaignAdventure(openLink.adventureId, last.progress)
  }

  async function remove(link: CampaignAdventure) {
    const ok = await confirmDialog({
      title: t('Togliere «{title}» dalla campagna?', { title: link.title }),
      message: t('Avanzamento e appunti delle scene in questa campagna andranno persi. Il documento resta nell’archivio del browser: lo puoi riaggiungere da «Dall’archivio…».'),
      confirmLabel: t('Togli dalla campagna'),
      danger: true,
    })
    if (!ok) return
    const templates = link.adversaryIds.length + link.environmentIds.length
    const removeTemplates =
      templates > 0 &&
      (await confirmDialog({
        title: t('Togliere anche {templates} schede dal bestiario?', { templates }),
        message: t('Sono gli avversari e gli ambienti importati con l’avventura. Scegli «Tieni le schede» se ti servono ancora.'),
        confirmLabel: t('Togli le schede'),
        cancelLabel: t('Tieni le schede'),
      }))
    const store = useStore.getState()
    const stored = await loadAdventure(link.adventureId).catch(() => null)
    if (stored) {
      // l'archivio conserva le schede per riaggiungere l'avventura anche dopo averle tolte dal bestiario
      if (!stored.bestiary) await saveAdventure({ ...stored, bestiary: bestiaryFor(stored, store) }).catch(() => undefined)
      store.upsertLibraryAdventure(libraryEntryOf(stored))
    }
    removeCampaignAdventure(link.adventureId, { removeTemplates })
    if (openId === link.adventureId) open(null)
    notify(t('«{title}» tolta dalla campagna: resta nell’archivio.', { title: link.title }), { kind: 'success' })
  }

  function exportMarkdown(adventure: Adventure) {
    const { adversaries, environments } = useStore.getState()
    downloadText(adventureFileName(adventure.title), adventureToMarkdown(adventure, bestiaryFor(adventure, { adversaries, environments })), MARKDOWN)
  }

  const headerActions = (
    <span className="row tight">
      {libraryCount > 0 && <button onClick={() => setDialog('library')}>{t('Dall’archivio…')}</button>}
      <button className="primary" onClick={() => setDialog('import')}>
        {t('Importa avventura…')}
      </button>
    </span>
  )

  return (
    <div className="stack">
      <div className="row between">
        <h2>{t('Avventure')}</h2>
        {headerActions}
      </div>

      {links.length === 0 ? (
        <Empty>
          {t('Nessuna avventura. Il modello di campagna dà tono e temi; un’avventura porta scene, PNG, luoghi e avversari pronti.')}
          <br />
          {t('Importa un PDF, un documento Word (.docx) o Markdown (.md): l’app ne riconosce la struttura e ti fa controllare tutto prima di salvarlo.')}
          {libraryCount > 0 && (
            <>
              <br />
              {t('Quelle già importate in questo browser sono nell’archivio.')}
            </>
          )}
          <div className="row tight" style={{ marginTop: '0.6rem', justifyContent: 'center' }}>
            {headerActions}
          </div>
        </Empty>
      ) : (
        <div className="row tight">
          {links.map((l) => (
            <div key={l.adventureId} className={`panel row tight ${l.adventureId === openId ? 'adventure-card-open' : ''}`}>
              <button className="ghost" onClick={() => open(l.adventureId)} aria-pressed={l.adventureId === openId}>
                <b>{l.title}</b>
              </button>
              <select
                value={l.status}
                onChange={(e) => updateCampaignAdventure(l.adventureId, { status: e.target.value as CampaignAdventure['status'] })}
                aria-label={t('Stato di {title}', { title: l.title })}
              >
                {(Object.keys(STATUS_LABEL) as CampaignAdventure['status'][]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <small className="muted">
                {t('{playedSceneIdsCount} scene giocate', { playedSceneIdsCount: l.playedSceneIds.length })}{l.pcIds ? t(' · {pcIdsCount} PG', { pcIdsCount: l.pcIds.length }) : ''}
              </small>
              <button className="small ghost" onClick={() => void remove(l)} aria-label={t('Togli {title} dalla campagna', { title: l.title })} title={t('Togli dalla campagna (resta nell’archivio)')}>
                <Icon name="close" />
              </button>
            </div>
          ))}
        </div>
      )}

      {openLink && doc === undefined && <small className="muted">{t('Caricamento…')}</small>}
      {openLink && doc === null && (
        <div className="callout fear">
          {t('Il documento di «{title}» non è nell’archivio di questo browser', { title: openLink.title })}{error ? t(' ({error})', { error }) : ''}{t('. Reimporta il file o ripristina un backup completo.')}
        </div>
      )}
      {openLink && doc && (
        <>
          <div className="row tight adventure-actions" role="toolbar" aria-label={t('Azioni per {title}', { title: doc.title })}>
            {editing ? (
              <>
                <button className="primary" onClick={() => open(openId)}>
                  {t('Fine modifiche')}
                </button>
                <button disabled={undo.length === 0} onClick={undoLast}>
                  {t('Annulla l’ultima modifica')}{undo.length ? t(' ({undoCount})', { undoCount: undo.length }) : ''}
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setEditing(true)}>{t('Modifica')}</button>
                <button onClick={() => setDialog('update')}>{t('Aggiorna da file…')}</button>
                <button disabled={!doc.shareable} onClick={() => exportMarkdown(doc)} title={doc.shareable ? t('Scarica l’avventura in Markdown, rileggibile dall’import') : undefined}>
                  {t('Esporta (.md)')}
                </button>
                <button
                  onClick={() => downloadText(adventureFileName(doc.title, '-appunti'), sceneNotesToMarkdown(doc, openLink.sceneNotes, openLink.playedSceneIds, openLink.currentSceneId), MARKDOWN)}
                  title={t('Avanzamento e appunti del GM in questa campagna')}
                >
                  {t('Appunti (.md)')}
                </button>
              </>
            )}
          </div>
          {!doc.shareable && !editing && (
            <small className="muted">
              {t('Quest’avventura resta solo in questo browser (per esempio un PDF pubblicato da altri): non si esporta e non entra nel backup completo. Se è tua, cambialo in «Modifica».')}
            </small>
          )}
          {!editing && <AdventureGroup link={openLink} />}
          <AdventureReader key={doc.id} adventure={doc} link={openLink} edit={editing ? apply : null} onEdit={() => setEditing(true)} />
        </>
      )}

      {dialog === 'import' && (
        <AdventureImport
          onClose={() => setDialog(null)}
          onImported={(id) => {
            setDialog(null)
            setLoaded(null)
            open(id)
          }}
        />
      )}
      {dialog === 'library' && (
        <AdventureLibrary
          onClose={() => setDialog(null)}
          onAttached={(id) => {
            setDialog(null)
            open(id)
          }}
        />
      )}
      {dialog === 'update' && openLink && doc && (
        <AdventureUpdate
          adventure={doc}
          link={openLink}
          onClose={() => setDialog(null)}
          onUpdated={(next) => {
            setDialog(null)
            setUndo([])
            setLoaded({ id: next.id, adventure: next })
          }}
        />
      )}
    </div>
  )
}
