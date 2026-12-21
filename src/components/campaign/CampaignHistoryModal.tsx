import { useEffect, useState } from 'react'
import { Field, Modal, NumberField } from '../common.tsx'
import { useStore } from '../../store/useStore.ts'
import { takeSnapshot } from '../../rules/snapshot.ts'
import { Icon } from '../ui/Icon.tsx'
import { MentionTextarea } from '../mentions/Mentions.tsx'
import { historyTags, recapSelection, selectedRecapIds } from '../../rules/campaignHistory.ts'
import { loadAdventure } from '../../storage/adventureStore.ts'
import { historyCommandProblem, historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { t } from '../../i18n/i18n.ts'

export interface HistoryModalInitial {
  id?: string
  session: number
  title: string
  playerRecap: string
  gmNotes: string
  tags?: string[]
}

export function CampaignHistoryModal({
  initial,
  logDraft,
  offerSnapshot,
  onClose,
  onSaved,
}: {
  initial: HistoryModalInitial
  logDraft?: string
  offerSnapshot?: boolean
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const currentPs = useStore((s) => s.playerScreen)
  const { addCampaignHistoryEntry, updateCampaignHistoryEntry, setPlayerScreen } = useStore.getState()

  const [session, setSession] = useState(initial.session)
  const [title, setTitle] = useState(initial.title)
  const [playerRecap, setPlayerRecap] = useState(initial.playerRecap)
  const [gmNotes, setGmNotes] = useState(initial.gmNotes)
  const [tags, setTags] = useState((initial.tags ?? []).join(', '))
  const [campaignId] = useState(() => useStore.getState().activeCampaignId)
  const [commandStamp] = useState(historyCommandStamp)
  const [problem, setProblem] = useState('')
  const [saveSnapshot, setSaveSnapshot] = useState(true)
  const adventures = useStore((s) => s.campaign.adventures)
  const sceneRequest = JSON.stringify(adventures ?? [])
  const [sceneLoad, setSceneLoad] = useState<{ request: string; titles: Record<string, Record<string, string>> } | null>(null)
  const sceneTitles = adventures?.length ? sceneLoad?.request === sceneRequest ? sceneLoad.titles : null : {}
  useEffect(() => {
    if (!offerSnapshot || initial.id) return
    let cancelled = false
    Promise.all((adventures ?? []).map(async (a) => {
      const doc = await loadAdventure(a.adventureId).catch(() => null)
      return [a.adventureId, Object.fromEntries((doc?.parts ?? []).flatMap((part) => part.scenes.map((scene) => [scene.id, scene.title])))] as const
    })).then((entries) => { if (!cancelled) setSceneLoad({ request: sceneRequest, titles: Object.fromEntries(entries) }) })
    return () => { cancelled = true }
  }, [adventures, offerSnapshot, initial.id, sceneRequest])
  const [showNow, setShowNow] = useState(() => {
    if (initial.id) {
      return currentPs.showCampaignRecap && selectedRecapIds(currentPs).includes(initial.id)
    }
    return false
  })
  const [initialShowNow] = useState(showNow)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const changed = historyCommandProblem(commandStamp)
    if (changed) return setProblem(changed)
    if (offerSnapshot && saveSnapshot && !initial.id && sceneTitles === null) return setProblem(t('Attendi la lettura dei titoli delle scene prima di salvare l’istantanea.'))
    if (useStore.getState().activeCampaignId !== campaignId) return setProblem(t('La campagna è cambiata. Chiudi e riapri la voce.'))
    if (initial.id && !useStore.getState().campaign.history.some((entry) => entry.id === initial.id)) return setProblem(t('Questa voce è stata rimossa. Chiudi e riapri lo storico.'))
    const cleanTitle = title.trim() || t('Sessione {session}', { session })
    let savedId = initial.id
    if (initial.id) {
      updateCampaignHistoryEntry(initial.id, {
        session,
        title: cleanTitle,
        playerRecap,
        gmNotes,
        tags: historyTags(tags),
      })
      if (showNow !== initialShowNow && showNow) {
        setPlayerScreen(recapSelection([...selectedRecapIds(useStore.getState().playerScreen), initial.id]))
      } else if (showNow !== initialShowNow && selectedRecapIds(useStore.getState().playerScreen).includes(initial.id)) {
        const current = useStore.getState().playerScreen
        const patch = recapSelection(selectedRecapIds(current).filter((id) => id !== initial.id))
        setPlayerScreen({ ...patch, showCampaignRecap: current.showCampaignRecap && patch.showCampaignRecap })
      }
    } else {
      const snapshot = offerSnapshot && saveSnapshot ? takeSnapshot(useStore.getState(), sceneTitles ?? {}) : undefined
      savedId = addCampaignHistoryEntry({
        session,
        title: cleanTitle,
        playerRecap,
        gmNotes,
        tags: historyTags(tags),
        snapshot,
      })
      if (showNow) {
        setPlayerScreen(recapSelection([...selectedRecapIds(useStore.getState().playerScreen), savedId]))
      }
    }
    onSaved?.(savedId!)
    onClose()
  }

  return (
    <Modal title={initial.id ? t('Modifica voce dello storico') : t('Archivia nello storico')} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="stack">
        {problem && <p role="alert">{problem}</p>}
        <div className="grid cols-2">
          <NumberField label={t('Sessione')} value={session} onChange={setSession} min={1} />
          <Field label={t('Titolo')}>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('Sessione {session}', { session })}
            />
          </Field>
        </div>

        <Field label={t('Tag privati (separati da virgole)')}>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('Esplorazione, città, alleati')} />
        </Field>
        <small className="muted">{t('Recap e appunti supportano Markdown: titoli, elenchi, grassetto, corsivo, codice e collegamenti. L’HTML rimane testo.')}</small>

        <div className="stack tight">
          <div className="row between" style={{ alignItems: 'flex-end' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
              {t('Recap per i giocatori (condivisibile sullo schermo secondario)')}
            </span>
            {logDraft && (
              <button
                type="button"
                className="small ghost"
                onClick={() =>
                  setPlayerRecap((value) => (value.trim() ? `${value.trimEnd()}\n\n${logDraft}` : logDraft))
                }
              >
                {t('+ Aggiungi eventi dal diario')}
              </button>
            )}
          </div>
          <small className="muted" style={{ marginBottom: '0.2rem' }}>
            {t('Il recap è visibile ai giocatori se lo mostri: rileggilo prima.')}
          </small>
          <textarea
            rows={5}
            value={playerRecap}
            onChange={(e) => setPlayerRecap(e.target.value)}
            placeholder={t('Eventi salienti, scoperte, decisioni e conseguenze visibili ai giocatori (privo di spoiler)…')}
          />
        </div>

        <Field label={t('Appunti privati del GM (segreti, agganci futuri, retroscena)')}>
          <MentionTextarea
            rows={4}
            value={gmNotes}
            onChange={setGmNotes}
            aria-label={t('Appunti privati del GM')}
            placeholder={t('Note di preparazione, mostri improvvisati, verità non ancora scoperte…')}
          />
          <small className="muted" style={{ marginTop: '0.2rem' }}>
            <Icon name="lock" /> <b>{t('Privato')}</b>{t(': questi appunti restano sempre e solo per il GM e non saranno mai visibili sullo schermo giocatori.')}
          </small>
        </Field>

        {offerSnapshot && !initial.id && (
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={saveSnapshot}
              onChange={(e) => setSaveSnapshot(e.target.checked)}
            />
            <span>{t('Salva lo stato del tavolo (PG, Paura, conti alla rovescia, tracciati)')}</span>
          </label>
        )}

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showNow}
            onChange={(e) => setShowNow(e.target.checked)}
            disabled={playerRecap.trim().length === 0}
          />
          <span>{t('Mostra ora ai giocatori sullo schermo secondario')}</span>
        </label>
        {playerRecap.trim().length === 0 && (
          <small className="muted">{t('Inserisci un recap per i giocatori per poterlo proiettare sullo schermo secondario.')}</small>
        )}

        <div className="row between" style={{ marginTop: '0.5rem' }}>
          <button type="button" className="ghost" onClick={onClose}>
            {t('Annulla')}
          </button>
          <button type="submit" className="primary" disabled={!!offerSnapshot && saveSnapshot && !initial.id && sceneTitles === null}>
            {initial.id ? t('Salva modifiche') : t('Archivia nello storico')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
