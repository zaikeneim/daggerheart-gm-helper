import { notify } from '../components/ui/dialogStore.ts'
import { type AutosaveDeps, type AutosaveResult, autosaveNow, autosaveSupported, chooseAutosaveFile, loadAutosaveStatus, stopAutosave, useAutosave } from '../storage/autosaveFile.ts'
import { loadAutosaveHandle, saveAutosaveHandle } from '../storage/autosaveHandleStore.ts'
import { fullBackupData } from './backupActions.ts'
import { useStore } from './useStore.ts'

const deps: AutosaveDeps = {
  loadHandle: loadAutosaveHandle,
  saveHandle: saveAutosaveHandle,
  backupJson: async () => JSON.stringify(await fullBackupData(), null, 2),
  onSaved: () => useStore.getState().markBackupDone(),
  now: Date.now,
}

function report(result: AutosaveResult): void {
  const file = useAutosave.getState().fileName
  if (result === 'saved') notify(`Backup salvato in «${file}».`, { kind: 'success' })
  else if (result === 'needs-permission')
    notify('Salvataggio automatico in pausa: il browser chiede di nuovo il permesso per il file.', {
      kind: 'warning',
      duration: 0,
      action: { label: 'Consenti', run: () => void autosaveNow(deps, true).then(report) },
    })
  else if (result === 'denied') notify('Permesso negato: il salvataggio automatico è in pausa. Riattivalo in Dati.', { kind: 'warning' })
  else if (result === 'error') notify(`Salvataggio su file non riuscito: ${useAutosave.getState().lastError}`, { kind: 'error' })
}

export const saveNowToFile = () => autosaveNow(deps, true).then(report)
export const chooseFile = () => chooseAutosaveFile(deps, 'cuore-della-tavola.cuore-backup.json').then((r) => r !== 'no-file' && report(r))
export const stopFileAutosave = () => stopAutosave(deps)

/** All'avvio: stato del file scelto, e un salvataggio a ogni «Nuova sessione» */
export function startFileAutosave(): () => void {
  if (!autosaveSupported()) return () => undefined
  void loadAutosaveStatus(deps)
  return useStore.subscribe((s, prev) => {
    if (s.session > prev.session && s.activeCampaignId === prev.activeCampaignId && useAutosave.getState().fileName) void autosaveNow(deps, false).then(report)
  })
}
