import { allReferencedBlobKeys } from '../storage/blobRefs.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { getBlob } from '../storage/blobStore.ts'
import { buildFullBackup } from '../storage/fullBackup.ts'
import { downloadJson, downloadText } from '../utils.ts'
import { PERSIST_KEY, useStore } from './useStore.ts'

const today = () => new Date().toISOString().slice(0, 10)

/** Backup semplice: lo stato dell'app in un file JSON */
export function downloadSimpleBackup(): void {
  const state = useStore.getState()
  downloadJson(`daggerheart-gm-${today()}.json`, state.exportBackup())
  state.markBackupDone()
}

/** Contenuto del backup completo (anche per il salvataggio automatico su file, sempre senza audio) */
export async function fullBackupData(opts: { audio?: boolean } = {}) {
  const state = useStore.getState()
  const keys = await allReferencedBlobKeys(state, getBlob, { forBackup: true })
  return buildFullBackup(state.exportBackup(), state.playerScreen.handoutKey, keys, getBlob, opts)
}

/**
 * Backup completo: stato più mappe, immagini, trascrizioni e campagne archiviate; con `audio` anche i file della
 * biblioteca audio. Restituisce il numero di file
 */
export async function downloadFullBackup(opts: { audio?: boolean } = {}): Promise<number> {
  const state = useStore.getState()
  const backup = await fullBackupData(opts)
  downloadJson(`daggerheart-gm-${today()}.cuore-backup.json`, backup)
  state.markBackupDone()
  return backup.files.length
}

/** Dopo un errore dell'interfaccia: se lo stato non si esporta, salva così com'è ciò che c'è nel browser */
export function downloadEmergencyBackup(): void {
  try {
    downloadSimpleBackup()
  } catch {
    downloadText(`daggerheart-gm-emergenza-${today()}.json`, readPersistedRaw(PERSIST_KEY), 'application/json')
  }
}
