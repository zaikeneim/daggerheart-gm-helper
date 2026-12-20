import { useEffect, useMemo, useRef, useState } from 'react'
import { AUDIO_KIND_LABEL, AUDIO_WARN_BYTES, audioTagVocabulary, formatBytes, formatDuration, librarySize } from '../../audio/atmosphere.ts'
import { togglePreview, useAudio } from '../../audio/engine.ts'
import { addAudioFiles, deleteAudioTrack, missingAudioKeys, replaceAudioFile } from '../../audio/library.ts'
import { useStore } from '../../store/useStore.ts'
import type { AudioKind, AudioTrack } from '../../types.ts'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { Icon } from '../ui/Icon.tsx'
import { TagPicker } from './TagPicker.tsx'

const AUDIO_ACCEPT = 'audio/*,.mp3,.ogg,.oga,.opus,.m4a,.aac,.wav,.flac,.webm'

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

function TrackRow({ track, missing, vocabulary }: { track: AudioTrack; missing: boolean; vocabulary: string[] }) {
  const update = useStore((s) => s.updateAudioTrack)
  const previewing = useAudio((s) => s.previewId === track.id)
  const fileRef = useRef<HTMLInputElement>(null)
  const remove = async () => {
    const ok = await confirmDialog({ title: `Eliminare «${track.name}»?`, message: 'Il file viene cancellato da questo browser e la traccia esce dalle atmosfere della campagna.', confirmLabel: 'Elimina', danger: true })
    if (ok) await deleteAudioTrack(track)
  }
  return (
    <li className="audio-track">
      <div className="row tight">
        <input className="grow audio-name" value={track.name} onChange={(e) => update(track.id, { name: e.target.value })} aria-label="Nome della traccia" />
        <small className="muted nowrap">
          {[formatDuration(track.duration), formatBytes(track.size)].filter(Boolean).join(' · ')}
        </small>
      </div>
      {missing && (
        <div className="callout warn row between">
          <span>File non presente in questo browser.</span>
          <button className="small" onClick={() => fileRef.current?.click()}>
            Ricarica il file
          </button>
        </div>
      )}
      <div className="row tight">
        <select value={track.kind} onChange={(e) => update(track.id, { kind: e.target.value as AudioKind })} aria-label={`Tipo di «${track.name}»`}>
          {(Object.keys(AUDIO_KIND_LABEL) as AudioKind[]).map((k) => (
            <option key={k} value={k}>
              {AUDIO_KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <TagPicker value={track.tags} vocabulary={vocabulary} onChange={(tags) => update(track.id, { tags })} label={`Etichette di «${track.name}»`} />
      </div>
      <div className="row tight">
        <button className={`small ${previewing ? 'active' : ''}`} disabled={missing} onClick={() => void togglePreview(track.id)} aria-label={previewing ? `Ferma la prova di «${track.name}»` : `Prova «${track.name}»`}>
          <Icon name={previewing ? 'stop' : 'play'} /> {previewing ? 'Ferma' : 'Prova'}
        </button>
        <label className="row tight grow">
          <Icon name="volume" />
          <input
            className="grow"
            type="range"
            min={0}
            max={100}
            value={Math.round(track.volume * 100)}
            onChange={(e) => update(track.id, { volume: Number(e.target.value) / 100 })}
            aria-label={`Volume di «${track.name}»`}
            aria-valuetext={`${Math.round(track.volume * 100)}%`}
          />
        </label>
        {track.kind !== 'effect' && (
          <label>
            <input type="checkbox" checked={track.loop} onChange={(e) => update(track.id, { loop: e.target.checked })} /> Ripeti
          </label>
        )}
        {track.kind === 'effect' && (
          <label>
            <input type="checkbox" checked={!!track.pad} onChange={(e) => update(track.id, { pad: e.target.checked })} /> Nella griglia
          </label>
        )}
        <button className="small ghost" onClick={() => fileRef.current?.click()} aria-label={`Sostituisci il file di «${track.name}»`} title="Sostituisci il file mantenendo nome, etichette e atmosfere">
          Sostituisci file
        </button>
        <button className="small ghost" onClick={() => void remove()} aria-label={`Elimina «${track.name}»`}>
          Elimina
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={AUDIO_ACCEPT}
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file && !(await replaceAudioFile(track, file))) notify(`«${file.name}» non è un file audio.`, { kind: 'warning' })
            else if (file) notify(`File di «${track.name}» sostituito.`, { kind: 'success' })
          }}
        />
      </div>
    </li>
  )
}

/** Biblioteca audio: file caricati dal GM, condivisi tra le campagne */
export function AudioLibrary() {
  const tracks = useStore((s) => s.audioTracks)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<AudioKind | ''>('')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [missing, setMissing] = useState<Set<string>>(new Set())
  const inputRef = useRef<HTMLInputElement>(null)
  const keysSignature = tracks.map((t) => t.blobKey).join('|')
  useEffect(() => {
    let cancelled = false
    void missingAudioKeys(useStore.getState().audioTracks).then((m) => !cancelled && setMissing(m))
    return () => {
      cancelled = true
    }
  }, [keysSignature])
  const size = librarySize(tracks)
  const words = fold(query).split(/\s+/).filter(Boolean)
  const tagStats = useMemo(() => audioTagVocabulary(tracks), [tracks])
  const vocabulary = useMemo(() => tagStats.map((t) => t.tag), [tagStats])
  const shown = tracks
    .filter((t) => (!kind || t.kind === kind) && tagFilter.every((tag) => t.tags.includes(tag)) && words.every((w) => fold(`${t.name} ${t.tags.join(' ')}`).includes(w)))
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))

  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row between">
          <h3>Biblioteca audio</h3>
          <small className="muted">
            {tracks.length} tracce · {formatBytes(size)}
          </small>
        </div>
        <small className="muted">
          I file restano in questo browser, condivisi tra le campagne; il backup salva nomi, etichette e atmosfere, e l’audio solo se lo scegli per il backup completo in Dati. Puoi anche trascinare i file sulla pagina.
        </small>
        <div className="row">
          <button className="primary" onClick={() => inputRef.current?.click()}>
            <Icon name="import" /> Carica file audio
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={AUDIO_ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              void addAudioFiles(files)
            }}
            aria-label="File audio da caricare"
          />
        </div>
        {size > AUDIO_WARN_BYTES && (
          <div className="callout warn">La biblioteca supera i 500 MB: il browser potrebbe esaurire lo spazio. In Dati vedi quanto ne resta.</div>
        )}
        {missing.size > 0 && (
          <div className="callout warn">
            {missing.size === 1 ? 'Una traccia non ha il file' : `${missing.size} tracce non hanno il file`} in questo browser (succede dopo un ripristino da backup): ricaricali con «Ricarica il file».
          </div>
        )}
      </section>

      {tracks.length > 0 && (
        <section className="panel stack">
          <div className="row">
            <input className="grow" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca per nome o etichetta" aria-label="Cerca nella biblioteca" />
            <select value={kind} onChange={(e) => setKind(e.target.value as AudioKind | '')} aria-label="Tipo di traccia">
              <option value="">Tutti i tipi</option>
              {(Object.keys(AUDIO_KIND_LABEL) as AudioKind[]).map((k) => (
                <option key={k} value={k}>
                  {AUDIO_KIND_LABEL[k]} ({tracks.filter((t) => t.kind === k).length})
                </option>
              ))}
            </select>
          </div>
          <div className="row tight" role="group" aria-label="Filtra per etichetta">
            <small className="muted">Etichette:</small>
            {tagStats
              .filter((t) => t.count > 0 || tagFilter.includes(t.tag))
              .map((t) => (
                <button
                  key={t.tag}
                  className={`small tag-filter ${tagFilter.includes(t.tag) ? 'active' : ''}`}
                  aria-pressed={tagFilter.includes(t.tag)}
                  onClick={() => setTagFilter((f) => (f.includes(t.tag) ? f.filter((x) => x !== t.tag) : [...f, t.tag]))}
                >
                  {t.tag} <span className="muted">{t.count}</span>
                </button>
              ))}
            {tagFilter.length > 0 && (
              <button className="small ghost" onClick={() => setTagFilter([])}>
                Tutte
              </button>
            )}
          </div>
          <ul className="audio-list" aria-label="Tracce">
            {shown.map((t) => (
              <TrackRow key={t.id} track={t} missing={missing.has(t.blobKey)} vocabulary={vocabulary} />
            ))}
          </ul>
          {shown.length === 0 && <small className="muted">Nessuna traccia con questi filtri.</small>}
        </section>
      )}

      <section className="panel stack">
        <h3>Dove trovare l’audio</h3>
        <ul className="stack tight" style={{ margin: 0, paddingLeft: '1.2rem' }}>
          <li>
            <b>Tabletop Audio</b>: ambienti di 10 minuti, scaricabili per le partite in casa (licenza Creative Commons BY-NC-ND 4.0: uso non commerciale, citando la fonte).
          </li>
          <li>
            <b>Musica tua</b>: colonne sonore e album che possiedi, per uso personale al tavolo.
          </li>
          <li>
            <b>Playlist in streaming</b>: salvale come collegamenti nelle atmosfere; si aprono in una nuova scheda.
          </li>
        </ul>
        <small className="muted">L’app non distribuisce file audio: controlla sempre la licenza di quello che carichi, soprattutto se la partita va in diretta o registrata.</small>
      </section>
    </div>
  )
}
