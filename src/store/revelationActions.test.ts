// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { applyRevelations } from './revelationActions.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { useStore } from './useStore.ts'
import { undoLast, useUndo } from './undo.ts'
import { migrateSlice, sliceOf } from './campaignSlots.ts'
import { campaignToMarkdown } from '../import/campaignExport.ts'

beforeEach(() => {
  useStore.persist.clearStorage(); useStore.getState().resetAll()
  const c = useStore.getState().campaign
  useStore.setState({ campaign: { ...c, frame: { id: 'reign-of-the-weredragon', name: 'Modello inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: { mechanics: 'BOOK_PRIVATE' }, sessionZeroQuestions: [] } } })
  useUndo.setState({ steps: [] })
})
const start = () => applyRevelations(rollCommandStamp(), { mode: 'roll', confirmed: true, table: [3, 3, 1, 6, 2] })

it('dadi e assegnazioni sono passi Undo distinti; nessuna risorsa o proiezione cambiata', () => {
  const before = useStore.getState()
  expect(start()).toBeNull()
  const stamp = rollCommandStamp()
  expect(applyRevelations(stamp, { mode: 'assign', confirmed: true, assignments: [0, 1, 2, 3, 4], outcomes: Array(5).fill('GM_PRIVATE') })).toBeNull()
  const after = useStore.getState()
  expect(after.campaign.revelations?.assignments).toEqual([0, 1, 2, 3, 4])
  for (const key of ['pcs', 'fear', 'lastRoll', 'combat', 'countdowns', 'session', 'playerScreen'] as const) expect(after[key]).toEqual(before[key])
  expect(after.log.map((l) => l.text).join(' ')).not.toContain('GM_PRIVATE')
  expect(applyRevelations(stamp, { mode: 'roll', confirmed: true })).toContain('Tavolo modificato')
  expect(undoLast()).toContain('assegnazioni')
  expect(useStore.getState().campaign.revelations?.assignments).toBeNull()
  useStore.getState().setCampaign({ notes: 'Altra nota privata' })
  expect(undoLast()).toContain('cinque d6')
  expect(useStore.getState().campaign.revelations).toBeUndefined()
  expect(useStore.getState().campaign.notes).toBe('Altra nota privata')
})
it('salvataggio divergente o campagna cambiata bloccano prima del RNG', () => {
  const stamp = rollCommandStamp(), rng = vi.fn(() => 0), before = useStore.getState().campaign
  localStorage.setItem('daggerheart-gm-helper:campaign', JSON.stringify({ ...before, notes: 'Altra finestra' }))
  expect(applyRevelations(stamp, { mode: 'roll', confirmed: true }, rng)).toContain('Tavolo modificato')
  expect(rng).not.toHaveBeenCalled(); expect(useStore.getState().campaign).toBe(before)
})
it('dati cambiati durante RNG non lasciano scritture parziali', () => {
  const rng = vi.fn(() => { localStorage.setItem('daggerheart-gm-helper:session', '99'); return 0 })
  expect(applyRevelations(rollCommandStamp(), { mode: 'roll', confirmed: true }, rng)).toContain('Tavolo modificato')
  expect(useStore.getState().campaign.revelations).toBeUndefined()
  expect(useUndo.getState().steps).toHaveLength(0)
})
it('backup e archivio conservano lo stato; export condivisibile non copia lettura e testi privati', () => {
  start()
  applyRevelations(rollCommandStamp(), { mode: 'assign', confirmed: true, assignments: [0, 1, 2, 3, 4], outcomes: Array(5).fill('GM_PRIVATE') })
  const state = useStore.getState(), saved = structuredClone(state.campaign.revelations)
  expect(migrateSlice(JSON.parse(JSON.stringify(sliceOf(state)))).campaign.revelations).toEqual(saved)
  const text = campaignToMarkdown({ campaign: state.campaign, pcs: [], adversaries: [], environments: [], domainCards: [], loot: [], weapons: [], armors: [], adventures: [] })
  expect(text).not.toContain('GM_PRIVATE'); expect(text).not.toContain('BOOK_PRIVATE')
  const backup = JSON.parse(JSON.stringify(state.exportBackup()))
  state.resetAll(); expect(useStore.getState().campaign.revelations).toBeUndefined()
  useStore.getState().importBackup(backup)
  expect(useStore.getState().campaign.revelations).toEqual(saved)
})
