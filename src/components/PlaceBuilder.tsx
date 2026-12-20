import { useState } from 'react'
import { BIOMES, type Biome } from '../data/places.ts'
import { buildPlace, placeText, type PlaceSketch } from '../rules/places.ts'
import { newStage } from '../rules/stage.ts'
import { uid, useStore } from '../store/useStore.ts'
import { copyText } from '../utils.ts'
import { QuestionsPanel } from './QuestionsPanel.tsx'
import { Icon } from './ui/Icon.tsx'

export function PlaceBuilder() {
  const combat = useStore((s) => s.combat)
  const pcs = useStore((s) => s.pcs)
  const { setPlayerScreen, setStage, setCampaign, addLog } = useStore.getState()
  const [biome, setBiome] = useState<Biome>('città')
  const [name, setName] = useState('')
  const [place, setPlace] = useState<PlaceSketch | null>(null)
  const [msg, setMsg] = useState('')

  function generate() {
    setPlace(buildPlace(biome, Math.random, name))
    setMsg('')
  }

  function applyZones(p: PlaceSketch) {
    if (!combat) return
    const base = newStage(
      pcs.filter((x) => !x.dead).map((x) => x.id),
      combat.adversaries.filter((a) => !a.defeated).map((a) => a.id),
      () => uid('zone'),
    )
    setStage({ ...base, zones: base.zones.map((z, i) => ({ ...z, name: p.zones[i] ?? z.name })) })
    setMsg('Zone applicate allo scontro in corso.')
  }

  return (
    <div className="stack tight">
      <div className="row tight">
        <select value={biome} onChange={(e) => setBiome(e.target.value as Biome)} aria-label="Tipo di luogo">
          {(Object.keys(BIOMES) as Biome[]).map((b) => (
            <option key={b} value={b}>
              {BIOMES[b].label}
            </option>
          ))}
        </select>
        <input value={name} placeholder="Nome (facoltativo)" onChange={(e) => setName(e.target.value)} aria-label="Nome del luogo" style={{ flex: 1, minWidth: '8rem' }} />
        <button className="primary" onClick={generate}>
          <Icon name="dice" /> Costruisci
        </button>
      </div>
      {place && (
        <div className="stack tight">
          <h4 style={{ margin: 0 }}>{place.name}</h4>
          <p className="generated">{place.arrival}</p>
          <dl className="place-sheet">
            <dt>Atmosfera</dt>
            <dd>{place.mood}</dd>
            <dt>Storia</dt>
            <dd>{place.history}</dd>
            <dt>Chi comanda</dt>
            <dd>{place.ruler}</dd>
            <dt>Sensi</dt>
            <dd>
              tatto: {place.senses.tatto} · gusto: {place.senses.gusto}
            </dd>
            <dt>Da visitare</dt>
            <dd>{place.pois.join(' · ')}</dd>
            <dt>Pericolo</dt>
            <dd>{place.hazard}</dd>
            <dt>Segreto</dt>
            <dd>{place.secret}</dd>
            <dt>Svolta</dt>
            <dd>{place.twist}</dd>
            <dt>Zone di scontro</dt>
            <dd>{place.zones.join(' · ')}</dd>
          </dl>
          <div className="row tight">
            <button className="small" onClick={() => setPlayerScreen({ sceneTitle: place.name, sceneText: place.arrival })} title="Titolo e descrizione d’arrivo nella finestra dei giocatori">
              <Icon name="screen" /> Ai giocatori
            </button>
            {combat && (
              <button className="small" onClick={() => applyZones(place)}>
                Usa come zone dello scontro
              </button>
            )}
            <button
              className="small"
              onClick={() => {
                const notes = useStore.getState().campaign.notes
                setCampaign({ notes: `${notes ? `${notes}\n\n` : ''}${placeText(place)}` })
                addLog('note', `Nuovo luogo: ${place.name}`)
                setMsg('Aggiunto alle note della campagna.')
              }}
            >
              Salva nelle note
            </button>
            <button className="small ghost" onClick={() => copyText(placeText(place))}>
              Copia
            </button>
          </div>
          {msg && <small className="muted">{msg}</small>}
          <details>
            <summary>Domande ai giocatori su questo luogo</summary>
            <QuestionsPanel defaultMoment="luogo" compact extraPlaces={[place.name]} />
          </details>
        </div>
      )}
    </div>
  )
}
