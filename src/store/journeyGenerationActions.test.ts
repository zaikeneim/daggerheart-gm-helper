// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import type { JourneyTables } from '../rules/journeyTables.ts'
import type { CampaignTracker, PC } from '../types.ts'
import { newPc } from './core.ts'
import { applyJourneyGenerationCommand, prepareJourneyGenerationCommand, stepJourneyGenerationCommand } from './journeyGenerationActions.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { undoLast, useUndo } from './undo.ts'
import { useStore } from './useStore.ts'

const headings: Record<keyof JourneyTables, string> = {
  habitat: 'Habitat (d20)', encounters: 'Incontri (d8 + d6)', terrain: 'Terreno (d4)', rumors: 'Voci (d100)',
  trade: 'Esportazioni (d20)', peculiarities: 'Particolarità (d12)', crises: 'Crisi (d10)', motivations: 'Motivazioni (d10)',
  politics: 'Struttura Politica (d8)', size: 'Dimensione (d6)', population: 'Popolazione (d4)', names: 'Nome dell’Insediamento (d100×2)',
}
const bounds: Record<keyof JourneyTables, [number, number]> = {
  habitat: [1, 20], encounters: [2, 14], terrain: [1, 4], rumors: [1, 100], trade: [1, 20], peculiarities: [1, 12],
  crises: [1, 10], motivations: [1, 10], politics: [1, 8], size: [1, 6], population: [1, 4], names: [1, 100],
}
/** Tabelle sintetiche nel formato dell'import italiano: nessun testo del manuale. */
const mechanics = (Object.keys(headings) as (keyof JourneyTables)[]).map((key) => {
  const [min, max] = bounds[key]
  const rows = Array.from({ length: max - min + 1 }, (_, i) => `${max === 100 ? String(min + i === 100 ? '00' : min + i).padStart(2, '0') : min + i} Voce inventata ${key}-${min + i}`)
  return `${headings[key]}\n\n${rows.join(' ')}\n\n`
}).join('')
const doomTracker = (value: number): CampaignTracker => ({ id: 'doom2', name: 'Minacce crescenti', value, min: 0, max: 5, perPc: false, rule: 'doom-2' } as CampaignTracker)
const hero = (id: string, hope: number): PC => ({ ...newPc(), id, name: `PG inventato ${id}`, hope })

function seed(doom = 0) {
  const state = useStore.getState()
  useStore.setState({
    pcs: [hero('a', 2), hero('b', 5)], fear: 3, log: [],
    campaign: { ...state.campaign, trackers: [doomTracker(doom)], locations: [], adventures: [], frame: { id: 'journey-to-horizon', name: 'Modello inventato', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: { mechanics }, sessionZeroQuestions: [] } as never },
  })
}
const stamp = () => rollCommandStamp()
const step = (draft: Parameters<typeof stepJourneyGenerationCommand>[1], values: number[]) => stepJourneyGenerationCommand(stamp(), draft, { confirmed: true, values }).draft!

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  seed()
  useUndo.setState({ steps: [] })
})

it('regione: nessun dado nella preparazione, poi un tiro alla volta e salvataggio unico nei Luoghi', () => {
  const prepared = prepareJourneyGenerationCommand(stamp(), 'region')
  expect(prepared.draft?.pending).toHaveLength(5)
  expect(prepared.draft?.doom2).toBe(false)
  let draft = prepared.draft!
  for (const values of [[11], [3], [4, 3], [2], [49]]) draft = step(draft, values)
  expect(draft.pending).toEqual([])
  expect(applyJourneyGenerationCommand(stamp(), prepared.receipt!, draft, { confirmed: true, name: '  Bosco inventato ', optionalRewardIds: [] })).toBeNull()
  const [location] = useStore.getState().campaign.locations!
  expect(location.name).toBe('Bosco inventato')
  expect(location.markdown).toContain('Voce inventata habitat-11')
  expect(location.markdown).toContain('Voce inventata rumors-49')
  expect(useStore.getState().fear).toBe(3)
  expect(useStore.getState().log[0].text).toContain('Bosco inventato')
})

it('Rovina 2 attiva: un solo 1 sull’habitat rende la regione invasa senza secondo tiro', () => {
  seed(5)
  const prepared = prepareJourneyGenerationCommand(stamp(), 'region')
  expect(prepared.draft?.doom2).toBe(true)
  const draft = step(prepared.draft!, [1])
  expect([draft.corrupted, draft.overrun]).toEqual([true, true])
  expect(draft.pending.map((task) => task.table)).toEqual(['regionSize', 'encounters', 'terrain', 'rumors'])
})

it('premi facoltativi solo se scelti: Paura per PG presente, Speranza entro il massimo; un unico Undo', () => {
  const prepared = prepareJourneyGenerationCommand(stamp(), 'region')
  let draft = prepared.draft!
  for (const values of [[11], [3], [2, 2], [2], [10]]) draft = step(draft, values)
  const fearRow = draft.results.find((row) => row.optionalReward === 'fear-per-pc')!
  expect(applyJourneyGenerationCommand(stamp(), prepared.receipt!, draft, { confirmed: true, name: 'Passo inventato', optionalRewardIds: ['inventato'] })).toContain('Premi')
  const before = useStore.getState()
  expect(applyJourneyGenerationCommand(stamp(), prepared.receipt!, draft, { confirmed: true, name: 'Passo inventato', optionalRewardIds: [fearRow.id] })).toBeNull()
  expect(useStore.getState().fear).toBe(5)
  expect(useStore.getState().campaign.locations![0].markdown).toContain('(già applicato al salvataggio)')
  expect(useStore.getState().pcs.map((pc) => pc.hope)).toEqual([2, 5])
  undoLast()
  expect(useStore.getState().fear).toBe(before.fear)
  expect(useStore.getState().campaign.locations).toEqual([])
})

it('bozza incompleta, conferma mancante, nome vuoto e tavolo cambiato non scrivono nulla', () => {
  const prepared = prepareJourneyGenerationCommand(stamp(), 'sanctuary')
  const before = JSON.stringify(useStore.getState().campaign)
  expect(applyJourneyGenerationCommand(stamp(), prepared.receipt!, prepared.draft!, { confirmed: true, name: 'Santuario', optionalRewardIds: [] })).toContain('tiri in coda')
  let draft = prepared.draft!
  while (draft.pending.length) draft = step(draft, draft.pending[0].sides.map(() => 1))
  expect(applyJourneyGenerationCommand(stamp(), prepared.receipt!, draft, { confirmed: false, name: 'Santuario', optionalRewardIds: [] })).toContain('Conferma')
  expect(applyJourneyGenerationCommand(stamp(), prepared.receipt!, draft, { confirmed: true, name: '   ', optionalRewardIds: [] })).toContain('nome')
  const old = stamp()
  useStore.setState({ fear: 4 })
  expect(applyJourneyGenerationCommand(old, prepared.receipt!, draft, { confirmed: true, name: 'Santuario', optionalRewardIds: [] })).toContain('altra finestra')
  expect(JSON.stringify(useStore.getState().campaign)).toBe(before)
})
