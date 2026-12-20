import { chooseFile, saveNowToFile, stopFileAutosave } from '../store/autosaveActions.ts'
import { autosaveSupported, useAutosave } from '../storage/autosaveFile.ts'
import { dateTimeLabel } from '../utils.ts'

/** Dati → salvataggio automatico su file (solo nei browser con la File System Access API) */
export function AutosaveFilePanel() {
  const { fileName, lastSavedAt, needsPermission } = useAutosave()
  if (!autosaveSupported()) return null
  return (
    <div className="stack tight">
      <h4>Salvataggio automatico su file</h4>
      {fileName ? (
        <>
          <small>
            File: <b>{fileName}</b> · {lastSavedAt ? `ultimo salvataggio ${dateTimeLabel(lastSavedAt)}` : 'nessun salvataggio in questa visita'}
          </small>
          {needsPermission && <small className="tag warn">In pausa: dopo il riavvio il browser chiede di nuovo il permesso.</small>}
          <div className="row tight">
            <button className="small primary" onClick={() => void saveNowToFile()}>
              {needsPermission ? 'Riattiva e salva ora' : 'Salva ora'}
            </button>
            <button className="small" onClick={() => void chooseFile()}>
              Cambia file…
            </button>
            <button className="small ghost" onClick={() => void stopFileAutosave()}>
              Smetti
            </button>
          </div>
        </>
      ) : (
        <>
          <small className="muted">Scegli un file (per esempio in una cartella sincronizzata): l’app vi scrive il backup completo a ogni «Nuova sessione» e quando lo chiedi.</small>
          <div className="row tight">
            <button className="small" onClick={() => void chooseFile()}>
              Scegli il file…
            </button>
          </div>
        </>
      )}
    </div>
  )
}
