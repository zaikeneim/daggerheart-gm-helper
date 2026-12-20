import { clearMessage, setMaster, skipMusic, stopAll, toggleMute, togglePause, useAudio } from '../../audio/engine.ts'
import { useStore } from '../../store/useStore.ts'
import { Icon } from '../ui/Icon.tsx'

/** Cosa sta suonando e i comandi principali: pausa, brano successivo, stop, silenzio, volume */
export function NowPlaying() {
  const a = useAudio()
  const tracks = useStore((s) => s.audioTracks)
  const moods = useStore((s) => s.campaign.atmosphere?.moods)
  const mood = moods?.find((m) => m.id === a.moodId)
  const name = (id: string | null) => (id ? tracks.find((t) => t.id === id)?.name : undefined)
  const ambientNames = a.ambientIds.map(name).filter(Boolean)
  return (
    <div className="now-playing stack tight">
      <div className="row tight" aria-live="polite">
        <Icon name="music" />
        <b>{mood ? mood.name : 'Nessuna atmosfera in corso'}</b>
        {a.paused && <span className="tag warn">in pausa</span>}
        {a.muted && <span className="tag warn">silenzio</span>}
        {a.tension && <span className="tag fear">tensione</span>}
      </div>
      {mood && (
        <small className="muted">
          {name(a.musicId) ? `Brano: ${name(a.musicId)}` : 'Nessun brano'}
          {ambientNames.length > 0 && ` · Ambienti: ${ambientNames.join(', ')}`}
        </small>
      )}
      <div className="row tight audio-controls">
        <button onClick={() => void togglePause()} disabled={!mood} aria-label={a.paused ? 'Riprendi' : 'Pausa'} title={a.paused ? 'Riprendi' : 'Pausa'}>
          <Icon name={a.paused ? 'play' : 'pause'} />
        </button>
        <button onClick={skipMusic} disabled={!mood || !a.musicId} aria-label="Brano successivo" title="Brano successivo">
          <Icon name="next" />
        </button>
        <button onClick={() => stopAll()} disabled={!mood} aria-label="Ferma tutto" title="Ferma tutto">
          <Icon name="stop" />
        </button>
        <button className={a.muted ? 'active' : ''} aria-pressed={a.muted} onClick={toggleMute} aria-label="Silenzio" title="Silenzio, con dissolvenza (tasto m)">
          <Icon name={a.muted ? 'mute' : 'volume'} />
        </button>
        <input
          className="grow audio-volume"
          type="range"
          min={0}
          max={100}
          value={Math.round(a.master * 100)}
          onChange={(e) => setMaster(Number(e.target.value) / 100)}
          aria-label="Volume generale"
          aria-valuetext={`${Math.round(a.master * 100)}%`}
        />
      </div>
      {a.message && (
        <div className="callout warn row between" role="status">
          <span>{a.message}</span>
          <button className="small ghost" onClick={clearMessage}>
            OK
          </button>
        </div>
      )}
    </div>
  )
}
