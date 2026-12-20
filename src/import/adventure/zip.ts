/**
 * Lettura minima di un archivio ZIP (come i .docx), senza dipendenze: directory
 * centrale + decompressione "deflate-raw" nativa del browser (DecompressionStream).
 */

const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

export class ZipError extends Error {}

/** Un documento vero non si avvicina a questi limiti: oltre, è un archivio costruito per saturare la memoria */
export const ZIP_MAX_ENTRIES = 2000
export const ZIP_MAX_INFLATED = 64 * 1024 * 1024

function findEndOfCentralDirectory(view: DataView): number {
  // il commento finale può essere lungo fino a 65535 byte
  const min = Math.max(0, view.byteLength - 22 - 0xffff)
  for (let i = view.byteLength - 22; i >= min; i--) {
    if (view.getUint32(i, true) === EOCD) return i
  }
  throw new ZipError('Il file non è un archivio valido (manca la directory ZIP).')
}

export function listZipEntries(bytes: Uint8Array): { name: string; method: number; compressedSize: number; localOffset: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocd = findEndOfCentralDirectory(view)
  const count = view.getUint16(eocd + 10, true)
  if (count > ZIP_MAX_ENTRIES) throw new ZipError(`L’archivio contiene troppi file (${count}): non sembra un documento.`)
  let p = view.getUint32(eocd + 16, true)
  const decoder = new TextDecoder()
  const out = []
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== CENTRAL) throw new ZipError('Directory ZIP danneggiata.')
    const method = view.getUint16(p + 10, true)
    const compressedSize = view.getUint32(p + 20, true)
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    const localOffset = view.getUint32(p + 42, true)
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen))
    out.push({ name, method, compressedSize, localOffset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

async function inflateRaw(data: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new ZipError('Questo browser non sa aprire i file .docx: salva il documento come .md o PDF.')
  }
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new ZipError(`Il documento decompresso supera i ${Math.round(maxBytes / 1024 / 1024)} MB: non sembra un file di testo.`)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.byteLength
  }
  return out
}

/** Contenuto di un file dell'archivio, o null se non c'è */
export async function readZipEntry(bytes: Uint8Array, name: string, maxBytes = ZIP_MAX_INFLATED): Promise<Uint8Array | null> {
  const entry = listZipEntries(bytes).find((e) => e.name === name)
  if (!entry) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const p = entry.localOffset
  if (view.getUint32(p, true) !== LOCAL) throw new ZipError('Voce ZIP danneggiata.')
  const start = p + 30 + view.getUint16(p + 26, true) + view.getUint16(p + 28, true)
  const data = bytes.subarray(start, start + entry.compressedSize)
  if (entry.method === 0) return data.slice()
  if (entry.method === 8) return inflateRaw(data, maxBytes)
  throw new ZipError(`Compressione ZIP non supportata (${entry.method}).`)
}

export async function readZipText(bytes: Uint8Array, name: string, maxBytes = ZIP_MAX_INFLATED): Promise<string | null> {
  const data = await readZipEntry(bytes, name, maxBytes)
  return data ? new TextDecoder().decode(data) : null
}
