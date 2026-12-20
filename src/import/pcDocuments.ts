import { nameKey } from '../rules/compendiumMatch.ts'
import { SheetError } from '../rules/pcSheet.ts'
import { pregenToPc, type PregenLibrary, type PregenMode } from '../rules/pregen.ts'
import type { AdventurePregen, PC } from '../types.ts'
import type { DocBlock } from './adventure/docBlocks.ts'
import { docxToBlocks } from './adventure/docx.ts'
import { markdownToBlocks } from './adventure/markdown.ts'
import { parsePregen, pregenSubsection } from './adventure/pregens.ts'
import { canonicalDomain } from './vocab.ts'

/** Oltre queste pagine un PDF non è una raccolta di schede: meglio l'import delle avventure */
export const SHEET_PDF_MAX_PAGES = 40

const SHEET_SECTION = /(pregenerat|pre-generat|personaggi pronti|ready-made characters|schede dei personaggi|character sheets)/i

/** Blocchi di un documento con schede: Markdown, Word o PDF con testo */
export async function blocksFromFile(file: File): Promise<DocBlock[]> {
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'docx') return docxToBlocks(new Uint8Array(await file.arrayBuffer()))
  if (ext === 'md' || ext === 'markdown' || ext === 'txt') return markdownToBlocks(await file.text())
  if (ext === 'pdf') {
    const { pdfPageCount, pdfToBlocks } = await import('./adventure/pdf.ts')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const pages = await pdfPageCount(bytes)
    if (pages > SHEET_PDF_MAX_PAGES) throw new SheetError(`Il PDF ha ${pages} pagine: se è un’avventura, importala da Campagna → Avventura; i pregenerati arriveranno con lei.`)
    const { blocks } = await pdfToBlocks(bytes.slice(), {}, 'auto')
    return blocks
  }
  if (ext === 'doc') throw new SheetError('Il vecchio formato .doc non è supportato: salva il documento come .docx.')
  throw new SheetError('Formato non riconosciuto: usa un file di scheda (.json), Markdown, Word o PDF con testo.')
}

/**
 * Schede in un documento: un titolo per personaggio con le sue sottosezioni fino al successivo.
 * Se c'è una sezione «Personaggi pregenerati» contano solo le sue voci.
 */
export function sheetsInBlocks(blocks: DocBlock[]): AdventurePregen[] {
  const start = blocks.findIndex((b) => b.kind === 'heading' && SHEET_SECTION.test(b.text))
  const sectionLevel = start >= 0 && blocks[start].kind === 'heading' ? blocks[start].level : 0
  const scope = start >= 0 ? blocks.slice(start + 1) : blocks
  const groups: { name: string; level: number; blocks: DocBlock[] }[] = []
  let current: (typeof groups)[number] | null = null
  for (const b of scope.flatMap((b): DocBlock[] => b.kind === 'para' && b.text.includes('\n') ? b.text.split('\n').filter((text) => text.trim()).map((text) => ({ ...b, text })) : [b])) {
    const named = b.kind === 'para' ? /^(?:nome(?: del personaggio)?|(?:character )?name):\s*(.+)$/i.exec(b.text.trim()) : null
    if (named) {
      // Un nome esplicito apre una scheda anche quando il PDF non ha titoli tipografici.
      if (!current || current.blocks.length > 0) {
        current = { name: named[1].trim(), level: 1, blocks: [] }
        groups.push(current)
      } else current.name = named[1].trim()
    }
    if (b.kind === 'heading') {
      if (start >= 0 && b.level <= sectionLevel) break
      if (current && (pregenSubsection(b.text) !== null || b.level > current.level)) {
        current.blocks.push(b)
        continue
      }
      current = { name: b.text.replace(/^\s*\d+[.)]\s+/, '').trim(), level: b.level, blocks: [] }
      groups.push(current)
      continue
    }
    current?.blocks.push(b)
  }
  return groups.map((g, i) => parsePregen(`sheet-${i + 1}`, g.name, g.blocks)).filter((p): p is AdventurePregen => p !== null)
}

/** PDF personali con una riga «Campo: valore»: conserva le righe prima che diventino paragrafi. */
export function labelledSheetsInPages(pages: { x: number; y: number; text: string }[][]): AdventurePregen[] {
  const blocks: DocBlock[] = []
  for (const page of pages) {
    const rows: { y: number; items: typeof page }[] = []
    for (const item of [...page].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const row = rows.at(-1)
      if (row && Math.abs(row.y - item.y) <= 2) row.items.push(item)
      else rows.push({ y: item.y, items: [item] })
    }
    blocks.push(...rows.map((row): DocBlock => ({ kind: 'para', style: 'body', text: row.items.sort((a, b) => a.x - b.x).map((i) => i.text).join(' ').trim() })))
  }
  return sheetsInBlocks(blocks)
}

/** «Abilità del dominio Lama, livello 1, costo di recupero 1 (in riserva).» scritto dall'export Markdown */
const CARD_INTRO = /^(?:Abilità|Incantesimo|Grimorio) del dominio ([^,]+), livello \d+, costo di recupero \d+( \(in riserva\))?\.\s*/

export interface SheetFromDocument {
  pc: PC
  fromManual: string[]
  fromDocument: string[]
}

/** PG completi dalle schede di un documento, come per i pregenerati delle avventure */
export function pcsFromBlocks(blocks: DocBlock[], mode: PregenMode, lib: PregenLibrary, fileName: string): SheetFromDocument[] {
  return pcsFromPregens(sheetsInBlocks(blocks), mode, lib, fileName)
}

/** PG completi da schede già lette (dal testo o, per le schede ufficiali compilate, dalle posizioni) */
export function pcsFromPregens(pregens: AdventurePregen[], mode: PregenMode, lib: PregenLibrary, fileName: string): SheetFromDocument[] {
  return pregens.map((p) => {
    const reserve = new Set(p.cards.filter((c) => c.kind === 'domain' && CARD_INTRO.exec(c.text)?.[2]).map((c) => nameKey(c.name)))
    const { pc, fromManual, fromDocument } = pregenToPc(p, mode, lib, fileName)
    const domainCards = pc.domainCards.map((d) => {
      const intro = CARD_INTRO.exec(d.card.text)
      const card = intro ? { ...d.card, domain: d.card.domain || canonicalDomain(intro[1]) || '', text: d.card.text.slice(intro[0].length).trim() } : d.card
      return { ...d, card, inLoadout: d.inLoadout && !reserve.has(nameKey(d.card.name)) }
    })
    // l'intestazione delle note è pensata per i pregenerati delle avventure
    const notes = pc.notes.replace(/^Pregenerato dell’avventura «[^»]*»/, `Scheda importata da «${fileName}»`)
    return { pc: { ...pc, domainCards, notes }, fromManual, fromDocument }
  })
}
