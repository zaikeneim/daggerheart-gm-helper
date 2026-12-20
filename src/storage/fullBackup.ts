import type { BackupData } from '../store/useStore.ts'
import { isBackupableKey, isRestorableKey } from './blobRefs.ts'

export interface FullBackupFile {
  key: string
  type: string
  size: number
  data: string
}

export interface FullBackup {
  format: 'cuore-della-tavola/full-backup'
  schemaVersion: 1
  exportedAt: string
  state: BackupData
  handoutKey: string | null
  files: FullBackupFile[]
}

const FORMAT = 'cuore-della-tavola/full-backup' as const
const MAX_BYTES = 200 * 1024 * 1024

function bytesToBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

function base64ToBytes(value: string): Uint8Array {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error('Base64 non valido')
  const text = atob(value)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}

export async function buildFullBackup(
  state: BackupData,
  handoutKey: string | null,
  keys: Iterable<string>,
  read: (key: string) => Promise<Blob | undefined>,
  opts: { audio?: boolean } = {},
): Promise<FullBackup> {
  const files: FullBackupFile[] = []
  let total = 0
  for (const key of keys) {
    if (!(opts.audio ? isRestorableKey(key) : isBackupableKey(key))) continue
    const blob = await read(key)
    if (!blob) continue
    total += blob.size
    // con l'audio si arriva presto al limite della rilettura: meglio fermarsi qui che scaricare un file che non si ripristina
    if (total > MAX_BYTES) throw new Error(opts.audio
      ? 'Con i file audio il backup supera i 200 MB: esportalo senza audio'
      : 'Il backup completo supera i 200 MB: riduci i file inclusi prima di esportarlo')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    files.push({ key, type: blob.type || 'application/octet-stream', size: bytes.byteLength, data: bytesToBase64(bytes) })
  }
  return { format: FORMAT, schemaVersion: 1, exportedAt: new Date().toISOString(), state, handoutKey, files }
}

export function parseFullBackup(raw: unknown): FullBackup {
  if (!raw || typeof raw !== 'object') throw new Error('Backup non valido')
  const value = raw as Partial<FullBackup>
  if (value.format !== FORMAT) throw new Error('Formato di backup non riconosciuto')
  if (value.schemaVersion !== 1) throw new Error('Versione del backup non supportata')
  if (!value.state || typeof value.state !== 'object' || !Array.isArray((value.state as BackupData).pcs) || typeof (value.state as BackupData).fear !== 'number') {
    throw new Error('Stato del backup non valido')
  }
  if (value.handoutKey !== null && typeof value.handoutKey !== 'string') throw new Error('Riferimento handout non valido')
  if (!Array.isArray(value.files)) throw new Error('Elenco file non valido')
  let total = 0
  const files = value.files.map((file) => {
    if (!file || typeof file.key !== 'string' || !isRestorableKey(file.key)) throw new Error('Il backup contiene una chiave file non consentita')
    if (typeof file.type !== 'string' || !Number.isSafeInteger(file.size) || file.size < 0 || typeof file.data !== 'string') throw new Error('Metadati file non validi')
    const bytes = base64ToBytes(file.data)
    if (bytes.byteLength !== file.size) throw new Error(`Dimensione non valida per ${file.key}`)
    total += bytes.byteLength
    if (total > MAX_BYTES) throw new Error('Il backup supera il limite di 200 MB')
    return { key: file.key, type: file.type, size: file.size, data: file.data }
  })
  return { format: FORMAT, schemaVersion: 1, exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : '', state: value.state as BackupData, handoutKey: value.handoutKey ?? null, files }
}

export async function restoreFiles(files: FullBackupFile[], write: (key: string, blob: Blob) => Promise<unknown>): Promise<void> {
  for (const file of files) {
    const bytes = base64ToBytes(file.data)
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    await write(file.key, new Blob([buffer], { type: file.type }))
  }
}

export function detectBackupKind(raw: unknown): 'full' | 'legacy' | 'unknown' {
  if (raw && typeof raw === 'object') {
    if ((raw as { format?: unknown }).format === FORMAT) return 'full'
    const value = raw as { pcs?: unknown; fear?: unknown }
    if (Array.isArray(value.pcs) && typeof value.fear === 'number') return 'legacy'
  }
  return 'unknown'
}
