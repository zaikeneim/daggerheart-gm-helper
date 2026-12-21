import { useState } from 'react'
import { docxToBlocks } from '../../import/adventure/docx.ts'
import { markdownToBlocks } from '../../import/adventure/markdown.ts'
import { type AdventureDraft, structureAdventure } from '../../import/adventure/structure.ts'
import type { AdventureOriginKind } from '../../types.ts'
import { confirmFileLang } from '../fileLanguage.ts'
import { t } from '../../i18n/i18n.ts'

export const ADVENTURE_ACCEPT = '.docx,.pdf,.md,.markdown,.txt'

/** I PDF brevi si analizzano subito; per quelli lunghi il GM sceglie prima le pagine */
const PDF_AUTO_PAGES = 20

const extOf = (file: File) => file.name.toLowerCase().split('.').pop() ?? ''

/** Bozza da un documento Word o Markdown (i PDF passano da useAdventureFile, che chiede le pagine) */
export async function parseAdventureFile(file: File): Promise<AdventureDraft> {
  const ext = extOf(file)
  let kind: AdventureOriginKind
  let blocks
  if (ext === 'docx') {
    kind = 'docx'
    blocks = await docxToBlocks(new Uint8Array(await file.arrayBuffer()))
  } else if (ext === 'md' || ext === 'markdown' || ext === 'txt') {
    kind = 'markdown'
    blocks = markdownToBlocks(await file.text())
  } else if (ext === 'doc') {
    throw new Error(t('Il vecchio formato .doc non è supportato: salva il documento come .docx.'))
  } else {
    throw new Error(t('Formato non riconosciuto: usa un PDF, un documento Word (.docx) o Markdown (.md, .txt).'))
  }
  if (blocks.length === 0) throw new Error(t('Il documento è vuoto.'))
  return structureAdventure(blocks, { fileName: file.name, kind })
}

export type PdfSource = { name: string; bytes: Uint8Array; pages: number }

/**
 * Lettura del file di un'avventura, condivisa da importazione e aggiornamento: Word e Markdown
 * subito, i PDF lunghi dopo la scelta delle pagine. onDraft riceve la bozza, onReset la toglie.
 */
export function useAdventureFile(onDraft: (draft: AdventureDraft) => void, onReset: () => void) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pdf, setPdf] = useState<PdfSource | null>(null)
  const [range, setRange] = useState({ from: 1, to: 1 })
  const [progress, setProgress] = useState('')

  /** La bozza arriva all'anteprima solo se la lingua del documento è quella dell'app o il GM conferma */
  async function offer(draft: AdventureDraft, pdf: boolean) {
    if (await confirmFileLang(draft.adventure.lang, { pdf, keeps: t('testi delle scene, nomi e blocchi statistiche resteranno come nel documento.') })) onDraft(draft)
    else onReset()
  }

  async function analysePdf(file: PdfSource, from: number, to: number) {
    setBusy(true)
    setError('')
    try {
      const { pdfToBlocks } = await import('../../import/adventure/pdf.ts')
      // pdf.js si prende il buffer: gli si passa sempre una copia
      const { blocks } = await pdfToBlocks(file.bytes.slice(), { from, to }, 'auto', (p) => setProgress(t('Pagina {done} di {total}…', { done: p.done, total: p.total })))
      if (blocks.length === 0) throw new Error(t('Nessun testo nelle pagine scelte (il PDF potrebbe essere solo immagini).'))
      await offer(structureAdventure(blocks, { fileName: file.name, kind: 'pdf' }), true)
    } catch (e) {
      onReset()
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProgress('')
      setBusy(false)
    }
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    onReset()
    setPdf(null)
    try {
      if (extOf(file) === 'pdf') {
        const { pdfPageCount } = await import('../../import/adventure/pdf.ts')
        const bytes = new Uint8Array(await file.arrayBuffer())
        const pages = await pdfPageCount(bytes)
        const loaded = { name: file.name, bytes, pages }
        setPdf(loaded)
        setRange({ from: 1, to: pages })
        setBusy(false)
        if (pages <= PDF_AUTO_PAGES) await analysePdf(loaded, 1, pages)
        return
      }
      await offer(await parseAdventureFile(file), false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return { error, setError, busy, pdf, range, setRange, progress, pick, analysePdf }
}

export type AdventureFileState = ReturnType<typeof useAdventureFile>
