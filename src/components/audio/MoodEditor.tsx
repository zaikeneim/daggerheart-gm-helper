import { useMemo, useState } from 'react'
import { AUDIO_KIND_LABEL, audioTagVocabulary, MAX_AMBIENTS, safeLink } from '../../audio/atmosphere.ts'
import { useStore } from '../../store/useStore.ts'
import type { Atmosphere } from '../../types.ts'
import { Field, Modal } from '../common.tsx'
import { Icon } from '../ui/Icon.tsx'

const pct = (v: number) => Math.round(v * 100)

/** Crea o modifica un'atmosfera: musica (brani scelti o etichetta), ambienti, collegamenti esterni */
export function MoodEditor({ mood, onClose }: { mood: Atmosphere; onClose: () => void }) {
  const tracks = useStore((s) => s.audioTracks)
  const saveMood = useStore((s) => s.saveMood)
  const [draft, setDraft] = useState<Atmosphere>(mood)
  const [linksText, setLinksText] = useState(mood.links.join('\n'))
  const [byTag, setByTag] = useState(mood.musicIds.length === 0)
  const music = useMemo(() => tracks.filter((t) => t.kind === 'music'), [tracks])
  const layerable = useMemo(() => tracks.filter((t) => t.kind !== 'effect'), [tracks])
  const tags = useMemo(() => audioTagVocabulary(tracks).map((t) => t.tag), [tracks])
  const lines = linksText.split('\n').map((l) => l.trim()).filter(Boolean)
  const badLinks = lines.filter((l) => !safeLink(l))
  const dirty = JSON.stringify({ ...draft, links: lines }) !== JSON.stringify(mood)
  const set = (patch: Partial<Atmosphere>) => setDraft((d) => ({ ...d, ...patch }))

  const save = () => {
    saveMood({
      ...draft,
      name: draft.name.trim() || 'Atmosfera',
      musicIds: byTag ? [] : draft.musicIds,
      ...(byTag ? {} : { musicTag: undefined }),
      links: lines.map(safeLink).filter((l): l is string => !!l),
    })
    onClose()
  }

  return (
    <Modal title={mood.name ? `Atmosfera: ${mood.name}` : 'Nuova atmosfera'} onClose={onClose} dirty={dirty} wide>
      <div className="stack">
        <Field label="Nome">
          <input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Taverna di notte" />
        </Field>

        <fieldset className="mood-fieldset stack tight">
          <legend>Musica</legend>
          <div className="row tight" role="radiogroup" aria-label="Come scegliere la musica">
            <label>
              <input type="radio" name="music-mode" checked={byTag} onChange={() => setByTag(true)} /> Tutti i brani con un’etichetta
            </label>
            <label>
              <input type="radio" name="music-mode" checked={!byTag} onChange={() => setByTag(false)} /> Brani scelti
            </label>
          </div>
          {byTag ? (
            <Field label="Etichetta">
              <select value={draft.musicTag ?? ''} onChange={(e) => set({ musicTag: e.target.value || undefined })}>
                <option value="">Nessuna musica</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    {t} ({music.filter((m) => m.tags.includes(t)).length})
                  </option>
                ))}
              </select>
            </Field>
          ) : music.length ? (
            <div className="audio-pick stack tight">
              {music.map((t) => (
                <label key={t.id}>
                  <input
                    type="checkbox"
                    checked={draft.musicIds.includes(t.id)}
                    onChange={(e) => set({ musicIds: e.target.checked ? [...draft.musicIds, t.id] : draft.musicIds.filter((x) => x !== t.id) })}
                  />{' '}
                  {t.name}
                  {t.tags.length > 0 && <small className="muted"> · {t.tags.join(', ')}</small>}
                </label>
              ))}
            </div>
          ) : (
            <small className="muted">Nessun brano di tipo «Musica» in biblioteca.</small>
          )}
          <label className="row tight">
            Volume della musica
            <input className="grow" type="range" min={0} max={100} value={pct(draft.musicVolume)} onChange={(e) => set({ musicVolume: Number(e.target.value) / 100 })} aria-valuetext={`${pct(draft.musicVolume)}%`} />
          </label>
          <small className="muted">Con più brani si passa da uno all’altro a caso, con la dissolvenza; un brano solo si ripete.</small>
        </fieldset>

        <fieldset className="mood-fieldset stack tight">
          <legend>Ambienti (fino a {MAX_AMBIENTS}, in loop)</legend>
          {draft.ambients.map((a, i) => (
            <div key={i} className="row tight">
              <select
                className="grow"
                value={a.trackId}
                onChange={(e) => set({ ambients: draft.ambients.map((x, j) => (j === i ? { ...x, trackId: e.target.value } : x)) })}
                aria-label={`Ambiente ${i + 1}`}
              >
                {layerable.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({AUDIO_KIND_LABEL[t.kind].toLowerCase()})
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={0}
                max={100}
                value={pct(a.volume)}
                onChange={(e) => set({ ambients: draft.ambients.map((x, j) => (j === i ? { ...x, volume: Number(e.target.value) / 100 } : x)) })}
                aria-label={`Volume dell’ambiente ${i + 1}`}
                aria-valuetext={`${pct(a.volume)}%`}
              />
              <button className="small ghost" onClick={() => set({ ambients: draft.ambients.filter((_, j) => j !== i) })} aria-label={`Togli l’ambiente ${i + 1}`}>
                <Icon name="close" />
              </button>
            </div>
          ))}
          {draft.ambients.length < MAX_AMBIENTS && (
            <button
              className="small"
              disabled={!layerable.length}
              onClick={() => set({ ambients: [...draft.ambients, { trackId: (layerable.find((t) => t.kind === 'ambient') ?? layerable[0]).id, volume: 0.6 }] })}
            >
              Aggiungi un ambiente
            </button>
          )}
          {!layerable.length && <small className="muted">Carica prima qualche ambiente (pioggia, folla, fuoco) in Biblioteca.</small>}
        </fieldset>

        <Field label="Collegamenti esterni (uno per riga: playlist, Tabletop Audio…)">
          <textarea rows={3} value={linksText} onChange={(e) => setLinksText(e.target.value)} placeholder="https://tabletopaudio.com/" />
        </Field>
        {badLinks.length > 0 && <small className="callout warn">Non sono indirizzi web e non verranno salvati: {badLinks.join(', ')}</small>}
        <Field label="Note">
          <input value={draft.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Per la locanda del Cinghiale Distratto" />
        </Field>
        <div className="row">
          <button className="primary" onClick={save}>
            Salva
          </button>
          <button className="ghost" onClick={onClose}>
            Annulla
          </button>
        </div>
      </div>
    </Modal>
  )
}
