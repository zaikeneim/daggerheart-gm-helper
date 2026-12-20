/**
 * Domande per la creazione del nemico lette da un PDF dell'utente, come la «Scheda di creazione del nemico» dei
 * materiali dei modelli di campagna: riquadri da ritagliare, uno per domanda, su una o più colonne. Il testo resta nel
 * browser: qui ci sono solo le regole per riconoscere i riquadri.
 */
import { linesOf, type PdfPageText, type TextBit, type TextLine } from './printedCards.ts'

/** Una domanda chiude il riquadro con il punto di domanda, anche seguito da virgolette o parentesi */
const QUESTION_END = /\?["»”’)\]]?$/
const MIN_LENGTH = 12
const MAX_LENGTH = 400
/** Sotto questo numero di riquadri con domanda la pagina non è una scheda di domande (indice, tabelle, testo) */
const MIN_PER_PAGE = 3

/** Righe consecutive della stessa colonna, divise dove lo stacco supera l'interlinea */
function blocks(lines: TextLine[]): TextLine[][] {
  const out: TextLine[][] = []
  let current: TextLine[] = []
  for (const line of lines) {
    const prev = current.at(-1)
    const gap = prev ? prev.y - line.y : 0
    if (prev && (gap > Math.max(prev.size, line.size) * 1.6 || Math.abs(prev.size - line.size) > 1.5)) {
      out.push(current)
      current = []
    }
    current.push(line)
  }
  if (current.length) out.push(current)
  return out
}

/** Ricompone il riquadro: le parole spezzate col trattino a fine riga si riuniscono */
function joinLines(lines: TextLine[]): string {
  return lines.reduce((text, line) => {
    if (!text) return line.text
    return /[a-zà-ÿ]-$/i.test(text) && /^[a-zà-ÿ]/.test(line.text) ? text.slice(0, -1) + line.text : `${text} ${line.text}`
  }, '')
}

const isQuestion = (text: string) => QUESTION_END.test(text) && text.length >= MIN_LENGTH && text.length <= MAX_LENGTH && /^[\p{Lu}¿"«“‘(]/u.test(text)

/** Domande in ordine di pagina, colonna e altezza; i doppioni si scartano */
export function parseVillainQuestions(pages: PdfPageText[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const page of pages) {
    const center = (b: TextBit) => b.x + (b.w ?? 0) / 2
    const columns = [page.bits.filter((b) => center(b) < page.width / 2), page.bits.filter((b) => center(b) >= page.width / 2)]
    const found = columns.flatMap((bits) => blocks(linesOf(bits)).map(joinLines)).filter(isQuestion)
    if (found.length < MIN_PER_PAGE) continue
    for (const q of found) {
      const key = q.toLocaleLowerCase('it')
      if (seen.has(key)) continue
      seen.add(key)
      out.push(q)
    }
  }
  return out
}

export async function readVillainPdf(file: File, onProgress?: (p: { done: number; total: number }) => void): Promise<string[]> {
  const { openPdf, readPageTexts } = await import('./printedCards.ts')
  const task = await openPdf(new Uint8Array(await file.arrayBuffer()))
  try {
    return parseVillainQuestions(await readPageTexts(await task.promise, onProgress))
  } finally {
    void task.destroy()
  }
}
