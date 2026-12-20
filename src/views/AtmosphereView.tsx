import { lazy, Suspense, useEffect, useState } from 'react'
import { atmosphereOf, MOOD_TEMPLATES, moodAmbients, moodMusic, moodProblem, newMood } from '../audio/atmosphere.ts'
import { playMood, stopAll, useAudio } from '../audio/engine.ts'
import { missingAudioKeys } from '../audio/library.ts'
import { EffectsPad } from '../components/audio/EffectsPad.tsx'
import { MoodEditor } from '../components/audio/MoodEditor.tsx'
import { NowPlaying } from '../components/audio/NowPlaying.tsx'
import { confirmDialog } from '../components/ui/dialogStore.ts'
import { Icon } from '../components/ui/Icon.tsx'
import { navigate, tabFromSlug, useRoute } from '../router.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { Atmosphere } from '../types.ts'

const AtmosphereAutoPanel = lazy(() => import('../components/audio/AtmosphereAutoPanel.tsx').then((m) => ({ default: m.AtmosphereAutoPanel })))
const AudioLibrary = lazy(() => import('../components/audio/AudioLibrary.tsx').then((m) => ({ default: m.AudioLibrary })))

type AtmosphereTab = 'moods' | 'library' | 'auto'
const TABS: { key: AtmosphereTab; label: string }[] = [
  { key: 'moods', label: 'Atmosfere' },
  { key: 'library', label: 'Biblioteca' },
  { key: 'auto', label: 'Automatismi' },
]
const TAB_SLUG: Record<AtmosphereTab, string> = { moods: 'atmosfere', library: 'biblioteca', auto: 'automatismi' }

function MoodCard({ mood, missing, onEdit }: { mood: Atmosphere; missing: Set<string>; onEdit: () => void }) {
  const tracks = useStore((s) => s.audioTracks)
  const removeMood = useStore((s) => s.removeMood)
  const playing = useAudio((s) => s.moodId === mood.id)
  const music = moodMusic(mood, tracks)
  const ambients = moodAmbients(mood, tracks)
  const problem = moodProblem(mood, tracks, missing)
  const remove = async () => {
    if (await confirmDialog({ title: `Eliminare l’atmosfera «${mood.name}»?`, message: 'Le tracce restano in biblioteca.', confirmLabel: 'Elimina', danger: true })) removeMood(mood.id)
  }
  return (
    <div className={`card mood-card ${playing ? 'selected' : ''}`}>
      <div className="card-title">
        <h3>{mood.name}</h3>
        {playing && <span className="tag ok">in corso</span>}
      </div>
      <small className="muted">
        {mood.musicIds.length ? `${music.length} ${music.length === 1 ? 'brano' : 'brani'}` : mood.musicTag ? `Musica: «${mood.musicTag}» (${music.length})` : 'Senza musica'}
        {ambients.length > 0 && ` · Ambienti: ${ambients.map((a) => a.track.name).join(', ')}`}
      </small>
      {mood.notes && <small>{mood.notes}</small>}
      {problem && <small className="callout warn">{problem}</small>}
      <div className="row tight">
        {playing ? (
          <button className="active" onClick={() => stopAll()} aria-label={`Ferma «${mood.name}»`}>
            <Icon name="stop" /> Ferma
          </button>
        ) : (
          <button className="primary" disabled={!music.length && !ambients.length} onClick={() => void playMood(mood.id)} aria-label={`Avvia «${mood.name}»`}>
            <Icon name="play" /> Avvia
          </button>
        )}
        <button className="small ghost" onClick={onEdit} aria-label={`Modifica «${mood.name}»`}>
          Modifica
        </button>
        <button className="small ghost" onClick={() => void remove()} aria-label={`Elimina «${mood.name}»`}>
          Elimina
        </button>
      </div>
      {mood.links.length > 0 && (
        <div className="row tight">
          {mood.links.map((l) => (
            <a key={l} className="button-link small" href={l} target="_blank" rel="noreferrer noopener">
              <Icon name="external" /> {new URL(l).hostname.replace(/^www\./, '')}
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

function Moods() {
  const atmosphere = useStore((s) => s.campaign.atmosphere)
  const tracks = useStore((s) => s.audioTracks)
  const saveMood = useStore((s) => s.saveMood)
  const moods = atmosphereOf({ atmosphere }).moods
  const [editing, setEditing] = useState<Atmosphere | null>(null)
  const [missing, setMissing] = useState<Set<string>>(new Set())
  const keysSignature = tracks.map((t) => t.blobKey).join('|')
  useEffect(() => {
    let cancelled = false
    void missingAudioKeys(useStore.getState().audioTracks).then((m) => !cancelled && setMissing(m))
    return () => {
      cancelled = true
    }
  }, [keysSignature])

  const addTemplates = () => {
    const have = new Set(moods.map((m) => m.name))
    MOOD_TEMPLATES.filter((t) => !have.has(t.name)).forEach((t) => saveMood(newMood(uid('mood'), t.name, t.tag)))
  }

  return (
    <div className="stack">
      <section className="panel stack">
        <NowPlaying />
      </section>
      <section className="panel stack">
        <h3>Effetti</h3>
        <EffectsPad />
      </section>
      <section className="panel stack">
        <div className="row between">
          <h3>Atmosfere della campagna</h3>
          <div className="row tight">
            <button onClick={() => setEditing(newMood(uid('mood'), ''))}>Nuova atmosfera</button>
            {moods.length < MOOD_TEMPLATES.length && (
              <button className="ghost" onClick={addTemplates} title="Taverna, bosco, viaggio, scontro…: suonano i brani con l’etichetta giusta">
                Aggiungi quelle d’esempio
              </button>
            )}
          </div>
        </div>
        {tracks.length === 0 && (
          <div className="callout">
            Per cominciare carica qualche file in{' '}
            <button className="small" onClick={() => navigate({ view: 'atmosphere', tab: TAB_SLUG.library }, { replace: true })}>
              Biblioteca
            </button>{' '}
            e dagli un’etichetta (taverna, scontro, riposo…): le atmosfere d’esempio la usano per scegliere i brani.
          </div>
        )}
        {moods.length === 0 ? (
          <small className="muted">Nessuna atmosfera: creane una o aggiungi quelle d’esempio.</small>
        ) : (
          <div className="grid cols-3">
            {moods.map((m) => (
              <MoodCard key={m.id} mood={m} missing={missing} onEdit={() => setEditing(m)} />
            ))}
          </div>
        )}
      </section>
      {editing && <MoodEditor mood={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

/** Musiche, ambienti ed effetti caricati dal GM, suonati sul suo dispositivo */
export function AtmosphereView() {
  const tab = tabFromSlug(TAB_SLUG, useRoute().tab, 'moods')
  return (
    <div className="stack">
      <div className="row tight" role="group" aria-label="Sezioni dell’atmosfera">
        {TABS.map((t) => (
          <button key={t.key} aria-pressed={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => navigate({ view: 'atmosphere', tab: TAB_SLUG[t.key] }, { replace: true })}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'moods' && <Moods />}
      {tab === 'library' && (
        <Suspense fallback={<p className="muted">Caricamento della biblioteca…</p>}>
          <AudioLibrary />
        </Suspense>
      )}
      {tab === 'auto' && (
        <Suspense fallback={<p className="muted">Caricamento…</p>}>
          <AtmosphereAutoPanel />
        </Suspense>
      )}
    </div>
  )
}
