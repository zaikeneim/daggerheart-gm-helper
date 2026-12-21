import type { JourneyTables } from './journeyTables.ts'
import type { Rng } from './dice.ts'
import { t } from '../i18n/i18n.ts'

export type JourneyGenerationKind = 'region' | 'sanctuary'
export type JourneyGenerationTable = keyof JourneyTables | 'regionSize'
export interface JourneyGenerationTask { id: string; table: JourneyGenerationTable; sides: number[]; parentId?: string }
export interface JourneyGenerationRow { id: string; table: JourneyGenerationTable; value: number; text: string; parentId?: string; optionalReward?: 'fear-per-pc' | 'hope-per-pc' }
export interface JourneyGenerationDraft { kind: JourneyGenerationKind; doom2: boolean; pending: JourneyGenerationTask[]; results: JourneyGenerationRow[]; corrupted: boolean; overrun: boolean }
export interface JourneyGenerationRequest { confirmed: boolean; values?: number[] }

const bounds: Record<keyof JourneyTables, [number, number]> = { habitat: [1, 20], encounters: [2, 14], terrain: [1, 4], rumors: [1, 100], trade: [1, 20], peculiarities: [1, 12], crises: [1, 10], motivations: [1, 10], politics: [1, 8], size: [1, 6], population: [1, 4], names: [1, 100] }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim()
const task = (id: string, table: JourneyGenerationTable, sides: number[], parentId?: string): JourneyGenerationTask => ({ id, table, sides, ...(parentId ? { parentId } : {}) })

/** No dice are rolled until the GM confirms an individual queued task. */
export function beginJourneyGeneration(kind: JourneyGenerationKind, doom2: boolean): JourneyGenerationDraft {
  if (!['region', 'sanctuary'].includes(kind) || typeof doom2 !== 'boolean') throw new Error(t('Tipo di generazione o Rovina 2 non validi.'))
  const pending = kind === 'region'
    ? [task('habitat', 'habitat', [20]), task('regionSize', 'regionSize', [12]), task('encounters', 'encounters', [8, 6]), task('terrain', 'terrain', [4]), task('rumors', 'rumors', [100])]
    : [task('trade', 'trade', [20]), task('peculiarities', 'peculiarities', [12]), task('crises', 'crises', [10]), task('motivations', 'motivations', [10]), task('politics', 'politics', [8]), task('size', 'size', [6]), task('population', 'population', [4]), task('name1', 'names', [100]), task('name2', 'names', [100])]
  return { kind, doom2, pending, results: [], corrupted: false, overrun: false }
}

function tablesProblem(tables: JourneyTables): string | undefined {
  if (!object(tables)) return t('Tabelle del Cammino non disponibili.')
  for (const key of Object.keys(bounds) as (keyof JourneyTables)[]) {
    if (!Array.isArray(tables[key]) || !tables[key].length) return t('Tabella {key} assente o incompleta.', { key })
    const [min, max] = bounds[key], rows = [...tables[key]]
    if (rows.some((row) => !object(row) || !Number.isSafeInteger(row.min) || !Number.isSafeInteger(row.max) || row.min < min || row.max > max || row.max < row.min || !text(row.text))) return t('Tabella {key}: righe non valide.', { key })
    rows.sort((a, b) => a.min - b.min)
    let next = min
    for (const row of rows) { if (row.min !== next) return t('Tabella {key}: intervalli mancanti o sovrapposti.', { key }); next = row.max + 1 }
    if (next !== max + 1) return t('Tabella {key} incompleta.', { key })
  }
}
function resultFor(current: JourneyGenerationTask, value: number, tables: JourneyTables): JourneyGenerationRow {
  const description = current.table === 'regionSize' ? t('{value} esagoni contigui; forma stabilita dal GM.', { value }) : tables[current.table].find((row) => row.min <= value && value <= row.max)!.text
  return { id: current.id, table: current.table, value, text: description, ...(current.parentId ? { parentId: current.parentId } : {}), ...(current.table === 'encounters' && value === 4 ? { optionalReward: 'fear-per-pc' as const } : current.table === 'encounters' && value === 12 ? { optionalReward: 'hope-per-pc' as const } : {}) }
}
function advance(draft: JourneyGenerationDraft, row: JourneyGenerationRow): JourneyGenerationDraft {
  const current = draft.pending[0], children: JourneyGenerationTask[] = []
  let corrupted = draft.corrupted, overrun = draft.overrun
  if (current.table === 'habitat' && row.value === 1) {
    corrupted = true
    if (current.parentId || draft.doom2) overrun = true
    else children.push(task(`${current.id}:reroll`, 'habitat', [20], current.id))
  }
  if (current.table === 'encounters' && row.value === 2 || current.table === 'politics' && row.value === 8) {
    const sides = current.table === 'encounters' ? [8, 6] : [8]
    children.push(task(`${current.id}:1`, current.table, [...sides], current.id), task(`${current.id}:2`, current.table, [...sides], current.id))
  }
  return { ...draft, pending: [...draft.pending.slice(1), ...children], results: [...draft.results, row], corrupted, overrun }
}
function sameTask(a: JourneyGenerationTask, b: JourneyGenerationTask): boolean {
  return object(a) && a.id === b.id && a.table === b.table && a.parentId === b.parentId && Array.isArray(a.sides) && a.sides.length === b.sides.length && a.sides.every((s, i) => s === b.sides[i])
}
/** Replay validates queue, receipts and branches without executing any new task. */
function draftProblem(draft: JourneyGenerationDraft, tables: JourneyTables): string | undefined {
  if (!object(draft) || !['region', 'sanctuary'].includes(draft.kind) || typeof draft.doom2 !== 'boolean' || typeof draft.corrupted !== 'boolean' || typeof draft.overrun !== 'boolean' || !Array.isArray(draft.pending) || !Array.isArray(draft.results)) return t('Bozza della generazione non valida.')
  let expected = beginJourneyGeneration(draft.kind, draft.doom2)
  for (const row of draft.results) {
    const current = expected.pending[0]
    if (!current || !object(row) || row.id !== current.id || row.table !== current.table || row.parentId !== current.parentId || !Number.isSafeInteger(row.value) || row.value < current.sides.length || row.value > current.sides.reduce((n, s) => n + s, 0)) return t('Risultati o ricevute della generazione incoerenti.')
    const actual = resultFor(current, row.value, tables)
    if (row.text !== actual.text || row.optionalReward !== actual.optionalReward) return t('Una riga risolta o la tabella importata è cambiata: riavvia la generazione.')
    expected = advance(expected, actual)
  }
  if (draft.corrupted !== expected.corrupted || draft.overrun !== expected.overrun || draft.pending.length !== expected.pending.length || draft.pending.some((entry, i) => !sameTask(entry, expected.pending[i]))) return t('Coda, dadi o stato della generazione incoerenti.')
}

/** Validates a complete or partial draft without advancing it or rolling dice. */
export function journeyGenerationProblem(draft: JourneyGenerationDraft, tables: JourneyTables): string | null {
  return tablesProblem(tables) ?? draftProblem(draft, tables) ?? null
}

/** Resolves exactly one task; recursive table results only append explicit tasks. */
export function stepJourneyGeneration(draft: JourneyGenerationDraft, tables: JourneyTables, request: JourneyGenerationRequest, rng: Rng = Math.random): { draft?: JourneyGenerationDraft; problem?: string } {
  if (!object(request) || request.confirmed !== true) return { problem: t('Conferma il prossimo tiro prima di risolverlo.') }
  const invalidTables = tablesProblem(tables)
  if (invalidTables) return { problem: invalidTables }
  const invalidDraft = draftProblem(draft, tables)
  if (invalidDraft) return { problem: invalidDraft }
  const current = draft.pending[0]
  if (!current) return { problem: t('La generazione è già completa.') }
  if (request.values !== undefined && (!Array.isArray(request.values) || request.values.length !== current.sides.length || request.values.some((value, i) => !Number.isSafeInteger(value) || value < 1 || value > current.sides[i]))) return { problem: t('Inserisci esattamente un valore intero valido per ciascun dado; 00 va indicato come 100.') }
  const values = request.values ? [...request.values] : []
  if (request.values === undefined) {
    if (typeof rng !== 'function') return { problem: t('Generatore dei dadi non valido.') }
    try {
      for (const sides of current.sides) {
        const sample = rng()
        if (typeof sample !== 'number' || !Number.isFinite(sample) || sample < 0 || sample >= 1) return { problem: t('Risultato del generatore dei dadi non valido.') }
        values.push(Math.floor(sample * sides) + 1)
      }
    } catch { return { problem: t('Dadi non disponibili: nessun passo applicato.') } }
  }
  const row = resultFor(current, values.reduce((n, value) => n + value, 0), tables)
  // Own all mutable arrays so a UI edit cannot alter an earlier snapshot.
  const next = advance(draft, row)
  return { draft: { ...next, pending: next.pending.map((entry) => ({ ...entry, sides: [...entry.sides] })), results: next.results.map((entry) => ({ ...entry })) } }
}
