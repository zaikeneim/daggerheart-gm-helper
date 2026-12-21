import { useRef, useState, type MouseEvent } from 'react'
import { useBlobUrl } from '../../storage/useBlobUrl.ts'
import { setCampaignMapImage } from '../../store/imageActions.ts'
import { isPinRevealed } from '../../rules/mapPins.ts'
import { uid, useStore } from '../../store/useStore.ts'
import type { MapPin } from '../../types.ts'
import { Empty, Field, Modal } from '../common.tsx'
import { DocumentImageImport } from '../DocumentImageImport.tsx'
import { canPointAtMap } from '../../rules/mapPointer.ts'
import { pointAtMap } from '../../store/mapPointerActions.ts'
import { MapPointerMarker } from '../MapPointerMarker.tsx'
import { locationOfPin } from '../../rules/locationPins.ts'
import { openCampaignTab } from '../../views/campaignTab.ts'
import { useMapLinks } from './mapLinks.ts'
import { atmosphereOf, pinLinkKey } from '../../audio/atmosphere.ts'
import { playMood } from '../../audio/engine.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

export function MapPanel() {
  const campaign = useStore((s) => s.campaign)
  const setCampaign = useStore((s) => s.setCampaign)
  const { url, missing } = useBlobUrl(campaign.mapKey)
  const [editing, setEditing] = useState<MapPin | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const screen = useStore((s) => s.playerScreen)
  const [pointerMode, setPointerMode] = useState(false), [pointerProblem, setPointerProblem] = useState('')
  const [pointerX, setPointerX] = useState(50), [pointerY, setPointerY] = useState(50)
  const canPoint = canPointAtMap(screen, campaign.mapKey) && !!url && !missing
  // luogo da posizionare, arrivando da Campagna → Luoghi
  const placing = useMapLinks((s) => s.placing)

  async function upload(file: Blob | undefined) {
    if (file) await setCampaignMapImage(file)
  }

  function addPin(e: MouseEvent<HTMLDivElement>) {
    if (pointerMode) {
      const rect = e.currentTarget.getBoundingClientRect()
      setPointerProblem(pointAtMap(campaign.mapKey, (e.clientX - rect.left) / rect.width * 100, (e.clientY - rect.top) / rect.height * 100) ?? '')
      return
    }
    if ((e.target as HTMLElement).closest('.map-pin')) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    if (placing) {
      // il luogo scelto nella scheda Luoghi: subito sulla mappa, nascosto ai giocatori
      setCampaign({ pins: [...campaign.pins, { id: uid('pin'), x, y, label: placing.label, note: placing.note, revealed: false }] })
      useMapLinks.setState({ placing: null })
      return
    }
    // i luoghi nuovi restano del GM finché non li rivela al tavolo
    setEditing({ id: '', x, y, label: '', note: '', revealed: false })
  }

  function savePin(pin: MapPin) {
    const pins = pin.id ? campaign.pins.map((p) => (p.id === pin.id ? pin : p)) : [...campaign.pins, { ...pin, id: uid('pin') }]
    setCampaign({ pins })
    setEditing(null)
  }

  const frameMapKey = campaign.frame?.mapKey
  return (
    <div className="stack">
      <div className="row between">
        <small className="muted">{t('Clicca sulla mappa per aggiungere un luogo: costruitela insieme ai giocatori durante la sessione zero.')}</small>
        <span className="row tight">
          {frameMapKey && frameMapKey !== campaign.mapKey && (
            <button className="small" onClick={() => setCampaign({ mapKey: frameMapKey })}>
              {t('Usa la mappa del modello')}
            </button>
          )}
          <button className="small" onClick={() => fileRef.current?.click()}>
            {t('Carica un\'immagine…')}
          </button>
          <DocumentImageImport label={t('Importa da PDF o Word…')} onImport={upload} />
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </span>
      </div>

      {placing && (
        <div className="callout row between" role="status">
          <span>
            {t('Clicca sulla mappa dove si trova')}{' '}<b>{placing.label}</b>{t(': il segnaposto resta nascosto ai giocatori.')}
          </span>
          <button className="small ghost" onClick={() => useMapLinks.setState({ placing: null })}>
            {t('Annulla')}
          </button>
        </div>
      )}
      {url && <div className="stack tight map-pointer-tools">
        <div className="row tight">
          <button className={`small ${pointerMode ? 'active' : ''}`} aria-pressed={pointerMode} disabled={!canPoint && !pointerMode} onClick={() => { setPointerMode(!pointerMode); setPointerProblem('') }}>{pointerMode ? t('Termina puntatore') : t('Indica sulla mappa')}</button>
          <small className="muted">{canPoint ? t('Puntatore pubblico per 5 secondi. Non rivela i luoghi nascosti.') : t('Disponibile quando questa mappa è già mostrata ai giocatori, senza schermo nero o richieste a tutta pagina.')}</small>
        </div>
        {pointerMode && <div className="row tight">
          <small>{t('Clicca sulla mappa, oppure indica le coordinate percentuali:')}</small>
          <Field label={t('Puntatore X (%)')}><input type="number" min={0} max={100} value={pointerX} onChange={(e) => setPointerX(Number(e.target.value))} /></Field>
          <Field label={t('Puntatore Y (%)')}><input type="number" min={0} max={100} value={pointerY} onChange={(e) => setPointerY(Number(e.target.value))} /></Field>
          <button className="small" disabled={!canPoint} onClick={() => setPointerProblem(pointAtMap(campaign.mapKey, pointerX, pointerY) ?? '')}>{t('Indica posizione ai giocatori')}</button>
          <small role="status">{t('Modalità puntatore: i clic non creano o modificano luoghi.')}</small>
        </div>}
        {pointerProblem && <small role="alert">{pointerProblem}</small>}
      </div>}

      {!campaign.mapKey || missing ? (
        <Empty>
          {missing ? t('L\'immagine della mappa non è più in questo browser.') : t('Nessuna mappa.')}{' '}{t('Importa il manuale (le mappe dei modelli arrivano con il PDF) oppure carica un\'immagine tua.')}
        </Empty>
      ) : url ? (
        <div className="map-layout">
          <div className="map-wrap" onClick={addPin}>
            <img src={url} alt={t('Mappa della campagna')} draggable={false} />
            {campaign.pins.map((p) => (
              <span
                key={p.id}
                className={`map-pin ${selected === p.id ? 'selected' : ''} ${isPinRevealed(p) ? '' : 'pin-hidden'}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                title={`${p.note}${isPinRevealed(p) ? '' : t(' (nascosto ai giocatori)')}`.trim()}
                onClick={() => { if (!pointerMode) setSelected(selected === p.id ? null : p.id) }}
                onDoubleClick={() => { if (!pointerMode) setEditing(p) }}
              >
                {p.label}
              </span>
            ))}
            <MapPointerMarker key={screen.mapPointer?.id} settings={screen} mapKey={campaign.mapKey} />
          </div>
          <aside className="stack tight">
            <h3>{t('Luoghi ({pinsCount})', { pinsCount: campaign.pins.length })}</h3>
            {campaign.pins.length === 0 && <p className="muted">{t('Nessun luogo segnato.')}</p>}
            {campaign.pins.map((p) => (
              <div key={p.id} className={`card ${selected === p.id ? 'selected' : ''}`} style={{ padding: '0.4rem 0.6rem' }} onClick={() => setSelected(p.id)}>
                <div className="row between">
                  <b>{p.label}</b>
                  <span className="row tight">
                    <button
                      className={`small ${isPinRevealed(p) ? 'active' : 'ghost'}`}
                      aria-pressed={isPinRevealed(p)}
                      aria-label={t('{label}: visibile ai giocatori', { label: p.label })}
                      title={isPinRevealed(p) ? t('Visibile sullo schermo giocatori: clic per nasconderlo') : t('Nascosto ai giocatori: clic per rivelarlo')}
                      onClick={(e) => {
                        e.stopPropagation()
                        setCampaign({ pins: campaign.pins.map((x) => (x.id === p.id ? { ...x, revealed: !isPinRevealed(p) } : x)) })
                      }}
                    >
                      {isPinRevealed(p) ? t('Rivelato') : t('Nascosto')}
                    </button>
                    <button className="small ghost" onClick={() => setEditing(p)}>
                      {t('Modifica')}
                    </button>
                    <button className="small ghost" onClick={() => setCampaign({ pins: campaign.pins.filter((x) => x.id !== p.id) })} aria-label={t('Rimuovi {label}', { label: p.label })}>
                      <Icon name="close" />
                    </button>
                  </span>
                </div>
                {p.note && <small className="muted">{p.note}</small>}
                <PinLocationLink pin={p} />
                <PinMood pin={p} />
              </div>
            ))}
          </aside>
        </div>
      ) : (
        <p className="muted">{t('Caricamento della mappa…')}</p>
      )}
      {editing && <PinModal pin={editing} onSave={savePin} onClose={() => setEditing(null)} />}
    </div>
  )
}

function PinModal({ pin, onSave, onClose }: { pin: MapPin; onSave: (p: MapPin) => void; onClose: () => void }) {
  const [p, setP] = useState(pin)
  return (
    <Modal title={pin.id ? t('Modifica luogo') : t('Nuovo luogo')} onClose={onClose}>
      <Field label={t('Nome')}>
        <input autoFocus value={p.label} onChange={(e) => setP({ ...p, label: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && p.label.trim() && onSave(p)} />
      </Field>
      <Field label={t('Note (chi l\'ha proposto, cosa c\'è, segreti…)')}>
        <textarea rows={3} value={p.note} onChange={(e) => setP({ ...p, note: e.target.value })} />
      </Field>
      <label>
        <input type="checkbox" checked={isPinRevealed(p)} onChange={(e) => setP({ ...p, revealed: e.target.checked })} />{' '}{t('Rivelato ai giocatori (solo il nome, mai le note)')}
      </label>
      <div className="row">
        <button className="primary" disabled={!p.label.trim()} onClick={() => onSave(p)}>
          {t('Salva')}
        </button>
        <button onClick={onClose}>{t('Annulla')}</button>
      </div>
    </Modal>
  )
}

/** Atmosfera collegata al segnaposto (in Atmosfera → Collegamenti): parte solo col clic del GM */
function PinMood({ pin }: { pin: MapPin }) {
  const atmosphere = useStore((s) => s.campaign.atmosphere)
  const { moods, links } = atmosphereOf({ atmosphere })
  const mood = moods.find((m) => m.id === links[pinLinkKey(pin.id)])
  if (!mood) return null
  return (
    <button
      className="small ghost"
      onClick={(e) => {
        e.stopPropagation()
        void playMood(mood.id)
      }}
    >
      <Icon name="music" />{' '}{t('Atmosfera «{name}', { name: mood.name })}»
    </button>
  )
}

/** Un segnaposto con il nome di un luogo (o di un suo punto di riferimento) apre quel luogo */
function PinLocationLink({ pin }: { pin: MapPin }) {
  const locations = useStore((s) => s.campaign.locations)
  const location = locations?.length ? locationOfPin(pin, locations) : undefined
  if (!location) return null
  return (
    <button
      className="small ghost"
      onClick={(e) => {
        e.stopPropagation()
        useMapLinks.setState({ openLocationId: location.id })
        openCampaignTab('locations')
      }}
    >
      {t('Apri il luogo «{name}', { name: location.name })}»
    </button>
  )
}

