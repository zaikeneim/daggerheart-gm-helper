// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { newPc, useStore } from './useStore.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { applyWeredragon } from './weredragonActions.ts'
import { startUndoRecorder, undoLast, useUndo } from './undo.ts'
import { migrateSlice, sliceOf } from './campaignSlots.ts'
import { campaignToMarkdown } from '../import/campaignExport.ts'

beforeEach(() => {
  useStore.persist.clearStorage(); useStore.getState().resetAll(); useUndo.setState({ steps: [] })
  const c = useStore.getState().campaign
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Inventato', hope: 2 }], campaign: { ...c, frame: { id: 'reign-of-the-weredragon', name: 'Modello inventato', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: { mechanics: 'BOOK_PRIVATE' }, sessionZeroQuestions: [] } } })
})
const scene = () => applyWeredragon(rollCommandStamp(), { kind: 'scene', confirmed: true, id: 'scene', bossIds: [], reason: '', allyReady: true })
const payment = () => applyWeredragon(rollCommandStamp(), { kind: 'pay', confirmed: true, pcId: 'p', cost: 3, ally: 2, withinFar: true, purpose: 'PRIVATE_PURPOSE' })

it('pagamento atomico, salvataggio e Undo delle due riserve; note estranee preservate', () => {
  const before = useStore.getState(); expect(scene()).toBeNull(); expect(payment()).toBeNull()
  const after = useStore.getState()
  expect(after.pcs[0].hope).toBe(1); expect(after.campaign.weredragon?.scene?.allyHope).toBe(1)
  expect(after.lastRoll).toEqual(before.lastRoll); expect(after.fear).toBe(before.fear)
  expect(after.log.map((l) => l.text).join(' ')).not.toContain('PRIVATE_PURPOSE')
  after.setCampaign({ notes: 'Altra nota' })
  undoLast(); expect(useStore.getState().pcs[0].hope).toBe(2); expect(useStore.getState().campaign.weredragon?.scene?.allyHope).toBe(3)
  expect(useStore.getState().campaign.notes).toBe('Altra nota')
})
it('fine scena annulla la disponibilità; il registratore Undo cattura anche il modulo', () => {
  scene(); payment(); const saved = useStore.getState().campaign.weredragon
  useUndo.setState({ steps: [] }); const stop = startUndoRecorder()
  try {
    useStore.getState().endScene(); expect(useStore.getState().campaign.weredragon?.scene).toBeNull()
    undoLast(); expect(useStore.getState().campaign.weredragon).toEqual(saved)
  } finally { stop() }
})
it('sessione nuova non inventa una nuova scena né ricarica la riserva', () => {
  scene(); payment(); useStore.getState().newSession()
  expect(useStore.getState().campaign.weredragon?.scene?.allyHope).toBe(1)
})
it('fine scontro termina scena e riserva con un solo passo Undo', () => {
  scene(); payment(); useStore.getState().startCombat('Prova inventata', [], null)
  const before = useStore.getState(); useUndo.setState({ steps: [] }); const stop = startUndoRecorder()
  try {
    useStore.getState().endCombat()
    expect(useStore.getState().combat).toBeNull(); expect(useStore.getState().campaign.weredragon?.scene).toBeNull()
    expect(useUndo.getState().steps).toHaveLength(1)
    undoLast(); expect(useStore.getState().combat).toEqual(before.combat); expect(useStore.getState().campaign.weredragon).toEqual(before.campaign.weredragon)
  } finally { stop() }
})
it('salvataggio già divergente rifiuta premio e qualsiasi RNG', () => {
  scene(); const stamp = rollCommandStamp(), rng = vi.fn(() => 0)
  localStorage.setItem('daggerheart-gm-helper:fear', '7')
  expect(applyWeredragon(stamp, { kind: 'reward', confirmed: true, ownsKeys: true, pcIds: ['p'] }, rng)).toContain('Tavolo modificato')
  expect(rng).not.toHaveBeenCalled(); expect(useStore.getState().pcs[0].hope).toBe(2)
})
it('vecchia conferma non può ripetere il pagamento', () => {
  scene(); const stamp = rollCommandStamp()
  const request = { kind: 'pay' as const, confirmed: true, pcId: 'p', cost: 3, ally: 2, withinFar: true, purpose: 'Spesa inventata' }
  expect(applyWeredragon(stamp, request)).toBeNull()
  expect(applyWeredragon(stamp, request)).toContain('Tavolo modificato')
  expect(useStore.getState().campaign.weredragon?.scene?.allyHope).toBe(1)
})
it('backup e archivio preservano riserva e ricevute; Markdown condivisibile esclude il modulo', () => {
  scene(); payment()
  applyWeredragon(rollCommandStamp(), { kind: 'reward', confirmed: true, ownsKeys: true, pcIds: ['p'], table: [1] })
  const s = useStore.getState(), saved = structuredClone(s.campaign.weredragon)
  expect(migrateSlice(JSON.parse(JSON.stringify(sliceOf(s)))).campaign.weredragon).toEqual(saved)
  const md = campaignToMarkdown({ campaign: s.campaign, pcs: [], adversaries: [], environments: [], domainCards: [], loot: [], weapons: [], armors: [], adventures: [] })
  expect(md).not.toContain('allyHope'); expect(md).not.toContain('rewarded'); expect(md).not.toContain('BOOK_PRIVATE')
  const backup = JSON.parse(JSON.stringify(s.exportBackup())); s.resetAll(); useStore.getState().importBackup(backup)
  expect(useStore.getState().campaign.weredragon).toEqual(saved)
})
