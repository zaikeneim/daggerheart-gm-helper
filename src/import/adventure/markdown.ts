import type { DocBlock } from './docBlocks.ts'

/**
 * Avventura scritta in Markdown (o testo semplice) → blocchi.
 * - `#`, `##`, `###` (e oltre) → titoli di livello 1–3
 * - `> testo` → testo da leggere ai giocatori
 * - `**Nome.** testo` o `**Nome — ruolo.** testo` → paragrafo con attacco in grassetto
 * - tabelle con `|` → tabella
 * Righe consecutive formano un paragrafo; una riga vuota lo chiude.
 */
/**
 * Toglie l'intestazione YAML («front matter» tra due righe `---`) che altri strumenti mettono in testa ai
 * Markdown: sono metadati, non testo del documento. Una riga orizzontale in testa senza «chiave: valore» resta.
 */
export function stripFrontMatter(source: string): string {
  const m = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(source)
  if (!m) return source
  const lines = m[1].split(/\r?\n/).filter((l) => l.trim() !== '')
  const yaml = lines.length > 0 && /^[\w-]+\s*:/.test(lines[0]) && lines.every((l) => /^(?:[\w-]+\s*:|\s+\S|-\s|#)/.test(l))
  return yaml ? source.slice(m[0].length) : source
}

export function markdownToBlocks(source: string): DocBlock[] {
  const blocks: DocBlock[] = []
  const lines = stripFrontMatter(source).replace(/\r\n?/g, '\n').split('\n')
  let para: string[] = []
  let quote: string[] = []
  let table: string[][] = []

  // gli a capo restano: nelle schede degli avversari separano le statistiche
  const flushPara = () => {
    if (para.length) pushPara(blocks, para.join('\n'), 'body')
    para = []
  }
  const flushQuote = () => {
    // una riga vuota dentro la citazione ("> ") separa i paragrafi da leggere
    let chunk: string[] = []
    const out = () => {
      if (chunk.length) pushPara(blocks, chunk.join(' '), 'readAloud')
      chunk = []
    }
    for (const q of quote) {
      if (q.trim() === '') out()
      else chunk.push(q.trim())
    }
    out()
    quote = []
  }
  const flushTable = () => {
    if (table.length) blocks.push({ kind: 'table', rows: table })
    table = []
  }
  const flushAll = () => {
    flushPara()
    flushQuote()
    flushTable()
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/)
    if (heading) {
      flushAll()
      const level = Math.min(heading[1].length, 3) as 1 | 2 | 3
      blocks.push({ kind: 'heading', level, text: stripInline(heading[2]) })
      continue
    }
    if (/^\s*>/.test(line)) {
      flushPara()
      flushTable()
      quote.push(line.replace(/^\s*>\s?/, ''))
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flushPara()
      flushQuote()
      const cells = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => stripInline(c.trim()))
      // riga di separazione "|---|:---:|"
      if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) table.push(cells)
      continue
    }
    if (line.trim() === '') {
      flushAll()
      continue
    }
    flushQuote()
    flushTable()
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/)
    if (item) {
      // ogni voce di elenco è un paragrafo a sé
      flushPara()
      para.push(item[1].trim())
      flushPara()
      continue
    }
    // una riga che inizia in grassetto apre una nuova voce ("**Faro perduto.** …")
    if (/^\s*(\*\*|__)\S/.test(line)) flushPara()
    para.push(line.trim())
  }
  flushAll()
  return blocks
}

function pushPara(blocks: DocBlock[], text: string, style: 'body' | 'readAloud') {
  const lead = text.match(/^(\*\*|__)(.+?)\1\s*/)
  const plain = stripInline(text).trim()
  if (!plain) return
  if (lead) {
    blocks.push({ kind: 'para', text: plain, style, leadIn: stripInline(lead[2]).trim() })
  } else {
    blocks.push({ kind: 'para', text: plain, style })
  }
}

/** Toglie grassetto, corsivo, codice e link lasciando il testo */
function stripInline(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])[*_]([^*_\s][^*_]*?)[*_](?=[^\w*]|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
}
