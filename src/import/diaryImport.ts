import { documentMarkdown } from './documentText.ts'

/** Diario delle sessioni da un qualsiasi documento di testo: Word, PDF, testo semplice o Markdown. */
export const MAX_DIARY_FILE_SIZE = 20 * 1024 * 1024 // 20 MB
export const DIARY_ACCEPT = '.docx,.pdf,.txt,.md,.markdown'
const DIARY_EXT = /\.(docx|pdf|txt|md|markdown)$/i
const MAX_SECTIONS = 200

export interface DiarySection {
  /** Numero letto dal titolo «Sessione N»; assente se il documento non lo indica */
  session?: number
  title: string
  text: string
}

export const diaryBaseName = (fileName: string) => fileName.replace(DIARY_EXT, '').trim() || 'Diario importato'

/** Testo del documento in Markdown; nessun formato di un'app specifica. */
export async function readDiaryFile(file: File): Promise<string> {
  if (/\.doc$/i.test(file.name)) throw new Error('Il vecchio formato .doc non è supportato: salva il documento come .docx.')
  if (!DIARY_EXT.test(file.name)) throw new Error('Scegli un documento Word (.docx), PDF, di testo (.txt) o Markdown (.md).')
  if (file.size > MAX_DIARY_FILE_SIZE) throw new Error('Il file supera 20 MB: dividi il diario in più documenti.')
  const text = (await documentMarkdown(file)).replace(/\r\n?/g, '\n').trim()
  if (!text) throw new Error('Il documento non contiene testo leggibile. Un PDF fatto di sole immagini va prima convertito in testo.')
  return text
}

// «Sessione 3», «## Sessione 3 — Il faro», «**Session 4: Rovine**», «Seduta n. 5»
const SESSION_HEADING = /^\s{0,3}(?:#{1,6}\s*)?(?:\*\*|__)?\s*(?:sessione|session|seduta)\s*(?:n(?:[.°º]|um(?:ero)?\.?)?\s*)?(\d{1,4})\b\s*(?:[-–—:.)]\s*)?(.*?)\s*(?:\*\*|__)?\s*$/i
const cleanTitle = (s: string) => s.replace(/^[#*_\s]+|[*_\s]+$/g, '').trim()

/**
 * Divide il documento nelle sessioni indicate dai titoli «Sessione N». Senza titoli di sessione il documento
 * è una sola voce, intitolata con il primo titolo Markdown o con il nome del file. Il testo prima della prima
 * sessione resta una voce a parte, che si può escludere.
 */
export function splitDiary(text: string, fileName = ''): DiarySection[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const headings = lines.flatMap((line, i) => { const m = SESSION_HEADING.exec(line); return m ? [{ i, session: Number(m[1]), rest: cleanTitle(m[2] ?? '') }] : [] })
  const body = (from: number, to: number) => lines.slice(from, to).join('\n').replace(/^\n+|\n+$/g, '').trim()
  if (!headings.length) {
    const first = lines.find((l) => /^\s{0,3}#{1,6}\s+\S/.test(l))
    const title = first ? cleanTitle(first) : diaryBaseName(fileName)
    const content = first ? body(lines.indexOf(first) + 1, lines.length) : body(0, lines.length)
    return content || title ? [{ title, text: content || text.trim() }] : []
  }
  const sections: DiarySection[] = []
  const preamble = body(0, headings[0].i)
  if (preamble) sections.push({ title: diaryBaseName(fileName), text: preamble })
  headings.forEach((h, k) => {
    const content = body(h.i + 1, k + 1 < headings.length ? headings[k + 1].i : lines.length)
    sections.push({ session: h.session, title: h.rest || `Sessione ${h.session}`, text: content })
  })
  return sections.filter((s) => s.text || s.session !== undefined).slice(0, MAX_SECTIONS)
}

const headingLevel = (line: string) => /^\s{0,3}(#{1,6})\s/.exec(line)?.[1].length ?? 0

/**
 * Almeno due titoli «Sessione N» che dividono il documento. Se dopo la prima sessione compare un titolo
 * Markdown di livello più alto, le sessioni sono capitoli dentro archi o atti (una guida di campagna), non un diario.
 */
export function looksLikeDiary(markdown: string): boolean {
  const lines = markdown.split(/\r?\n/)
  const sessions = lines.flatMap((line, i) => (SESSION_HEADING.test(line) ? [{ i, level: headingLevel(line) }] : []))
  if (sessions.length < 2) return false
  const level = Math.min(...sessions.map((s) => s.level).filter((l) => l > 0), 7)
  return !lines.slice(sessions[0].i + 1).some((line) => { const l = headingLevel(line); return l > 0 && l < level })
}
