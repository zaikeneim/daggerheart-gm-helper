import { t } from '../i18n/i18n.ts'
export interface JourneyTableEntry { min: number; max: number; text: string }
export interface JourneyTables {
  habitat: JourneyTableEntry[]
  encounters: JourneyTableEntry[]
  terrain: JourneyTableEntry[]
  rumors: JourneyTableEntry[]
  trade: JourneyTableEntry[]
  peculiarities: JourneyTableEntry[]
  crises: JourneyTableEntry[]
  motivations: JourneyTableEntry[]
  politics: JourneyTableEntry[]
  size: JourneyTableEntry[]
  population: JourneyTableEntry[]
  names: JourneyTableEntry[]
}

interface TableSpec { key: keyof JourneyTables; heading: RegExp; min: number; max: number }
const SPECS: TableSpec[] = [
  { key: 'habitat', heading: /\bHabitat\s*\(\s*d20\s*\)/giu, min: 1, max: 20 },
  { key: 'encounters', heading: /\bIncontri\s*\(\s*d8\s*\+\s*d6\s*\)/giu, min: 2, max: 14 },
  { key: 'terrain', heading: /\bTerreno\s*\(\s*d4\s*\)/giu, min: 1, max: 4 },
  { key: 'rumors', heading: /\bVoci\s*\(\s*d100\s*\)/giu, min: 1, max: 100 },
  { key: 'trade', heading: /\bEsportazioni\s*\(\s*d20\s*\)/giu, min: 1, max: 20 },
  { key: 'peculiarities', heading: /\bParticolarit[àa]\s*\(\s*d12\s*\)/giu, min: 1, max: 12 },
  { key: 'crises', heading: /\bCrisi\s*\(\s*d10\s*\)/giu, min: 1, max: 10 },
  { key: 'motivations', heading: /\bMotivazioni\s*\(\s*d10\s*\)/giu, min: 1, max: 10 },
  { key: 'politics', heading: /\bStruttura\s+Politica\s*\(\s*d8\s*\)/giu, min: 1, max: 8 },
  { key: 'size', heading: /\bDimensione\s*\(\s*d6\s*\)/giu, min: 1, max: 6 },
  { key: 'population', heading: /\bPopolazione\s*\(\s*d4\s*\)/giu, min: 1, max: 4 },
  { key: 'names', heading: /\bNome\s+dell\s*[’']\s*Insediamento\s*\(\s*d100\s*[×x]\s*2\s*\)/giu, min: 1, max: 100 },
]
const pageHeading = /^\s*#{1,6}\s+Il\s+Cammino\s+Verso\s+L\s*[’']\s*Orizzonte\s*$/gimu

interface Marker { index: number; end: number; min: number; max: number }
function rowMarkers(text: string): Marker[] {
  // PDFjs joins table cells into paragraphs. Row text starts with a capital;
  // numbers followed by lower-case words inside a description are not cells.
  // Explicit lines also accept lower-case text and conventional row punctuation.
  const patterns = [
    /(?<!\S)(\d{1,3})(?:\s*[–—−-]\s*(\d{1,3}))?[ \t]+(?=[\p{Lu}“"‘'(])/gu,
    /^[ \t]*(\d{1,3})(?:[ \t]*[–—−-][ \t]*(\d{1,3}))?[ \t]*[:.)]?[ \t]+(?=\S)/gmu,
  ]
  const markers = new Map<number, Marker>()
  for (const pattern of patterns) for (const match of text.matchAll(pattern)) {
    const index = match.index + match[0].indexOf(match[1])
    const number = (raw: string) => raw === '00' ? 100 : Number(raw)
    markers.set(index, { index, end: match.index + match[0].length, min: number(match[1]), max: number(match[2] ?? match[1]) })
  }
  return [...markers.values()].sort((a, b) => a.index - b.index)
}

function tableBody(raw: string): string {
  const withoutPages = raw.replace(pageHeading, '')
  // Other headings delimit a table; repeated page headers above do not.
  const boundary = withoutPages.search(/^\s*#{1,6}\s+|^\s*(?:Per\s+)?Esempi(?:o)?\s*[:\n]/imu)
  return (boundary < 0 ? withoutPages : withoutPages.slice(0, boundary))
    .replace(/\bT\s?iro\s+(?:Descrizione|Habitat|Terreno|Incontro|Elemento)\b/giu, ' ')
}

function parseTable(spec: TableSpec, raw: string): JourneyTableEntry[] | undefined {
  const body = tableBody(raw), markers = rowMarkers(body)
  const entries = markers.map((marker, index) => ({ min: marker.min, max: marker.max,
    text: body.slice(marker.end, markers[index + 1]?.index).replace(/\s+/gu, ' ').trim(),
  }))
  // In the Italian PDFjs extraction, a marginal mapping example follows the
  // final habitat cell without a paragraph break. Its factual biome category
  // provides the cell boundary; no narrative example text is embedded here.
  if (spec.key === 'habitat') {
    const last = entries.find((entry) => entry.min === 20 && entry.max === 20)
    if (last && /^Terre\s+Desolate\s*:/iu.test(last.text)) {
      const end = /\bbrulle\b/iu.exec(last.text)
      if (!end) return undefined
      last.text = last.text.slice(0, end.index + end[0].length)
    }
  }
  entries.sort((a, b) => a.min - b.min)
  let next = spec.min
  for (const entry of entries) {
    if (!entry.text || entry.min !== next || entry.max < entry.min || entry.max > spec.max) return undefined
    next = entry.max + 1
  }
  return next === spec.max + 1 ? entries : undefined
}

/** Italian HF mechanics imported through parseFrames; source tables stay local. */
export function parseJourneyTables(text: string): { tables?: JourneyTables; problem?: string } {
  if (typeof text !== 'string' || !text.trim()) return { problem: t('Importa il modello italiano del Cammino con le tabelle del manuale.') }
  const source = text.normalize('NFC').replace(/\r\n?/g, '\n')
  const headings: { spec: TableSpec; index: number; end: number }[] = []
  for (const spec of SPECS) {
    const matches = [...source.matchAll(spec.heading)]
    if (matches.length !== 1) return { problem: t('Tabella {key}: intestazione assente o ambigua. Serve il formato italiano Hope & Fear importato.', { key: spec.key }) }
    headings.push({ spec, index: matches[0].index, end: matches[0].index + matches[0][0].length })
  }
  headings.sort((a, b) => a.index - b.index)
  const tables = {} as JourneyTables
  for (const [index, heading] of headings.entries()) {
    const entries = parseTable(heading.spec, source.slice(heading.end, headings[index + 1]?.index))
    if (!entries) return { problem: t('Tabella {key}: voci incomplete, duplicate o intervalli non validi. Nessuna tabella utilizzabile.', { key: heading.spec.key }) }
    tables[heading.spec.key] = entries
  }
  return { tables }
}
