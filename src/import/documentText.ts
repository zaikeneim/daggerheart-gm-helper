import { blocksToMarkdown } from './campaignBundle.ts'
import { stripFrontMatter } from './adventure/markdown.ts'
import type { PdfAdventureProgress } from './adventure/pdf.ts'

/** Estensioni dei documenti di testo che ogni import accetta, oltre ai propri formati */
export const DOCUMENT_ACCEPT = '.md,.markdown,.txt,.docx,.pdf'

/**
 * Il testo di un documento in Markdown: i file .md e .txt così come sono, Word e PDF passando per
 * i blocchi (titoli, paragrafi, tabelle, testo da leggere). Così ogni lettore Markdown accetta anche
 * .docx e PDF.
 */
export async function documentMarkdown(file: File, onProgress?: (p: PdfAdventureProgress) => void): Promise<string> {
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'md' || ext === 'markdown' || ext === 'txt' || ext === 'srt') return stripFrontMatter(await file.text())
  if (ext === 'docx') {
    const { docxToBlocks } = await import('./adventure/docx.ts')
    return blocksToMarkdown(await docxToBlocks(new Uint8Array(await file.arrayBuffer())))
  }
  if (ext === 'pdf') {
    const { pdfToBlocks } = await import('./adventure/pdf.ts')
    const { blocks } = await pdfToBlocks(new Uint8Array(await file.arrayBuffer()), {}, 'auto', onProgress)
    return blocksToMarkdown(blocks)
  }
  if (ext === 'doc') throw new Error('Il vecchio formato .doc non è supportato: salva il documento come .docx.')
  // JSON e altri formati di testo: li legge chi li chiede
  return file.text()
}
