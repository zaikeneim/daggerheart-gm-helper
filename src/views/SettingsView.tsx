import { useRef, useState, type ReactNode } from 'react'
import { LanguagePicker } from '../components/LanguagePicker.tsx'
import { NumberField } from '../components/common.tsx'
import { ImportButton } from '../components/ImportHub.tsx'
import { AutosaveFilePanel } from '../components/AutosaveFilePanel.tsx'
import { PdfImport } from '../components/PdfImport.tsx'
import { PACE_MODES } from '../rules/variants.ts'
import type { PaceMode } from '../types.ts'
import { PrintedCardsImport } from '../components/PrintedCardsImport.tsx'
import { StorageMaintenance } from '../components/StorageMaintenance.tsx'
import { confirmDialog, notify } from '../components/ui/dialogStore.ts'
import { downloadFullBackup, downloadSimpleBackup } from '../store/backupActions.ts'
import { restoreBackupFile } from '../store/restoreBackup.ts'
import { useStore } from '../store/useStore.ts'
import { lastBackupLabel } from '../storage/backupReminder.ts'
import { readTheme, setTheme, THEME_LABELS, type ThemeChoice } from '../theme.ts'
import { setWakeLockPref, useWakeLockPref, wakeLockSupported } from '../wakeLock.ts'
import { usePcsInPlay } from '../components/usePcsInPlay.ts'
import { requestNewSession } from '../components/session/newSessionFlowStore.ts'

export function SettingsView() {
  const settings = useStore((s) => s.settings)
  const pcs = usePcsInPlay()
  const firstStepsDismissed = useStore((s) => !!s.settings.firstStepsDismissed)
  const { setSettings, resetAll, setFear, addLog } = useStore.getState()
  const fileRef = useRef<HTMLInputElement>(null)
  const [theme, setThemeChoice] = useState<ThemeChoice>(readTheme)
  const audioTracks = useStore((s) => s.audioTracks)
  const [includeAudio, setIncludeAudio] = useState(false)
  const audioMb = audioTracks.reduce((n, t) => n + (t.size || 0), 0) / 1024 / 1024

  async function onBackupFile(file: File | undefined) {
    if (file) await restoreBackupFile(file)
  }

  async function exportFullBackup() {
    try {
      const files = await downloadFullBackup({ audio: includeAudio })
      notify(`Backup completo esportato (${files} file).`, { kind: 'success' })
    } catch (e) {
      notify(`Backup non esportato: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' })
    }
  }

  return (
    <div className="grid cols-2">
      <section className="panel stack">
        <h3>Campagna</h3>
        <div className="row">
          <button
            onClick={() => {
              setFear(pcs.length)
              addLog('fear', `Paura iniziale di campagna impostata a ${pcs.length} (numero di PG)`)
            }}
          >
            Imposta Paura iniziale = n. PG ({pcs.length})
          </button>
          <button onClick={requestNewSession}>Inizia nuova sessione</button>
        </div>
        <small className="muted">La Paura si conserva tra le sessioni. "Nuova sessione" incrementa il contatore, azzera i riflettori e segna l'inizio nel diario.</small>
        <label>
          <input type="checkbox" checked={settings.starsWishesBeforeNewSession !== false} onChange={(e) => setSettings({ starsWishesBeforeNewSession: e.target.checked })} />
          Proponi Stelle e desideri prima di iniziare una nuova sessione
        </label>
        <label>
          <input type="checkbox" checked={!!settings.archiveBeforeNewSession} onChange={(e) => setSettings({ archiveBeforeNewSession: e.target.checked })} />
          Ricordami di archiviare la sessione prima di iniziarne una nuova
        </label>
        <h3>Regole opzionali e varianti della tavola</h3>
        <small className="muted">Valgono per questa campagna. Le voci «della casa» non sono nel manuale: parlatene alla sessione zero.</small>
        <label className="field">
          <span>Ritmo degli scontri (dal prossimo scontro; quello in corso si cambia dalla sua pagina)</span>
          <select value={settings.pace ?? 'spotlight'} onChange={(e) => setSettings({ pace: e.target.value as PaceMode })}>
            {(Object.entries(PACE_MODES) as [PaceMode, (typeof PACE_MODES)[PaceMode]][]).map(([id, v]) => (
              <option key={id} value={id}>
                {v.label} — {v.source === 'manuale' ? `manuale p. ${v.page}` : 'della casa'}
              </option>
            ))}
          </select>
        </label>
        <small className="muted">{PACE_MODES[settings.pace ?? 'spotlight'].hint}</small>
        {settings.pace === 'tokens' && (
          <NumberField label="Gettoni azione per PG" value={settings.actionTokens ?? 3} min={1} max={6} onChange={(n) => setSettings({ actionTokens: n })} />
        )}
        <VariantToggle checked={settings.massiveDamage} onChange={(v) => setSettings({ massiveDamage: v })} page={91}>
          Danno massiccio: danno ≥ doppio della soglia Grave segna 4 PF
        </VariantToggle>
        <VariantToggle checked={!!settings.gridRanges} onChange={(v) => setSettings({ gridRanges: v })} page={104}>
          Distanze precise: mostra le caselle da 2,5 cm accanto alle portate (Mischia 1, Prossima 3, Ravvicinata 6, Lontana 12, Remota 13+)
        </VariantToggle>
        <VariantToggle checked={!!settings.goldCoins} onChange={(v) => setSettings({ goldCoins: v })} page={106}>
          Monete d'oro: 10 monete = 1 manciata, per un'economia più minuta
        </VariantToggle>
        <VariantToggle checked={!!settings.guaranteedProjects} onChange={(v) => setSettings({ guaranteedProjects: v })} page={183}>
          Progetti sempre in avanzamento: critico 4, Speranza 3, Paura 2, fallimento 1
        </VariantToggle>
        <VariantToggle checked={!!settings.nonLethal} onChange={(v) => setSettings({ nonLethal: v })} source="Hope & Fear">
          Campagna meno letale (es. Castle High): le mosse di morte mettono il PG fuori gioco per un po' invece di ucciderlo
        </VariantToggle>
        <VariantToggle checked={!!settings.hopeForFear} onChange={(v) => setSettings({ hopeForFear: v })}>
          Speranza in prestito: un PG senza Speranza può dare 1 Paura al GM per guadagnarne 1
        </VariantToggle>
        <h3>Espansioni</h3>
        <label>
          <input type="checkbox" checked={!settings.hideHopeFear} onChange={(e) => setSettings({ hideHopeFear: !e.target.checked })} />
          Hope & Fear: classi, discendenze, comunità e trasformazioni tra le scelte dei personaggi
        </label>
        <small className="muted">I personaggi che già le usano mantengono i loro strumenti al tavolo anche se l'opzione è spenta.</small>
      </section>

      <section className="panel stack">
        <h3>Carte stampabili</h3>
        <PrintedCardsImport />
      </section>

      <section className="panel stack">
        <LanguagePicker />
        <label className="field">
          <span>Tema di questo dispositivo (lo schermo giocatori resta scuro)</span>
          <select
            value={theme}
            onChange={(e) => {
              const next = e.target.value as ThemeChoice
              setThemeChoice(next)
              setTheme(next)
            }}
          >
            {Object.entries(THEME_LABELS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <WakeLockToggle />
        {firstStepsDismissed && <button onClick={() => setSettings({ firstStepsDismissed: false })}>Mostra di nuovo i primi passi</button>}
        <a href="#/dati/icone">Catalogo delle icone</a>
        <h3>Importa un file</h3>
        <p className="muted">
          Schede dei personaggi, backup, avventure, manuale e supplementi, carte stampabili, diari delle sessioni (Word, PDF o testo) e immagini: l’app riconosce il file e lo porta nel posto giusto. Puoi anche trascinarlo in un punto qualunque della
          pagina.
        </p>
        <div className="row">
          <ImportButton className="primary" label="Importa un file…" />
        </div>
        <h3>Backup</h3>
        <p className="muted">
          Il backup semplice contiene lo stato dell’app. Quello completo aggiunge mappe caricate, immagini per i giocatori, trascrizioni e le avventure che possono uscire dal browser, ma mai contenuti del manuale.
        </p>
        <div className="row">
          <button onClick={downloadSimpleBackup}>Esporta backup (.json)</button>
          <button onClick={exportFullBackup}>Esporta backup completo (con mappe e immagini)</button>
          <button onClick={() => fileRef.current?.click()}>Ripristina backup…</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onBackupFile(e.target.files?.[0])} />
        </div>
        {audioTracks.length > 0 && (
          <label>
            <input type="checkbox" checked={includeAudio} onChange={(e) => setIncludeAudio(e.target.checked)} /> Nel backup completo includi anche i file audio ({audioTracks.length}{' '}
            {audioTracks.length === 1 ? 'brano' : 'brani'}, {audioMb < 0.1 ? 'meno di 0,1' : audioMb.toFixed(1).replace('.', ',')} MB; limite 200 MB)
          </label>
        )}
        <LastBackup />
        <AutosaveFilePanel />
        <h3>Zona pericolosa</h3>
        <button
          className="danger"
          onClick={async () => {
            const ok = await confirmDialog({
              title: 'Cancellare tutti i dati?',
              message: 'PG, bestiario, scontri, conti alla rovescia e diario verranno eliminati. Non si può annullare: prima esporta un backup.',
              confirmLabel: 'Cancella tutto',
              danger: true,
            })
            if (ok) resetAll()
          }}
        >
          Cancella tutti i dati
        </button>
      </section>

      <section className="panel stack" style={{ gridColumn: '1 / -1' }}>
        <h3>Importa il compendio dal manuale (italiano o inglese)</h3>
        <PdfImport />
      </section>
      <StorageMaintenance />
    </div>
  )
}

function LastBackup() {
  const last = useStore((s) => s.lastBackupAt)
  const [now] = useState(Date.now)
  return <small className="muted">Ultimo backup: {lastBackupLabel(last, now)}.</small>
}

function VariantToggle({ checked, onChange, page, source, children }: { checked: boolean; onChange: (v: boolean) => void; page?: number; source?: string; children: ReactNode }) {
  const origin = page ? `manuale p. ${page}` : (source ?? 'della casa')
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {children}{' '}
      <span className={`tag ${page || source ? '' : 'warn'}`}>{origin}</span>
    </label>
  )
}

/** Schermo sempre acceso durante la sessione, su questo dispositivo (anche nella finestra dei giocatori) */
function WakeLockToggle() {
  const enabled = useWakeLockPref((s) => s.enabled)
  const supported = wakeLockSupported()
  return (
    <label>
      <input type="checkbox" checked={enabled && supported} disabled={!supported} onChange={(e) => setWakeLockPref(e.target.checked)} /> Schermo sempre acceso mentre l’app è aperta
      {supported ? ' (anche la finestra dei giocatori)' : ' — non disponibile in questo browser'}
    </label>
  )
}
