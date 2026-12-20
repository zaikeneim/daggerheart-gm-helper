import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { Library } from '../store/useStore.ts'
import { detectLang, detectSrd, findMapPages, findRanges, indexPage, pageText, parseBook, preparePage, readOutline, type BookIndex, type Ranges } from './book.ts'
import type { BookLang } from './vocab.ts'

export interface ImportProgress {
  phase: 'loading' | 'reading' | 'parsing' | 'maps'
  done: number
  total: number
}

export interface FrameMap {
  /** slug del nome del frame, per collegare la mappa al frame */
  frameSlug: string
  blob: Blob
}

export interface PdfImportResult extends Omit<Library, 'customClasses'> {
  lang: BookLang
  /** SRD 2.0 al posto del manuale: stessi dati in inglese, più quelli di Hope & Fear */
  srd: boolean
  warnings: string[]
  /** Pagine lette per sezione (1-based) */
  ranges: Ranges
  maps: FrameMap[]
  /** Testo del manuale per la ricerca rapida (solo se richiesto) */
  index: BookIndex | null
}

async function renderPage(doc: PDFDocumentProxy, n: number, targetWidth = 2000): Promise<Blob> {
  const page = await doc.getPage(n)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: targetWidth / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  // intent "print": niente requestAnimationFrame, così il render prosegue anche se la scheda è in secondo piano
  await page.render({ canvas, viewport, intent: 'print' }).promise
  page.cleanup()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Render della mappa fallito'))), 'image/jpeg', 0.85))
}

/**
 * Legge il PDF del manuale nel browser (nessun upload: il file resta sul computer)
 * ed estrae avversari, ambienti, carte dominio, armi, armature, bottino e campaign frame (con le mappe).
 * Riconosce il manuale inglese e l'edizione italiana. Con `withIndex` conserva anche il testo
 * di tutte le pagine per la ricerca nel manuale.
 */
export async function importFromPdf(file: File, onProgress?: (p: ImportProgress) => void, withIndex = true): Promise<PdfImportResult> {
  onProgress?.({ phase: 'loading', done: 0, total: 1 })
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const data = new Uint8Array(await file.arrayBuffer())
  // fontExtraProperties: i nomi dei glifi servono a ricostruire le cifre dei font senza Unicode (vedi pageText)
  const task = pdfjs.getDocument({ data, disableFontFace: true, fontExtraProperties: true, verbosity: 0 })
  const doc = await task.promise
  try {
    const outline = await readOutline(doc)
    const ranges = findRanges(outline, doc.numPages)
    const known = Object.values(ranges).filter((r): r is [number, number] => !!r)
    // senza segnalibri (o per l'indice) si legge tutto il documento: i parser riconoscono da soli le sezioni
    const wanted = new Set<number>()
    if (known.length === 0 || withIndex) for (let n = 1; n <= doc.numPages; n++) wanted.add(n)
    for (const [from, to] of known) for (let n = from; n <= to; n++) wanted.add(n)

    const raw = new Map<number, string>()
    const pagesToRead = [...wanted].sort((a, b) => a - b)
    for (const [i, n] of pagesToRead.entries()) {
      raw.set(n, await pageText(doc, n))
      onProgress?.({ phase: 'reading', done: i + 1, total: pagesToRead.length })
    }
    onProgress?.({ phase: 'parsing', done: 0, total: 1 })

    const sample = [...raw.values()].slice(0, 40).join('\n')
    const lang = detectLang(outline, sample)
    const srd = detectSrd(outline, sample)
    const pages = pagesToRead.map((page) => ({ page, text: preparePage(raw.get(page) ?? '', lang) }))
    const { library, warnings } = parseBook(pages, ranges, lang)

    // mappe dei frame: pagine illustrate, salvate come immagini
    const maps: FrameMap[] = []
    const mapPages = findMapPages(
      outline,
      library.campaignFrames.map((f) => f.name),
    )
    for (const [i, m] of mapPages.entries()) {
      onProgress?.({ phase: 'maps', done: i, total: mapPages.length })
      try {
        maps.push({ frameSlug: m.frameSlug, blob: await renderPage(doc, m.page) })
      } catch (e) {
        warnings.push(`Mappa a pagina ${m.page} non disponibile: ${e instanceof Error ? e.message : String(e)}`)
      }
    }

    const title = outline.length ? file.name.replace(/\.pdf$/i, '') : file.name
    const index: BookIndex | null = withIndex ? { lang, title, pages: pages.map((p) => indexPage(p.page, p.text, outline)).filter((p) => p.text.length > 0) } : null

    return { ...library, lang, srd, warnings, ranges, maps, index }
  } finally {
    await task.destroy()
  }
}
