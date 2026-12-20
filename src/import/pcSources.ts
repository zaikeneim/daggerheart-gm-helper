import { isSheetFile, PC_SHEET_MAX_BYTES, readSheetFile, sanitizePc, SheetError, type SheetReadResult } from '../rules/pcSheet.ts'
import { detectBackupKind } from '../storage/fullBackup.ts'
import { migrateState, STORE_VERSION } from '../store/useStore.ts'
import { sanitizeCustomClass } from '../rules/classes.ts'
import type { AdventurePregen, CustomClass, PC } from '../types.ts'
import type { DocBlock } from './adventure/docBlocks.ts'
import { officialSheetsInPages } from './officialSheet.ts'
import { blocksFromFile, labelledSheetsInPages, SHEET_PDF_MAX_PAGES } from './pcDocuments.ts'

/** Un backup completo con mappe e immagini può essere grande; oltre questo è sospetto */
const MAX_JSON_BYTES = 250 * 1024 * 1024

export type PcSource =
  | { kind: 'sheet'; fileName: string; sheet: SheetReadResult }
  | { kind: 'backup'; fileName: string; pcs: PC[]; warnings: string[]; classes: CustomClass[] }
  /** pregens: schede ufficiali compilate già lette dal PDF (le posizioni contano più del testo) */
  | { kind: 'document'; fileName: string; blocks: DocBlock[]; pregens?: AdventurePregen[] }

/** PG di un backup (semplice o completo), migrati e controllati, senza toccare i file allegati */
export function pcsFromBackup(raw: unknown): { pcs: PC[]; warnings: string[]; classes: CustomClass[] } {
  const kind = detectBackupKind(raw)
  if (kind === 'unknown') throw new SheetError('Il file JSON non è né una scheda né un backup di Cuore della Tavola.')
  const state = (kind === 'full' ? (raw as { state?: unknown }).state : raw) as { version?: number; pcs?: unknown; customClasses?: unknown } | undefined
  if (!state || !Array.isArray(state.pcs)) throw new SheetError('Il backup non contiene personaggi.')
  const migrated = (migrateState({ pcs: state.pcs }, typeof state.version === 'number' ? state.version : STORE_VERSION).pcs as unknown[]) ?? []
  const pcs: PC[] = []
  const warnings: string[] = []
  migrated.forEach((x, i) => {
    const pc = sanitizePc(x)
    if (typeof pc === 'string') warnings.push(`Personaggio ${i + 1} scartato: ${pc}.`)
    else pcs.push(pc)
  })
  if (pcs.length === 0) throw new SheetError('Il backup non contiene personaggi validi.')
  const classes = Array.isArray(state.customClasses) ? state.customClasses.map(sanitizeCustomClass).filter((c): c is CustomClass => !!c) : []
  return { pcs, warnings, classes }
}

/** Riconosce il file scelto: scheda, backup o documento da cui leggere le schede */
export async function readPcSource(file: File): Promise<PcSource> {
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'pdf') {
    const { pdfPositionedPages } = await import('./adventure/pdf.ts')
    const pages = await pdfPositionedPages(new Uint8Array(await file.arrayBuffer()), SHEET_PDF_MAX_PAGES)
    const official = officialSheetsInPages(pages)
    const pregens = official.length ? official : labelledSheetsInPages(pages)
    if (pregens.length) return { kind: 'document', fileName: file.name, blocks: [], pregens }
  }
  if (ext !== 'json') return { kind: 'document', fileName: file.name, blocks: await blocksFromFile(file) }
  if (file.size > MAX_JSON_BYTES) throw new SheetError('Il file è troppo grande per essere una scheda o un backup.')
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    throw new SheetError('Il file JSON è danneggiato o incompleto.')
  }
  if (isSheetFile(raw)) {
    if (file.size > PC_SHEET_MAX_BYTES) throw new SheetError('Il file di schede è troppo grande.')
    return { kind: 'sheet', fileName: file.name, sheet: readSheetFile(raw) }
  }
  return { kind: 'backup', fileName: file.name, ...pcsFromBackup(raw) }
}
