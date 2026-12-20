import { useEffect, useState } from 'react'
import { atmosphereOf, encounterLinkKey, pinLinkKey, sceneLinkKey } from '../../audio/atmosphere.ts'
import { loadAdventure } from '../../storage/adventureStore.ts'
import { useStore } from '../../store/useStore.ts'
import type { Atmosphere } from '../../types.ts'

/** Scelta di un'atmosfera (o nessuna) */
function MoodSelect({ value, moods, onChange, label }: { value: string | null | undefined; moods: Atmosphere[]; onChange: (id: string | null) => void; label: string }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} aria-label={label}>
      <option value="">Nessuna</option>
      {moods.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  )
}

interface SceneRow {
  adventureId: string
  adventureTitle: string
  sceneId: string
  title: string
}

/** Scene delle avventure della campagna (i documenti sono in IndexedDB) */
function useCampaignScenes(): SceneRow[] | null {
  const adventures = useStore((s) => s.campaign.adventures)
  const ids = (adventures ?? []).map((a) => a.adventureId).join('|')
  const [rows, setRows] = useState<SceneRow[] | null>(null)
  useEffect(() => {
    let cancelled = false
    const list = useStore.getState().campaign.adventures ?? []
    void Promise.all(list.map((a) => loadAdventure(a.adventureId).catch(() => null))).then((docs) => {
      if (cancelled) return
      setRows(
        docs.flatMap((doc, i) =>
          doc ? doc.parts.flatMap((p) => p.scenes.map((sc) => ({ adventureId: list[i].adventureId, adventureTitle: doc.title, sceneId: sc.id, title: sc.title }))) : [],
        ),
      )
    })
    return () => {
      cancelled = true
    }
  }, [ids])
  return rows
}

/** Cambi automatici e collegamenti: tutti facoltativi, spenti finché il GM non li accende */
export function AtmosphereAutoPanel() {
  const atmosphere = useStore((s) => s.campaign.atmosphere)
  const tracks = useStore((s) => s.audioTracks)
  const encounters = useStore((s) => s.encounters)
  const pins = useStore((s) => s.campaign.pins)
  const setAuto = useStore((s) => s.setAtmosphereAuto)
  const setLink = useStore((s) => s.setAtmosphereLink)
  const { moods, links, auto } = atmosphereOf({ atmosphere })
  const scenes = useCampaignScenes()
  const layers = tracks.filter((t) => t.kind !== 'effect')
  const effects = tracks.filter((t) => t.kind === 'effect')

  if (!moods.length) return <section className="panel">Crea prima qualche atmosfera: qui decidi quando partono da sole.</section>

  return (
    <div className="stack">
      <section className="panel stack">
        <h3>Cambi automatici</h3>
        <small className="muted">Spenti finché non li accendi. Puoi sempre cambiare atmosfera a mano: l’ultima scelta vince.</small>
        <label className="auto-row">
          <input type="checkbox" checked={auto.scene} onChange={(e) => setAuto({ scene: e.target.checked })} />
          <span>
            <b>Scene dell’avventura</b>: quando passi a una scena collegata (sotto), parte la sua atmosfera.
          </span>
        </label>
        <div className="auto-row">
          <input type="checkbox" checked={auto.combat} onChange={(e) => setAuto({ combat: e.target.checked })} aria-label="Scontro" />
          <span className="stack tight">
            <span>
              <b>Scontro</b>: all’inizio parte l’atmosfera dello scontro preparato (se collegato) o questa; alla fine si torna a quella di prima.
            </span>
            <MoodSelect value={auto.combatId} moods={moods} onChange={(id) => setAuto({ combatId: id })} label="Atmosfera degli scontri" />
          </span>
        </div>
        <div className="auto-row">
          <input type="checkbox" checked={auto.fear} onChange={(e) => setAuto({ fear: e.target.checked })} aria-label="Paura alta" />
          <span className="stack tight">
            <span>
              <b>Paura alta</b>: da questa soglia si aggiunge uno strato di tensione sopra l’atmosfera in corso.
            </span>
            <span className="row tight">
              <label className="row tight">
                Soglia
                <input type="number" min={1} max={12} value={auto.fearThreshold} onChange={(e) => setAuto({ fearThreshold: Math.min(12, Math.max(1, Number(e.target.value) || 1)) })} style={{ width: '4.5rem' }} />
              </label>
              <select value={auto.tensionTrackId ?? ''} onChange={(e) => setAuto({ tensionTrackId: e.target.value || null })} aria-label="Traccia di tensione">
                <option value="">Scegli la traccia</option>
                {layers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </span>
          </span>
        </div>
        <div className="auto-row">
          <input type="checkbox" checked={auto.rest} onChange={(e) => setAuto({ rest: e.target.checked })} aria-label="Riposo" />
          <span className="stack tight">
            <span>
              <b>Riposo</b>: mentre è aperta la finestra del riposo; alla chiusura si torna all’atmosfera di prima.
            </span>
            <MoodSelect value={auto.restId} moods={moods} onChange={(id) => setAuto({ restId: id })} label="Atmosfera del riposo" />
          </span>
        </div>
        <label className="auto-row">
          <input type="checkbox" checked={auto.blackout} onChange={(e) => setAuto({ blackout: e.target.checked })} />
          <span>
            <b>Schermo nero</b>: quando oscuri lo schermo dei giocatori, l’audio va in silenzio; torna quando lo riaccendi.
          </span>
        </label>
        <div className="auto-row">
          <input type="checkbox" checked={auto.deathMove} onChange={(e) => setAuto({ deathMove: e.target.checked })} aria-label="Mossa di morte" />
          <span className="stack tight">
            <span>
              <b>Mossa di morte</b>: quando un PG arriva all’ultimo PF e si apre la mossa di morte, suona questo effetto sopra la musica.
            </span>
            {effects.length ? (
              <select value={auto.deathMoveTrackId ?? ''} onChange={(e) => setAuto({ deathMoveTrackId: e.target.value || null })} aria-label="Effetto della mossa di morte">
                <option value="">Scegli l’effetto</option>
                {effects.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <small className="muted">Carica prima un effetto (una campana, un tuono…) nella Biblioteca.</small>
            )}
          </span>
        </div>
      </section>

      <section className="panel stack">
        <h3>Scontri preparati</h3>
        {encounters.length === 0 ? (
          <small className="muted">Nessuno scontro preparato in questa campagna.</small>
        ) : (
          <div className="link-list">
            {encounters.map((e) => (
              <label key={e.id} className="link-row">
                <span>{e.name}</span>
                <MoodSelect value={links[encounterLinkKey(e.id)]} moods={moods} onChange={(id) => setLink(encounterLinkKey(e.id), id)} label={`Atmosfera di «${e.name}»`} />
              </label>
            ))}
          </div>
        )}
      </section>

      <section className="panel stack">
        <h3>Luoghi della mappa</h3>
        <small className="muted">Dalla mappa, il luogo collegato ha il pulsante per avviare la sua atmosfera.</small>
        {pins.length === 0 ? (
          <small className="muted">Nessun luogo segnato sulla mappa della campagna.</small>
        ) : (
          <div className="link-list">
            {pins.map((p) => (
              <label key={p.id} className="link-row">
                <span>{p.label}</span>
                <MoodSelect value={links[pinLinkKey(p.id)]} moods={moods} onChange={(id) => setLink(pinLinkKey(p.id), id)} label={`Atmosfera del luogo «${p.label}»`} />
              </label>
            ))}
          </div>
        )}
      </section>

      <section className="panel stack">
        <h3>Scene delle avventure</h3>
        {scenes === null ? (
          <small className="muted">Caricamento delle scene…</small>
        ) : scenes.length === 0 ? (
          <small className="muted">Nessuna avventura con scene in questa campagna.</small>
        ) : (
          <div className="link-list">
            {scenes.map((sc, i) => (
              <div key={`${sc.adventureId}:${sc.sceneId}`} className="stack tight">
                {(i === 0 || scenes[i - 1].adventureId !== sc.adventureId) && <b className="link-group">{sc.adventureTitle}</b>}
                <label className="link-row">
                  <span>{sc.title}</span>
                  <MoodSelect value={links[sceneLinkKey(sc.adventureId, sc.sceneId)]} moods={moods} onChange={(id) => setLink(sceneLinkKey(sc.adventureId, sc.sceneId), id)} label={`Atmosfera della scena «${sc.title}»`} />
                </label>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
