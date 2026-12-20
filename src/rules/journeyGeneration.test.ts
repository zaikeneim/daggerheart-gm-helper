import { describe, expect, it, vi } from 'vitest'
import type { JourneyTables } from './journeyTables.ts'
import { beginJourneyGeneration, journeyGenerationProblem, stepJourneyGeneration, type JourneyGenerationDraft } from './journeyGeneration.ts'

const bounds: Record<keyof JourneyTables, [number, number]> = { habitat: [1, 20], encounters: [2, 14], terrain: [1, 4], rumors: [1, 100], trade: [1, 20], peculiarities: [1, 12], crises: [1, 10], motivations: [1, 10], politics: [1, 8], size: [1, 6], population: [1, 4], names: [1, 100] }
const tables = (): JourneyTables => Object.fromEntries(Object.entries(bounds).map(([key, [min, max]]) => [key, Array.from({ length: max - min + 1 }, (_, i) => ({ min: min + i, max: min + i, text: `Voce inventata ${key} ${min + i}` }))])) as unknown as JourneyTables
const manual = (draft: JourneyGenerationDraft, values: number[]) => stepJourneyGeneration(draft, tables(), { confirmed: true, values }).draft!
function at(table: string, draft = beginJourneyGeneration('region', false)): JourneyGenerationDraft {
  while (draft.pending[0]?.table !== table) draft = manual(draft, draft.pending[0].sides.map(() => 2))
  return draft
}
const freeze = <T>(value: T): T => { if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freeze) } return value }

describe('generazione del Cammino a singoli passi', () => {
  it('crea code indipendenti e deterministiche con i dadi esatti, inclusi due nomi separati', () => {
    const region = beginJourneyGeneration('region', false), sanctuary = beginJourneyGeneration('sanctuary', false)
    expect(region.pending.map((task) => [task.table, task.sides])).toEqual([['habitat', [20]], ['regionSize', [12]], ['encounters', [8, 6]], ['terrain', [4]], ['rumors', [100]]])
    expect(sanctuary.pending.map((task) => [task.id, task.sides])).toEqual([['trade', [20]], ['peculiarities', [12]], ['crises', [10]], ['motivations', [10]], ['politics', [8]], ['size', [6]], ['population', [4]], ['name1', [100]], ['name2', [100]]])
    expect(beginJourneyGeneration('region', false)).toEqual(region)
    region.pending[0].sides[0] = 99
    expect(beginJourneyGeneration('region', false).pending[0].sides).toEqual([20])
  })
  it('risolve un solo passo fisico senza RNG e senza mutare bozza o tabelle', () => {
    const draft = freeze(beginJourneyGeneration('region', false)), source = freeze(tables()), rng = vi.fn(), before = structuredClone([draft, source])
    const out = stepJourneyGeneration(draft, source, { confirmed: true, values: [20] }, rng)
    expect(out.draft?.results).toEqual([{ id: 'habitat', table: 'habitat', value: 20, text: 'Voce inventata habitat 20' }])
    expect(out.draft?.pending).toHaveLength(4)
    expect(rng).not.toHaveBeenCalled(); expect([draft, source]).toEqual(before)
  })
  it('usa due veri dadi d8+d6, non un d14 uniforme: tutte le48 coppie hanno la distribuzione corretta', () => {
    const draft = at('encounters'), frequencies = Array(15).fill(0)
    for (let d8 = 1; d8 <= 8; d8++) for (let d6 = 1; d6 <= 6; d6++) {
      const rng = vi.fn().mockReturnValueOnce((d8 - 0.5) / 8).mockReturnValueOnce((d6 - 0.5) / 6)
      const out = stepJourneyGeneration(draft, tables(), { confirmed: true }, rng).draft!
      frequencies[out.results.at(-1)!.value]++
      expect(rng).toHaveBeenCalledTimes(2)
    }
    expect(frequencies.slice(2)).toEqual([1, 2, 3, 4, 5, 6, 6, 6, 5, 4, 3, 2, 1])
  })
  it('habitat1 accoda un solo rilancio, il secondo1 rende la regione invasa e non ne accoda altri', () => {
    const first = manual(beginJourneyGeneration('region', false), [1])
    expect(first).toMatchObject({ corrupted: true, overrun: false })
    expect(first.pending.at(-1)).toMatchObject({ id: 'habitat:reroll', parentId: 'habitat', sides: [20] })
    const reroll = at('habitat', first), second = manual(reroll, [1])
    expect(second).toMatchObject({ corrupted: true, overrun: true, pending: [] })
    expect(second.results.filter((row) => row.table === 'habitat')).toHaveLength(2)
  })
  it('il rilancio habitat non1 determina il bioma corrotto senza dichiararlo completamente invaso', () => {
    const out = manual(at('habitat', manual(beginJourneyGeneration('region', false), [1])), [12])
    expect(out).toMatchObject({ corrupted: true, overrun: false, pending: [] })
    expect(out.results.at(-1)).toMatchObject({ value: 12, parentId: 'habitat' })
  })
  it('Rovina2 con primo1 dichiara subito corruzione e invasione senza un secondo d20', () => {
    const rng = vi.fn(() => 0), out = stepJourneyGeneration(beginJourneyGeneration('region', true), tables(), { confirmed: true }, rng).draft!
    expect(out).toMatchObject({ corrupted: true, overrun: true })
    expect(out.pending.map((task) => task.table)).toEqual(['regionSize', 'encounters', 'terrain', 'rumors'])
    expect(rng).toHaveBeenCalledTimes(1)
    expect(manual(beginJourneyGeneration('region', true), [2])).toMatchObject({ corrupted: false, overrun: false })
  })
  it('incontri2 conserva la coda e aggiunge due figli; un figlio2 aggiunge altri due passi senza ricorsione automatica', () => {
    const draft = at('encounters'), first = manual(draft, [1, 1])
    expect(first.pending.map((task) => task.id)).toEqual(['terrain', 'rumors', 'encounters:1', 'encounters:2'])
    const child = at('encounters', first), second = manual(child, [1, 1])
    expect(second.pending.map((task) => task.id)).toEqual(['encounters:2', 'encounters:1:1', 'encounters:1:2'])
    expect(second.results.at(-1)).toMatchObject({ id: 'encounters:1', value: 2, parentId: 'encounters' })
    expect(new Set([...second.pending, ...second.results].map((row) => row.id)).size).toBe(second.pending.length + second.results.length)
  })
  it('politica8 aggiunge due figli d8 e ammette ulteriori8 a passi separati', () => {
    const first = manual(at('politics', beginJourneyGeneration('sanctuary', false)), [8])
    expect(first.pending.map((task) => task.id)).toEqual(['size', 'population', 'name1', 'name2', 'politics:1', 'politics:2'])
    const second = manual(at('politics', first), [8])
    expect(second.pending.map((task) => task.id)).toEqual(['politics:2', 'politics:1:1', 'politics:1:2'])
    expect(second.pending.every((task) => task.sides.length === 1 && task.sides[0] === 8)).toBe(true)
  })
  it('i due d100 del nome restano due righe distinte e100 è l’unico input valido per00', () => {
    let draft = at('names', beginJourneyGeneration('sanctuary', false))
    const rng = vi.fn()
    expect(stepJourneyGeneration(draft, tables(), { confirmed: true, values: [0] }, rng).draft).toBeUndefined()
    draft = manual(draft, [100]); draft = manual(draft, [37])
    expect(draft.pending).toEqual([])
    expect(draft.results.slice(-2).map((row) => [row.id, row.value])).toEqual([['name1', 100], ['name2', 37]])
    expect(rng).not.toHaveBeenCalled()
  })
  it.each([[1, 3, 'fear-per-pc'], [6, 6, 'hope-per-pc']] as const)('incontro%s+%s offre solo il premio opzionale%s senza pagarlo', (a, b, reward) => {
    const out = manual(at('encounters'), [a, b])
    expect(out.results.at(-1)?.optionalReward).toBe(reward)
    expect(Object.keys(out).sort()).toEqual(['corrupted', 'doom2', 'kind', 'overrun', 'pending', 'results'])
  })
  it('dimensione della regione è un d12 di esagoni contigui, distinto dalla dimensione urbana d6', () => {
    const out = manual(at('regionSize'), [12])
    expect(out.results.at(-1)).toMatchObject({ table: 'regionSize', value: 12 })
    expect(out.results.at(-1)?.text).toContain('esagoni contigui')
  })
})

describe('integrità prima dei dadi', () => {
  it('valida positivamente anche la bozza completa senza un nuovo tiro o modifiche', () => {
    let draft = manual(beginJourneyGeneration('region', false), [1])
    while (draft.pending.length) draft = manual(draft, draft.pending[0].sides.map(() => 2))
    const source = freeze(tables()), completed = freeze(draft), before = structuredClone(completed), rng = vi.spyOn(Math, 'random')
    try {
      expect(journeyGenerationProblem(completed, source)).toBeNull()
      expect(journeyGenerationProblem(beginJourneyGeneration('sanctuary', true), source)).toBeNull()
      expect(rng).not.toHaveBeenCalled(); expect(completed).toEqual(before)
    } finally { rng.mockRestore() }
  })
  it.each(['text', 'reward', 'queue', 'doom2'] as const)('il publisher rifiuta una bozza completa manomessa in %s senza RNG', (field) => {
    let draft = manual(beginJourneyGeneration('region', false), [1])
    while (draft.pending.length) draft = manual(draft, draft.pending[0].sides.map(() => 2))
    if (field === 'text') draft.results[0].text = 'Voce sostituita'
    if (field === 'reward') draft.results.find((row) => row.table === 'encounters')!.optionalReward = 'hope-per-pc'
    if (field === 'queue') draft.pending.push({ id: 'extra', table: 'habitat', sides: [20] })
    if (field === 'doom2') draft.doom2 = true
    const rng = vi.spyOn(Math, 'random')
    try { expect(journeyGenerationProblem(draft, tables())).toEqual(expect.any(String)); expect(rng).not.toHaveBeenCalled() }
    finally { rng.mockRestore() }
  })
  it.each([undefined, [], [0], [21], [2.5], [NaN], [2, 2]])('rifiuta valori o consenso non validi: %j', (values) => {
    const rng = vi.fn(() => 0)
    const out = stepJourneyGeneration(beginJourneyGeneration('region', false), tables(), { confirmed: values !== undefined, values }, rng)
    expect(out.draft).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
  })
  it('per d8+d6 verifica entrambe le facce prima di qualsiasi RNG', () => {
    const rng = vi.fn()
    for (const values of [[8], [9, 1], [1, 7], [0, 6], [8, 6, 1]]) expect(stepJourneyGeneration(at('encounters'), tables(), { confirmed: true, values }, rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it.each(['missing', 'overlap', 'gap', 'bad-text'] as const)('controlla anche le tabelle non ancora usate: %s', (kind) => {
    const source = tables(), rng = vi.fn()
    if (kind === 'missing') source.names = []
    if (kind === 'overlap') source.names.push({ min: 1, max: 2, text: 'Riga inventata' })
    if (kind === 'gap') source.names.splice(20, 1)
    if (kind === 'bad-text') source.names[3].text = ''
    expect(stepJourneyGeneration(beginJourneyGeneration('region', false), source, { confirmed: true }, rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('rifiuta facce, code, ricevute, genitori o flag manomessi prima dei dadi', () => {
    const drafts = [beginJourneyGeneration('region', false), beginJourneyGeneration('region', false), beginJourneyGeneration('region', false), manual(beginJourneyGeneration('region', false), [3]), manual(beginJourneyGeneration('region', false), [3])]
    drafts[0].pending[1].sides = [20]
    drafts[1].pending[0].id = 'other'
    drafts[2].overrun = true
    drafts[3].results[0].parentId = 'missing'
    drafts[4].results[0].text = 'Testo cambiato'
    const rng = vi.fn()
    for (const draft of drafts) expect(stepJourneyGeneration(draft, tables(), { confirmed: true }, rng).draft).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('non espone array condivisi con snapshot precedenti o con il compendio', () => {
    const old = beginJourneyGeneration('region', false), source = tables(), out = stepJourneyGeneration(old, source, { confirmed: true, values: [2] }).draft!
    out.pending[0].sides[0] = 99; out.results[0].text = 'Modifica di prova'
    expect(old.pending[1].sides).toEqual([12]); expect(old.results).toEqual([])
    expect(source.habitat[1].text).toBe('Voce inventata habitat 2')
  })
  it('una generazione completa non riparte e un RNG invalido non produce righe', () => {
    let draft = beginJourneyGeneration('region', false)
    while (draft.pending.length) draft = manual(draft, draft.pending[0].sides.map(() => 2))
    const rng = vi.fn(() => 0)
    expect(stepJourneyGeneration(draft, tables(), { confirmed: true }, rng).draft).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
    for (const sample of [NaN, -1, 1, Infinity]) expect(stepJourneyGeneration(beginJourneyGeneration('region', false), tables(), { confirmed: true }, () => sample).draft).toBeUndefined()
  })
})
