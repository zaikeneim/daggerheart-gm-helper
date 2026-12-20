import { listZipEntries, readZipEntry, ZipError } from './adventure/zip.ts'

export interface DocumentImage {
  id: string
  name: string
  blob: Blob
}

export type DocumentImageProgress = { done: number; total: number; label: string }

const DOCX_IMAGE = /^word\/media\/([^/]+)$/i
const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

function extension(name: string): string {
  return name.toLowerCase().split('.').pop() ?? ''
}

export function docxImageEntries(bytes: Uint8Array): string[] {
  return listZipEntries(bytes)
    .map((entry) => entry.name.match(DOCX_IMAGE)?.[1])
    .filter((name): name is string => Boolean(name && MIME_BY_EXTENSION[extension(name)]))
}

async function pngBlob(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Il browser non può preparare l’immagine.')
    context.drawImage(bitmap, 0, 0)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Conversione PNG non riuscita.'))), 'image/png'))
  } finally {
    bitmap.close()
  }
}

export async function docxToPngs(bytes: Uint8Array, onProgress?: (progress: DocumentImageProgress) => void): Promise<DocumentImage[]> {
  const names = docxImageEntries(bytes)
  if (names.length === 0) throw new ZipError('Il documento Word non contiene immagini PNG, JPEG, WebP o GIF.')
  const images: DocumentImage[] = []
  for (const [index, name] of names.entries()) {
    onProgress?.({ done: index + 1, total: names.length, label: name })
    const content = await readZipEntry(bytes, `word/media/${name}`)
    if (!content) continue
    images.push({ id: `docx-${index + 1}`, name, blob: await pngBlob(new Blob([content as BlobPart], { type: MIME_BY_EXTENSION[extension(name)] })) })
  }
  if (images.length === 0) throw new Error('Nessuna immagine del documento può essere convertita in PNG.')
  return images
}

async function openPdf(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs.getDocument({ data, disableFontFace: true, verbosity: 0 })
}

export async function pdfToPngs(data: Uint8Array, onProgress?: (progress: DocumentImageProgress) => void): Promise<DocumentImage[]> {
  const task = await openPdf(data.slice())
  try {
    const doc = await task.promise
    const images: DocumentImage[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      onProgress?.({ done: pageNumber, total: doc.numPages, label: `Pagina ${pageNumber}` })
      const page = await doc.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1.5 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Il browser non può renderizzare il PDF.')
      await page.render({ canvas, canvasContext: context, viewport }).promise
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Conversione PNG non riuscita.'))), 'image/png'))
      images.push({ id: `pdf-${pageNumber}`, name: `pagina-${pageNumber}.png`, blob })
    }
    return images
  } finally {
    void task.destroy()
  }
}

export async function extractDocumentImages(file: File, onProgress?: (progress: DocumentImageProgress) => void): Promise<DocumentImage[]> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const ext = extension(file.name)
  if (ext === 'docx') return docxToPngs(bytes, onProgress)
  if (ext === 'pdf') return pdfToPngs(bytes, onProgress)
  throw new Error('Scegli un documento Word (.docx) o PDF.')
}
