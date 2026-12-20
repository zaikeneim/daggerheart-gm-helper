import { AUDIENCES, KINDS, LEVELS, type AcademyState, type CampaignRuleset, type Entry, type Revision, type Source, type SourceRef, type SourceUnit, type Study } from './model.ts'

export function newStudy(): Study {
  return { started: [], done: [], bookmarks: [], recent: [], attempts: {} }
}

export function newAcademy(): AcademyState {
  return { schema: 1, study: newStudy(), campaigns: {}, sources: [], contents: [] }
}

export function campaignRules(state: AcademyState, id: string): CampaignRuleset {
  return Object.hasOwn(state.campaigns, id) ? state.campaigns[id] : { optional: [], house: {}, insights: [] }
}

export function adopted(entry: Entry, rules: CampaignRuleset): boolean {
  return entry.kind !== 'opzionale' || rules.optional.includes(entry.id)
}

export function setOptional(rules: CampaignRuleset, entry: Entry, active: boolean): void {
  if (entry.kind !== 'opzionale') throw Error('Solo una regola opzionale può essere attivata.')
  rules.optional = active ? [...new Set([...rules.optional, entry.id])] : rules.optional.filter((id) => id !== entry.id)
}

export function complete(study: Study, id: string, done: boolean): void {
  study.started = [...new Set([...study.started, id])]
  study.done = done ? [...new Set([...study.done, id])] : study.done.filter((item) => item !== id)
}

export function visit(study: Study, id: string): void {
  study.recent = [id, ...study.recent.filter((item) => item !== id)].slice(0, 25)
}

export function progress(study: Study, ids: string[]): number {
  return ids.filter((id) => study.done.includes(id)).length
}

const fold = (str: string) => str.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const STOP = new Set(['a', 'al', 'che', 'come', 'con', 'da', 'dei', 'del', 'della', 'di', 'e', 'i', 'il', 'in', 'la', 'le', 'lo', 'mi', 'per', 'quale', 'quali', 'quando', 'quanto', 'si', 'un', 'una', 'the', 'a', 'how', 'to', 'do', 'is', 'of', 'and', 'what'])

function words(query: string): string[] {
  const all = fold(query).match(/[\p{L}\p{N}]+/gu) ?? []
  const relevant = all.filter((word) => !STOP.has(word))
  return [...new Set(relevant.length ? relevant : all)].slice(0, 18)
}

export interface Filters {
  kind?: string
  audience?: string
  level?: string
  source?: string
}

export function searchEntries(entries: Entry[], query: string, filters: Filters = {}): Entry[] {
  const tokens = words(query)
  return entries.flatMap((entry) => {
    if (filters.kind && entry.kind !== filters.kind) return []
    if (filters.audience && entry.audience !== 'tutti' && entry.audience !== filters.audience) return []
    if (filters.level && entry.level !== filters.level) return []
    if (filters.source && !entry.refs.some((ref) => ref.source === filters.source)) return []
    const title = fold([entry.title, ...(entry.terms ?? [])].join(' '))
    const detail = fold([entry.summary, entry.body, entry.example, entry.caution, entry.when, entry.avoid, ...(entry.steps ?? []), KINDS[entry.kind], AUDIENCES[entry.audience], LEVELS[entry.level]].join(' '))
    if (!tokens.every((token) => title.includes(token) || detail.includes(token))) return []
    return [{ entry, score: tokens.reduce((sum, token) => sum + (title.includes(token) ? 4 : 1), 0) }]
  }).sort((a, b) => b.score - a.score).map(({ entry }) => entry)
}

export function searchUnits(units: SourceUnit[], query: string): SourceUnit[] {
  const tokens = words(query)
  if (!tokens.length) return units
  return units.filter((unit) => {
    const text = fold(unit.heading + ' ' + unit.text)
    return tokens.every((token) => text.includes(token))
  })
}

export function changedUnits(before: SourceUnit[], after: SourceUnit[]): string[] {
  const left = new Map(before.map((unit) => [unit.locator, unit]))
  const right = new Map(after.map((unit) => [unit.locator, unit]))
  return [...new Set([...left.keys(), ...right.keys()])].filter((id) => {
    const a = left.get(id)
    const b = right.get(id)
    return !a || !b || a.text !== b.text || a.heading !== b.heading || a.printed !== b.printed
  })
}

export function latestSources<T extends Source>(sources: T[]): T[] {
  return [...new Map(sources.map((source) => [source.id, source])).values()]
}

export function citationValid(ref: SourceRef, source: Source, units: SourceUnit[]): boolean {
  return ref.source === source.id && !!ref.section.trim() && (ref.hash ? ref.hash === source.hash && units.some((unit) => unit.locator === ref.locator) : !!source.url && /^[1-9]\d*$/.test(ref.locator))
}

export function publishedEntries(contents: Revision[]): Revision[] {
  const live = new Map<string, Revision>()
  for (const revision of contents) {
    const id = revision.entry.id
    if (revision.status === 'archiviato') live.delete(id)
    if (['pubblicato', 'obsoleto', 'in-conflitto'].includes(revision.status)) live.set(id, revision)
  }
  return [...live.values()]
}

export function latestDrafts(contents: Revision[]): Revision[] {
  return [...new Map(contents.map((revision) => [revision.entry.id, revision])).values()]
}

export function appendRevision(contents: Revision[], entry: Entry, date: string): Revision {
  const version = Math.max(0, ...contents.filter((revision) => revision.entry.id === entry.id).map((revision) => revision.version)) + 1
  const revision: Revision = { entry, date, version, status: 'bozza' }
  contents.push(revision)
  return revision
}

const transitions: Partial<Record<Revision['status'], Revision['status'][]>> = {
  bozza: ['in-revisione'], generato: ['in-revisione'], 'in-revisione': ['validato'],
  validato: ['pubblicato'], pubblicato: ['in-conflitto', 'archiviato'], obsoleto: ['in-conflitto', 'archiviato'],
  'in-conflitto': ['archiviato'],
}

export function advanceRevision(revision: Revision, target: Revision['status'], current: boolean): void {
  if (!transitions[revision.status]?.includes(target)) throw Error('Transizione di revisione non valida.')
  if ((target === 'validato' || target === 'pubblicato') && (!current || !revision.entry.refs.length)) throw Error('Serve un riferimento corrente e verificabile.')
  revision.status = target
}

export function flagOutdated(contents: Revision[], source: Source, changed: string[]): void {
  const affected = new Set(changed)
  for (const revision of contents) {
    if (revision.status !== 'pubblicato' && revision.status !== 'validato') continue
    if (revision.entry.refs.some((ref) => ref.source === source.id && affected.has(ref.locator))) {
      revision.status = revision.status === 'pubblicato' ? 'obsoleto' : 'in-revisione'
    }
  }
}

export type ExerciseMode = 'singola' | 'multipla' | 'vero-falso' | 'ordine' | 'flashcard' | 'scenario'
export interface Exercise {
  id: string
  lesson: string
  title: string
  prompt: string
  mode: ExerciseMode
  level: Entry['level']
  choices: { id: string; label: string; feedback: string }[]
  answer?: string[]
}

export function evaluate(exercise: Exercise, chosen: string[]): { passed: boolean | null; feedback: string[] } {
  if (!chosen.length || new Set(chosen).size !== chosen.length || chosen.some((id) => !exercise.choices.some((choice) => choice.id === id))) throw Error('Selezione non valida.')
  if ((exercise.mode === 'singola' || exercise.mode === 'scenario' || exercise.mode === 'vero-falso' || exercise.mode === 'flashcard') && chosen.length !== 1) throw Error('Scegli una risposta.')
  if (exercise.mode === 'ordine' && chosen.length !== exercise.choices.length) throw Error('Ordina tutti i passaggi.')
  const passed = exercise.answer
    ? chosen.length === exercise.answer.length && (exercise.mode === 'ordine'
      ? chosen.every((id, i) => exercise.answer?.[i] === id)
      : chosen.every((id) => exercise.answer?.includes(id)))
    : null
  const allFeedback = exercise.answer && exercise.mode === 'ordine'
    ? exercise.answer
    : [...new Set([...chosen, ...(exercise.answer ?? [])])]
  return { passed, feedback: allFeedback.map((id) => {
    const choice = exercise.choices.find((item) => item.id === id)!
    return `${choice.label} — ${choice.feedback}`
  }) }
}
