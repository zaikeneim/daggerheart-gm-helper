// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { confirmManualAbility } from './manualAbilityActions.ts'
import { newPc, PERSIST_KEY, useStore } from './useStore.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { useSaveStatus } from './safeStorage.ts'

beforeEach(() => {
  vi.restoreAllMocks()
  useSaveStatus.setState({ failed: false })
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ combat: null, fear: 4, pcs: [{ ...newPc(), id: 'pc', name: 'PG sintetico', domainCards: [{ id: 'card', card: { id: 'source', name: 'Carta narrativa sintetica', domain: 'Grace', level: 1, type: 'Ability', recallCost: 0, text: 'Una capacità inventata.', source: 'custom' }, inLoadout: true, exhausted: false, tokens: 0 }] }] })
})
const context = () => ({ campaignId: useStore.getState().activeCampaignId, actorId: 'pc', cardId: 'card', eventId: 'manual-event' })
const game = () => { const { pcs, fear, combat, countdowns } = useStore.getState(); return { pcs, fear, combat, countdowns } }

it('records the declared source once without inventing dice or changing resources', () => {
  const before = game(), length = useStore.getState().log.length
  const result = confirmManualAbility(context(), rollCommandStamp())
  expect(result).toMatchObject({ ok: true, eventId: 'manual-ability:manual-event' })
  expect(game()).toEqual(before)
  expect(useStore.getState().lastRoll).toBeNull()
  expect(useStore.getState().log).toHaveLength(length + 1)
  expect(useStore.getState().log[0].text).toContain('Carta narrativa sintetica')
  const state = useStore.getState()
  expect(confirmManualAbility(context(), rollCommandStamp())).toEqual(result)
  expect(useStore.getState()).toBe(state)
})

it('rejects stale persistence and a different campaign or encounter without a journal entry', () => {
  const stamp = rollCommandStamp(), before = useStore.getState()
  localStorage.setItem(`${PERSIST_KEY}:fear`, '9')
  expect(confirmManualAbility(context(), stamp).ok).toBe(false)
  expect(useStore.getState()).toBe(before)
  localStorage.setItem(`${PERSIST_KEY}:fear`, '4')
  expect(confirmManualAbility({ ...context(), campaignId: 'other' }, stamp).ok).toBe(false)
  expect(confirmManualAbility({ ...context(), combatId: 'other' }, stamp).ok).toBe(false)
  expect(useStore.getState()).toBe(before)
})

it.each(['dead', 'reserve', 'retired-card', 'missing', 'invalid-event'])('rejects an unavailable or invalid source: %s', (kind) => {
  const state = useStore.getState(), pc = state.pcs[0], card = pc.domainCards[0]
  useStore.setState({ pcs: [{ ...pc, dead: kind === 'dead', domainCards: kind === 'missing' ? [] : [{ ...card, inLoadout: kind !== 'reserve', permanentVault: kind === 'retired-card' }] }] })
  const before = useStore.getState()
  expect(confirmManualAbility({ ...context(), eventId: kind === 'invalid-event' ? '' : 'event' }, rollCommandStamp()).ok).toBe(false)
  expect(useStore.getState()).toBe(before)
})

it('reports a saving failure and does not acknowledge the declaration', () => {
  const stamp = rollCommandStamp(), before = game(), original = localStorage.setItem.bind(localStorage)
  vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
    if (key.startsWith(PERSIST_KEY)) throw new DOMException('Full', 'QuotaExceededError')
    original(key, value)
  })
  try {
    expect(confirmManualAbility(context(), stamp)).toMatchObject({ ok: false, problem: expect.stringContaining('Salvataggio fallito') })
    expect(game()).toEqual(before)
  } finally { vi.restoreAllMocks(); useSaveStatus.setState({ failed: false }) }
})
