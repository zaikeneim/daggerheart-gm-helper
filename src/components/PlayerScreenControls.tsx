import { useRef } from 'react'
import { useBlobUrl } from '../storage/useBlobUrl.ts'
import { setHandoutImage } from '../store/imageActions.ts'
import { useStore } from '../store/useStore.ts'
import type { PlayerScreenSettings } from '../types.ts'
import { recapSelection, selectedRecapIds } from '../rules/campaignHistory.ts'
import { openPlayerWindow } from '../utils.ts'
import { DocumentImageImport } from './DocumentImageImport.tsx'
import { Field, Modal } from './common.tsx'
import { RollRequestForm } from './RollRequestForm.tsx'
import { Icon } from './ui/Icon.tsx'

/** Cosa mostrare nella finestra dei giocatori */
export function PlayerScreenControls({ onClose }: { onClose: () => void }) {
  const s = useStore((st) => st.playerScreen)
  const setPlayerScreen = useStore((st) => st.setPlayerScreen)
  const countdowns = useStore((st) => st.countdowns)
  const mapKey = useStore((st) => st.campaign.mapKey)
  const combat = useStore((st) => st.combat)
  const history = useStore((st) => st.campaign.history ?? [])
  const recapEntries = history.filter((e) => e.playerRecap.trim().length > 0)
  const fileRef = useRef<HTMLInputElement>(null)
  const { url: handoutUrl } = useBlobUrl(s.handoutKey)
  const set = (patch: Partial<PlayerScreenSettings>) => setPlayerScreen(patch)

  async function uploadHandout(file: Blob | undefined) {
    if (file) await setHandoutImage(file)
  }

  const toggleCountdown = (id: string) =>
    set({ countdownIds: s.countdownIds.includes(id) ? s.countdownIds.filter((x) => x !== id) : [...s.countdownIds, id] })

  return (
    <Modal title="Schermo per i giocatori" onClose={onClose} wide>
      <div className="row between">
        <small className="muted">
          Apri la finestra, spostala sul secondo schermo o sulla TV e premi F11. Si aggiorna da sola: mostra solo ciò che scegli qui, mai note di sessione, appunti privati del GM o statistiche degli avversari; la Difficoltà solo se la mostri in una richiesta di tiro.
        </small>
        <button className="primary" onClick={openPlayerWindow}>
          <Icon name="screen" /> Apri la finestra
        </button>
      </div>

      <div className="grid cols-2">
        <section className="stack tight">
          <h3>Cosa mostrare</h3>
          <label>
            <input type="checkbox" checked={s.showFear} onChange={(e) => set({ showFear: e.target.checked })} /> Paura del GM (il manuale consiglia di tenerla visibile)
          </label>
          <label>
            <input type="checkbox" checked={s.showLastRoll} onChange={(e) => set({ showLastRoll: e.target.checked })} /> Ultimo tiro dei PG (senza Difficoltà)
          </label>
          <Field label="Avversari dello scontro">
            <select value={s.adversaries} onChange={(e) => set({ adversaries: e.target.value as PlayerScreenSettings['adversaries'] })}>
              <option value="none">Nascosti</option>
              <option value="names">Solo i nomi</option>
              <option value="status">Nomi e stato (illeso, ferito…)</option>
            </select>
          </Field>
          {!combat && s.adversaries !== 'none' && <small className="muted">Compaiono quando inizia uno scontro.</small>}
          <label>
            <input type="checkbox" checked={s.showStage !== false} onChange={(e) => set({ showStage: e.target.checked })} /> Zone del teatro della mente (chi è dove, chi è in mischia)
          </label>
          <label>
            <input type="checkbox" checked={!!s.showDeathMoves} onChange={(e) => set({ showDeathMoves: e.target.checked, ...(e.target.checked ? {} : { deathMove: null }) })} /> Mosse di morte a tutta pagina (la scelta, poi l’esito)
          </label>
          <h4>Conti alla rovescia visibili</h4>
          {countdowns.length === 0 ? (
            <small className="muted">Nessun conto alla rovescia.</small>
          ) : (
            countdowns.map((c) => (
              <label key={c.id}>
                <input type="checkbox" checked={s.countdownIds.includes(c.id)} onChange={() => toggleCountdown(c.id)} /> {c.name} ({c.current})
              </label>
            ))
          )}
          <h4>Recap della campagna</h4>
          <label>
            <input
              type="checkbox"
              checked={s.showCampaignRecap}
              disabled={recapEntries.length === 0}
              onChange={(e) => {
                const checked = e.target.checked
                set({
                  ...recapSelection(selectedRecapIds(s).some((id) => recapEntries.some((entry) => entry.id === id))
                    ? selectedRecapIds(s) : checked && recapEntries.length ? [recapEntries[0].id] : []),
                  showCampaignRecap: checked,
                })
              }}
            />{' '}
            Mostra recap della campagna
          </label>
          {recapEntries.length === 0 ? (
            <small className="muted">Nessun recap con testo salvato nello storico.</small>
          ) : (
            <fieldset className="stack tight">
              <legend>Recap da mostrare insieme</legend>
              {recapEntries.map((entry) => <label key={entry.id}>
                <input type="checkbox" checked={selectedRecapIds(s).includes(entry.id)} onChange={() => {
                  const ids = selectedRecapIds(s)
                  set(recapSelection(ids.includes(entry.id) ? ids.filter((id) => id !== entry.id) : [...ids, entry.id]))
                }} /> Sessione {entry.session}: {entry.title}
              </label>)}
              <small className="muted">I recap selezionati seguono l’ordine delle sessioni. Appunti e allegati restano privati.</small>
            </fieldset>
          )}
          <label className="callout">
            <input type="checkbox" checked={s.blackout} onChange={(e) => set({ blackout: e.target.checked })} /> <b>Schermo nero</b>: pausa mentre prepari
          </label>
        </section>

        <section className="stack tight">
          <h3>Scena</h3>
          <Field label="Titolo">
            <input value={s.sceneTitle} placeholder="Es. La locanda del Corvo Zoppo" onChange={(e) => set({ sceneTitle: e.target.value })} />
          </Field>
          <Field label="Testo da leggere (riga vuota = nuovo paragrafo)">
            <textarea rows={5} value={s.sceneText} onChange={(e) => set({ sceneText: e.target.value })} />
          </Field>
          <Field label="Immagine">
            <select value={s.image} onChange={(e) => set({ image: e.target.value as PlayerScreenSettings['image'] })}>
              <option value="none">Nessuna</option>
              <option value="map" disabled={!mapKey}>
                Mappa della campagna{mapKey ? '' : ' (non impostata)'}
              </option>
              <option value="handout" disabled={!s.handoutKey}>
                Immagine caricata
              </option>
              <option value="portrait" disabled={!s.portraitKey}>
                Ritratto di {s.portraitName || 'personaggio'}{s.portraitKey ? '' : ' (non scelto)'}
              </option>
            </select>
          </Field>
          {s.image === 'map' && (
            <label>
              <input type="checkbox" checked={s.showPins} onChange={(e) => set({ showPins: e.target.checked })} /> Mostra i nomi dei luoghi (le note restano private)
            </label>
          )}
          <div className="row tight">
            <button className="small" onClick={() => fileRef.current?.click()}>
              Carica un'immagine (ritratto, oggetto, luogo)…
            </button>
            <DocumentImageImport onImport={uploadHandout} />
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => uploadHandout(e.target.files?.[0])} />
            {handoutUrl && <img src={handoutUrl} alt="Immagine caricata" style={{ height: 48, borderRadius: 6 }} />}
          </div>
          <button className="small ghost" onClick={() => set({ sceneTitle: '', sceneText: '', image: 'none' })}>
            Pulisci la scena
          </button>
        </section>
      </div>
      <RollRequestForm />
    </Modal>
  )
}
