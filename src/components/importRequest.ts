import { create } from 'zustand'

/**
 * Canale dell'import unico: chi ha un file (pulsante «Importa…», trascinamento, Dati)
 * lo passa qui e l'ImportHub montato in App lo riconosce e lo porta a destinazione.
 */
export const useImportRequest = create<{ file: File | null }>(() => ({ file: null }))

export function requestImport(file: File): void {
  useImportRequest.setState({ file })
}

let picker: (() => void) | null = null

/** L'ImportHub registra il suo selettore di file, sempre montato (anche se il menu che l'ha chiesto si chiude) */
export function registerImportPicker(open: (() => void) | null): void {
  picker = open
}

/** Apre il selettore di file dell'import unico */
export function pickImportFile(): void {
  picker?.()
}

/** Legge (e consuma) il file in attesa */
export function takeImportRequest(): File | null {
  const { file } = useImportRequest.getState()
  if (file) useImportRequest.setState({ file: null })
  return file
}
