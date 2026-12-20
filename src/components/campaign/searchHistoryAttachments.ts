import { DIARY_ACCEPT, MAX_DIARY_FILE_SIZE, readDiaryFile } from '../../import/diaryImport.ts'
import { getBlob } from '../../storage/blobStore.ts'
import { fold } from '../../storage/bookIndex.ts'
import type { CampaignHistoryEntry, HistoryAttachment } from '../../types.ts'

const extensions = DIARY_ACCEPT.split(',')

interface ScanOptions {
  includeScans?: boolean
  onScanPage?: (progress: { name: string; page: number; pages: number }) => void
}

function isTextAttachment(file: HistoryAttachment): boolean {
  const name = file.name.toLowerCase()
  return extensions.some((extension) => name.endsWith(extension))
}

function excerpt(text: string, query: string, words: string[]): string | null {
  const folded = fold(text)
  if (!words.every((word) => folded.includes(word))) return null
  const at = folded.includes(query) ? folded.indexOf(query) : folded.indexOf(words[0])
  const start = Math.max(0, at - 90)
  const end = Math.min(text.length, at + Math.max(query.length, 20) + 150)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`
}

/** Legge i soli allegati della campagna aperta. Testo ed estratti vivono nella ricerca fino alla chiusura. */
export async function searchHistoryAttachments(history: CampaignHistoryEntry[], query: string, signal: AbortSignal, options: ScanOptions = {}) {
  const documents = new Map(
    history.flatMap((entry) => (entry.attachments ?? []).filter(isTextAttachment).map((file) => [file.blobKey, file] as const)),
  )
  const words = query.split(/\s+/).filter(Boolean)
  const matches = new Map<string, string>()
  let readable = 0
  let unreadable = 0
  let failedPages = 0
  if (!words.length) return { matches, readable, unreadable, failedPages }

  let scanReader: ReturnType<typeof import('../../import/ocr/pdfScanReader.ts')['createPdfScanReader']> | undefined
  try {
    for (const [key, file] of documents) {
      if (signal.aborted) break
      try {
        const blob = await getBlob(key)
        if (signal.aborted) break
        if (!blob || blob.size > MAX_DIARY_FILE_SIZE) {
          unreadable++
          continue
        }
        let text: string
        if (options.includeScans && file.name.toLowerCase().endsWith('.pdf')) {
          const { createPdfScanReader } = await import('../../import/ocr/pdfScanReader.ts')
          scanReader ??= createPdfScanReader(signal)
          const result = await scanReader.read(blob, (page, pages) => options.onScanPage?.({ name: file.name, page, pages }))
          text = result.text
          failedPages += result.failedPages
        } else {
          text = await readDiaryFile(new File([blob], file.name, { type: blob.type }))
        }
        if (signal.aborted) break
        if (!text) {
          unreadable++
          continue
        }
        readable++
        const match = excerpt(text, query, words)
        if (match !== null) matches.set(key, match)
      } catch {
        if (signal.aborted) break
        unreadable++
      }
    }
  } finally {
    scanReader?.close()
  }
  return { matches, readable, unreadable, failedPages }
}
