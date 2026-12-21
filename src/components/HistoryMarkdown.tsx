import { createElement, type ReactNode } from 'react'
import { t } from '../i18n/i18n.ts'

/** Only explicit, non-executable destinations can become links in a recap. */
function safeHref(destination: string): string | null {
  if ([...destination].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)) return null
  if (/^#[A-Za-z][A-Za-z0-9_.:-]*$/.test(destination)) return destination
  if (!/^(?:https?:\/\/|mailto:)/i.test(destination)) return null
  try {
    const url = new URL(destination)
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? destination : null
  } catch {
    return null
  }
}

function linkEnd(text: string, from: number): number {
  let depth = 1
  for (let i = from; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === '(') depth++
    else if (text[i] === ')' && --depth === 0) return i
  }
  return -1
}

/** Inline markup creates React elements, never HTML or image resources. */
function inline(text: string, depth = 0, allowLinks = true): ReactNode[] {
  if (depth >= 8) return [text]
  const nodes: ReactNode[] = []
  let plain = ''
  const flush = () => {
    if (plain) nodes.push(plain)
    plain = ''
  }
  for (let i = 0; i < text.length;) {
    if (text[i] === '\\' && /[\\`*_[\]<>!|]/.test(text[i + 1] ?? '')) {
      plain += text[i + 1]
      i += 2
      continue
    }
    if (text[i] === '`') {
      const marker = text.slice(i).match(/^`+/)![0]
      const end = text.indexOf(marker, i + marker.length)
      if (end !== -1) {
        flush()
        nodes.push(<code key={i}>{text.slice(i + marker.length, end)}</code>)
        i = end + marker.length
        continue
      }
    }
    // Preserve image notation literally: a recap must not load remote images.
    const image = text[i] === '!' && text[i + 1] === '['
    const labelStart = image ? i + 1 : i
    if ((image || allowLinks) && text[labelStart] === '[') {
      const labelEnd = text.indexOf('](', labelStart + 1)
      const end = labelEnd === -1 ? -1 : linkEnd(text, labelEnd + 2)
      if (end !== -1) {
        const raw = text.slice(i, end + 1)
        const href = image ? null : safeHref(text.slice(labelEnd + 2, end))
        if (href) {
          flush()
          nodes.push(<a key={i} href={href} rel="noopener noreferrer">{inline(text.slice(labelStart + 1, labelEnd), depth + 1, false)}</a>)
        } else plain += raw
        i = end + 1
        continue
      }
    }
    if (text[i] === '<') {
      const end = text.indexOf('>', i + 1)
      if (end !== -1) {
        plain += text.slice(i, end + 1)
        i = end + 1
        continue
      }
    }
    const marker = text.startsWith('**', i) || text.startsWith('__', i)
      ? text.slice(i, i + 2)
      : text[i] === '*' || text[i] === '_' ? text[i] : null
    if (marker && !(marker === '_' && /[\p{L}\p{N}]/u.test(text[i - 1] ?? ''))) {
      const end = text.indexOf(marker, i + marker.length)
      if (end > i + marker.length) {
        flush()
        nodes.push(createElement(marker.length === 2 ? 'strong' : 'em', { key: i }, inline(text.slice(i + marker.length, end), depth + 1, allowLinks)))
        i = end + marker.length
        continue
      }
    }
    plain += text[i++]
  }
  flush()
  return nodes
}

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.+)$/
const LIST = /^ {0,3}([-+*]|\d+[.)])[ \t]+(.*)$/
const QUOTE = /^ {0,3}>[ \t]?(.*)$/
const RULE = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/
const startsBlock = (line: string) => FENCE.test(line) || HEADING.test(line) || LIST.test(line) || QUOTE.test(line) || RULE.test(line)

function tableCells(line: string): string[] {
  const cells = ['']
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && i + 1 < line.length) cells[cells.length - 1] += line[i] + line[++i]
    else if (line[i] === '|') cells.push('')
    else cells[cells.length - 1] += line[i]
  }
  if (!cells[0].trim()) cells.shift()
  if (!cells.at(-1)?.trim()) cells.pop()
  return cells.map((cell) => cell.trim())
}

function tableHeader(lines: string[], index: number) {
  if (!lines[index]?.includes('|')) return null
  const headers = tableCells(lines[index])
  const separators = tableCells(lines[index + 1] ?? '')
  if (!headers.length || headers.length !== separators.length || !separators.every((cell) => /^:?-{2,}:?$/.test(cell))) return null
  const alignments = separators.map((cell): 'left' | 'center' | 'right' =>
    cell.endsWith(':') ? cell.startsWith(':') ? 'center' : 'right' : 'left')
  return { headers, alignments }
}

function blocks(lines: string[], depth = 0): ReactNode[] {
  if (depth >= 8) return [<p key="text" style={{ whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</p>]
  const nodes: ReactNode[] = []
  for (let i = 0; i < lines.length;) {
    if (!lines[i].trim()) { i++; continue }
    const start = i
    const fence = lines[i].match(FENCE)
    if (fence) {
      const body: string[] = []
      const close = new RegExp(`^ {0,3}${fence[1][0]}{${fence[1].length},}\\s*$`)
      i++
      while (i < lines.length && !close.test(lines[i])) body.push(lines[i++])
      if (i < lines.length) i++
      nodes.push(<pre key={start}><code>{body.join('\n')}</code></pre>)
      continue
    }
    if (RULE.test(lines[i])) {
      nodes.push(<hr key={start} />)
      i++
      continue
    }
    const table = tableHeader(lines, i)
    if (table) {
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].includes('|') && !startsBlock(lines[i])) {
        const cells = tableCells(lines[i])
        if (cells.length !== table.headers.length) break
        rows.push(cells)
        i++
      }
      nodes.push(<div key={start} className="table-wrap" role="region" aria-label={t('Tabella del documento')} tabIndex={0}>
        <table>
          <thead><tr>{table.headers.map((cell, column) => <th key={column} scope="col" style={{ textAlign: table.alignments[column] }}>{inline(cell)}</th>)}</tr></thead>
          <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) => <td key={column} style={{ textAlign: table.alignments[column] }}>{inline(cell)}</td>)}</tr>)}</tbody>
        </table>
      </div>)
      continue
    }
    const heading = lines[i].match(HEADING)
    if (heading) {
      nodes.push(createElement(`h${heading[1].length}`, { key: start }, inline(heading[2].replace(/\s+#+\s*$/, ''))))
      i++
      continue
    }
    if (QUOTE.test(lines[i])) {
      const body: string[] = []
      while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].replace(QUOTE, '$1'))
      nodes.push(<blockquote key={start}>{blocks(body, depth + 1)}</blockquote>)
      continue
    }
    const list = lines[i].match(LIST)
    if (list) {
      const ordered = /^\d/.test(list[1])
      const items: ReactNode[] = []
      while (i < lines.length) {
        const item = lines[i].match(LIST)
        if (!item || /^\d/.test(item[1]) !== ordered) break
        items.push(<li key={i}>{inline(item[2])}</li>)
        i++
      }
      nodes.push(ordered ? <ol key={start} start={Number.parseInt(list[1], 10)}>{items}</ol> : <ul key={start}>{items}</ul>)
      continue
    }
    const paragraph = [lines[i++]]
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i]) && !tableHeader(lines, i)) paragraph.push(lines[i++])
    nodes.push(<p key={start} style={{ whiteSpace: 'pre-wrap' }}>{inline(paragraph.join('\n'))}</p>)
  }
  return nodes
}

/** Safe Markdown for public recaps and private notes; unsupported syntax stays text. */
export function HistoryMarkdown({ text }: { text: string }) {
  return <div className="history-markdown rich">{blocks(text.replace(/\r\n?/g, '\n').split('\n'))}</div>
}
