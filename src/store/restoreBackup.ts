import { confirmDialog, notify } from '../components/ui/dialogStore.ts'
import { putBlob } from '../storage/blobStore.ts'
import { detectBackupKind, parseFullBackup, restoreFiles } from '../storage/fullBackup.ts'
import { type BackupData, useStore } from './useStore.ts'

/** Ripristina un backup semplice o completo dopo la conferma; esito e errori in una notifica */
export async function restoreBackupFile(file: File): Promise<boolean> {
  const { importBackup, setPlayerScreen } = useStore.getState()
  try {
    const raw = JSON.parse(await file.text()) as unknown
    const kind = detectBackupKind(raw)
    if (kind === 'unknown') throw new Error('Formato non riconosciuto')
    const replace = { confirmLabel: 'Sostituisci i dati', danger: true }
    if (kind === 'legacy') {
      if (!(await confirmDialog({ title: 'Ripristinare il backup?', message: 'I dati attuali saranno sostituiti da quelli del backup.', ...replace }))) return false
      importBackup(raw as BackupData)
      notify('Backup semplice ripristinato.', { kind: 'success' })
      return true
    }
    const backup = parseFullBackup(raw)
    if (!(await confirmDialog({ title: 'Ripristinare il backup completo?', message: `I dati attuali saranno sostituiti; si ripristinano anche ${backup.files.length} file (mappe, immagini, trascrizioni).`, ...replace }))) return false
    await restoreFiles(backup.files, putBlob)
    importBackup(backup.state)
    if (backup.handoutKey && backup.files.some((f) => f.key === backup.handoutKey)) setPlayerScreen({ handoutKey: backup.handoutKey, image: 'none' })
    notify(`Backup completo ripristinato (${backup.files.length} file).`, { kind: 'success' })
    return true
  } catch (e) {
    notify(`Backup non ripristinato: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' })
    return false
  }
}
