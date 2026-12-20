import { describe, expect, it, vi } from 'vitest'
import { parseJourneyTables, type JourneyTables } from './journeyTables.ts'

// Only structural headings come from the document format. Every table value
// below is invented, including all hundred-item tables.
const headings: Record<keyof JourneyTables, string> = {
  habitat: 'Habitat (d20)', encounters: 'Incontri (d8 + d6)', terrain: 'Terreno (d4)', rumors: 'Voci (d100)',
  trade: 'ESPORTAZIONI (d20)', peculiarities: 'PARTICOLARITÀ (d12)', crises: 'CRISI (d10)', motivations: 'MOTIVAZIONI (d10)',
  politics: 'STRUTTURA POLITICA (d8)', size: 'DIMENSIONE (d6)', population: 'POPOLAZIONE (d4)', names: 'NOME DELL’INSEDIAMENTO (d100×2)',
}
const bounds: Record<keyof JourneyTables, [number, number]> = {
  habitat: [1, 20], encounters: [2, 14], terrain: [1, 4], rumors: [1, 100], trade: [1, 20], peculiarities: [1, 12],
  crises: [1, 10], motivations: [1, 10], politics: [1, 8], size: [1, 6], population: [1, 4], names: [1, 100],
}
const label = (key: keyof JourneyTables, n: number) => `Voce inventata ${key}-${n}`
const roll = (n: number, hundred: boolean) => hundred ? n === 100 ? '00' : String(n).padStart(2, '0') : String(n)
const rows = (key: keyof JourneyTables) => Array.from({ length: bounds[key][1] - bounds[key][0] + 1 }, (_, i) => {
  const n = bounds[key][0] + i
  return `${roll(n, bounds[key][1] === 100)} ${label(key, n)}${key === 'terrain' ? `; occorrono ${n} giorni per il tratto inventato.` : ''}`
})
function fixture(changes: Partial<Record<keyof JourneyTables, string>> = {}): string {
  return (Object.keys(headings) as (keyof JourneyTables)[]).map((key) => `${headings[key]}\n\n${changes[key] ?? rows(key).join(' ')}\n\n`).join('') + '## Esempi:\n\n99 Questa frase esterna non è una voce.'
}
const coverage = (entries: JourneyTables[keyof JourneyTables]) => entries.flatMap((entry) => Array.from({ length: entry.max - entry.min + 1 }, (_, i) => entry.min + i))

describe('tabelle del Cammino dalla fonte italiana locale', () => {
  it('restituisce dodici tabelle complete senza usare dadi né testi incorporati', () => {
    const rng = vi.spyOn(Math, 'random'), source = fixture()
    try {
      const result = parseJourneyTables(source)
      expect(result.problem).toBeUndefined(); expect(Object.keys(result.tables!)).toHaveLength(12)
      for (const key of Object.keys(bounds) as (keyof JourneyTables)[]) {
        const [from, to] = bounds[key]
        expect(coverage(result.tables![key])).toEqual(Array.from({ length: to - from + 1 }, (_, i) => from + i))
        expect(result.tables![key][0].text).toContain(label(key, from))
      }
      expect(rng).not.toHaveBeenCalled()
    } finally { rng.mockRestore() }
  })
  it('preserva gli intervalli con trattino corto, lungo e lineetta', () => {
    for (const dash of ['-', '–', '—', '−']) {
      const text = fixture({ habitat: `1${dash}4 Bioma inventato A 5${dash}12 Bioma inventato B 13${dash}20 Bioma inventato C` })
      expect(parseJourneyTables(text).tables?.habitat).toEqual([{ min: 1, max: 4, text: 'Bioma inventato A' }, { min: 5, max: 12, text: 'Bioma inventato B' }, { min: 13, max: 20, text: 'Bioma inventato C' }])
    }
  })
  it('non interpreta i numeri ripetuti dei giorni nel corpo delle voci Terreno', () => {
    const terrain = parseJourneyTables(fixture()).tables!.terrain
    expect(terrain).toHaveLength(4)
    terrain.forEach((entry) => expect(entry.text).toBe(`${label('terrain', entry.min)}; occorrono ${entry.min} giorni per il tratto inventato.`))
  })
  it('ricompone le quattro colonne dei nomi, ordina i risultati e converte solo 00 in cento', () => {
    const columns = Array.from({ length: 25 }, (_, i) => [1, 26, 51, 76].map((start) => {
      const n = start + i; return `${roll(n, true)} ${label('names', n)}`
    }).join(' ')).join('\n')
    const names = parseJourneyTables(fixture({ names: `Tiro ELEMENTO Tiro ELEMENTO Tiro ELEMENTO tiro ELEMENTO\n${columns}` })).tables!.names
    expect(names).toHaveLength(100)
    expect(names.map((entry) => entry.min)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1))
    expect(names[99]).toEqual({ min: 100, max: 100, text: label('names', 100) })
  })
  it('rimuove intestazioni di colonne ripetute e intestazioni di pagina senza perdere continuazioni', () => {
    const rumorRows = rows('rumors')
    rumorRows[21] += '\n\nUna continuazione inventata senza nuovo numero.'
    const rumors = `Tiro Descrizione ${rumorRows.slice(0, 22).join(' ')}\n\n## Il Cammino Verso L ’Orizzonte\n\nTiro Descrizione ${rumorRows.slice(22).join(' ')}`
    const result = parseJourneyTables(fixture({ rumors })).tables!
    expect(result.rumors).toHaveLength(100)
    expect(result.rumors[21].text).toContain('Una continuazione inventata')
    expect(result.rumors.some((entry) => /Tiro Descrizione|Orizzonte/.test(entry.text))).toBe(false)
  })
  it('esclude sezioni, esempi e prosa introduttiva tra le tabelle', () => {
    const source = fixture({ habitat: `Introduzione inventata senza celle.\n\nTiro habitat ${rows('habitat').join(' ')}\n\n## Esempio inventato\n\n1 Una descrizione estranea.`, rumors: `${rows('rumors').join(' ')}\n\n## Tabelle per la Creazione dei Santuari\n\nUn’introduzione estranea.\n\n## Esempio di prova\n\n1 Un’altra descrizione estranea.` })
    const result = parseJourneyTables(source)
    expect(result.problem).toBeUndefined()
    expect(result.tables!.habitat.at(-1)?.text).toBe(label('habitat', 20))
    expect(result.tables!.rumors.at(-1)?.text).toBe(label('rumors', 100))
    expect(result.tables!.names.at(-1)?.text).toBe(label('names', 100))
  })
  it('usa la categoria fattuale finale per separare un esempio marginale fuso alla cella Habitat', () => {
    const habitat = `${rows('habitat').slice(0, -1).join(' ')} 20 Terre Desolate: area inventata, zona inventata, brulle Una cartografa immaginaria disegna 3 forme.`
    expect(parseJourneyTables(fixture({ habitat })).tables?.habitat.at(-1)?.text).toBe('Terre Desolate: area inventata, zona inventata, brulle')
  })
  it('rifiuta una cella finale fattuale senza il delimitatore invece di inglobare prosa incerta', () => {
    const habitat = `${rows('habitat').slice(0, -1).join(' ')} 20 Terre Desolate: descrizione incompleta. Una cartografa immaginaria prosegue l’esempio.`
    expect(parseJourneyTables(fixture({ habitat })).tables).toBeUndefined()
  })
  it('supporta etichette di riga esplicite e preserva la tipografia dei contenuti', () => {
    const population = '1: prima voce inventata\r\n2. seconda voce inventata\r\n3) terza voce inventata\r\n4: L’ultima voce — “inventata”'
    const source = fixture({ population }).replace('NOME DELL’INSEDIAMENTO (d100×2)', "Nome dell'Insediamento (d100 x 2)")
    expect(parseJourneyTables(source).tables?.population).toEqual([
      { min: 1, max: 1, text: 'prima voce inventata' }, { min: 2, max: 2, text: 'seconda voce inventata' },
      { min: 3, max: 3, text: 'terza voce inventata' }, { min: 4, max: 4, text: 'L’ultima voce — “inventata”' },
    ])
  })
  it.each(Object.keys(headings) as (keyof JourneyTables)[])('rifiuta la tabella %s incompleta senza esporre risultati parziali', (key) => {
    const result = parseJourneyTables(fixture({ [key]: rows(key).slice(0, -1).join(' ') }))
    expect(result.tables).toBeUndefined(); expect(result.problem).toContain(key)
  })
  it.each([
    '1-4 Prima inventata 4-20 Seconda inventata',
    '1-3 Prima inventata 5-20 Seconda inventata',
    '1-21 Prima inventata',
    '1-20 Prima inventata 21 Extra inventata',
    '0-20 Prima inventata',
    '1-10 Prima inventata 20-11 Seconda inventata',
    '1-20 Prima inventata 1 Duplicata inventata',
  ])('rifiuta intervalli mancanti, invertiti, esterni o sovrapposti: %s', (habitat) => {
    const result = parseJourneyTables(fixture({ habitat }))
    expect(result.tables).toBeUndefined(); expect(result.problem).toContain('habitat')
  })
  it('rifiuta numeri zero fuori dalle tabelle d100 e testo di cella vuoto', () => {
    for (const population of ['00-4 Voce inventata', '1-4 ', '1 Prima inventata 2 3 Terza inventata 4 Quarta inventata']) expect(parseJourneyTables(fixture({ population })).tables).toBeUndefined()
  })
  it('rifiuta intestazioni mancanti o ambigue e versioni non riconosciute', () => {
    const source = fixture()
    for (const text of [source.replace(headings.rumors, 'Rumors (d100)'), `${source}\n${headings.habitat}`, source.replace(headings.encounters, 'Incontri (d14)')]) {
      const result = parseJourneyTables(text)
      expect(result.tables).toBeUndefined(); expect(result.problem).toContain('intestazione')
    }
  })
  it.each(['', '   ', null, undefined, [], {}])('rifiuta una fonte assente o malformata: %s', (source) => {
    expect(parseJourneyTables(source as string)).toEqual({ problem: expect.any(String) })
  })
})
