import type { PDFPageProxy } from 'pdfjs-dist'
import { openPdf } from '../adventure/pdf.ts'

export type ScanPageProgress = (page: number, pages: number) => void

async function pageImage(page: PDFPageProxy): Promise<Blob> {
  const size = page.getViewport({ scale: 1 })
  // Limita la memoria del canvas per PDF con pagine insolitamente grandi.
  const viewport = page.getViewport({ scale: Math.min(3, 2200 / Math.max(size.width, size.height)) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(viewport.width))
  canvas.height = Math.max(1, Math.ceil(viewport.height))
  try {
    await page.render({ canvas, viewport }).promise
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Pagina PDF non convertibile in immagine'))
    }))
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export function createPdfScanReader(signal: AbortSignal) {
  let worker: Worker | undefined

  function close() {
    worker?.terminate()
    worker = undefined
  }

  function recognize(image: Blob): Promise<string> {
    signal.throwIfAborted()
    const current = worker ??= new Worker(new URL('./scanWorker.ts', import.meta.url), { type: 'module' })
    return new Promise<string>((resolve, reject) => {
      const finish = () => {
        current.onmessage = null
        current.onerror = null
        signal.removeEventListener('abort', abort)
      }
      const fail = (reason: unknown) => {
        finish()
        close()
        reject(reason)
      }
      const abort = () => fail(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      current.onerror = () => fail(new Error('Motore OCR non disponibile'))
      current.onmessage = ({ data }: MessageEvent<{ text?: string }>) => {
        if (typeof data.text !== 'string') {
          fail(new Error('Pagina PDF non leggibile con OCR'))
          return
        }
        finish()
        resolve(data.text)
      }
      current.postMessage(image)
    })
  }

  async function read(file: Blob, onScanPage?: ScanPageProgress) {
    signal.throwIfAborted()
    const bytes = new Uint8Array(await file.arrayBuffer())
    signal.throwIfAborted()
    const task = await openPdf(bytes)
    let destruction: Promise<void> | undefined
    const destroy = () => destruction ??= task.destroy().catch(() => undefined)
    const abort = () => { void destroy() }
    signal.addEventListener('abort', abort, { once: true })
    try {
      signal.throwIfAborted()
      const doc = await task.promise
      const pages: string[] = []
      let failedPages = 0
      for (let number = 1; number <= doc.numPages; number++) {
        signal.throwIfAborted()
        const page = await doc.getPage(number)
        try {
          const content = await page.getTextContent()
          const native = content.items.flatMap((item) => 'str' in item ? [item.str] : []).join(' ').trim()
          if (native) pages.push(native)
          else {
            onScanPage?.(number, doc.numPages)
            pages.push((await recognize(await pageImage(page))).trim())
          }
        } catch {
          signal.throwIfAborted()
          failedPages++
        } finally {
          if (!signal.aborted) page.cleanup()
        }
      }
      return { text: pages.join('\n\n').trim(), failedPages }
    } finally {
      signal.removeEventListener('abort', abort)
      await destroy()
    }
  }

  return { read, close }
}
