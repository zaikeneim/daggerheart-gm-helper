// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { newPc, PERSIST_KEY, useStore } from './useStore.ts'
import { publishPlayerRequest, withdrawPlayerRequest, type PlayerRequestContext, type PlayerRequestDraft } from './playerRequestActions.ts'
import { useSaveStatus } from './safeStorage.ts'

const draft: PlayerRequestDraft = { pcId: 'p', trait: 'agility', reason: 'Una prova sintetica', advantage: 'none', difficulty: 12, showDifficulty: false, reaction: false }
const context = (): PlayerRequestContext => ({ campaignId: useStore.getState().activeCampaignId, requestId: useStore.getState().playerScreen.rollRequest?.id ?? null })

beforeEach(() => {
  vi.restoreAllMocks()
  useSaveStatus.setState({ failed: false })
  useStore.getState().resetAll()
  useStore.setState({ playerScreen: { ...useStore.getState().playerScreen, rollRequest: null }, pcs: [{ ...newPc(), id: 'p', name: 'Aria' }, { ...newPc(), id: 'q', name: 'Bruno' }] })
})

it('pubblica senza spese e ritira solo la richiesta attesa', () => {
  const before = useStore.getState(), expected = context()
  const result = publishPlayerRequest(draft, expected)
  expect(result.request).toMatchObject({ pcId: 'p', pcName: 'Aria', difficulty: 12, showDifficulty: false })
  expect(useStore.getState().pcs).toBe(before.pcs)
  expect(useStore.getState().fear).toBe(before.fear)
  expect(withdrawPlayerRequest(expected)).toBeTruthy()
  expect(useStore.getState().playerScreen.rollRequest?.id).toBe(result.request?.id)
  expect(withdrawPlayerRequest(context())).toBeNull()
  expect(useStore.getState().playerScreen.rollRequest).toBeNull()
})

it('conferma ripetuta conserva ID e progressi della richiesta di gruppo', () => {
  const group = { ...draft, pcId: null }
  const first = publishPlayerRequest(group, context()).request!
  useStore.getState().setLastRoll({ who: 'Aria', total: 14, hope: 9, fear: 3, kind: 'hope', label: '', reaction: false })
  const state = useStore.getState()
  const again = publishPlayerRequest(group, context()).request!
  expect(again.id).toBe(first.id)
  expect(again.rolled).toEqual(['Aria'])
  expect(useStore.getState()).toBe(state)
})

it('completa soltanto il gruppo giocabile dell’avventura attiva', () => {
  const state = useStore.getState()
  useStore.setState({
    pcs: [{ ...state.pcs[0] }, { ...state.pcs[1], dead: true }, { ...newPc(), id: 'outside', name: 'Rita' }],
    campaign: { ...state.campaign, adventures: [{ adventureId: 'active', title: 'Avventura sintetica', status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: true, pcIds: ['p', 'q'] }] },
  })
  expect(publishPlayerRequest({ ...draft, pcId: null }, context()).request).toBeTruthy()
  useStore.getState().setLastRoll({ who: 'Rita', total: 14, hope: 9, fear: 3, kind: 'hope', label: '', reaction: false })
  expect(useStore.getState().playerScreen.rollRequest?.rolled).toEqual([])
  useStore.getState().setLastRoll({ who: 'Aria', total: 14, hope: 9, fear: 3, kind: 'hope', label: '', reaction: false })
  expect(useStore.getState().playerScreen.rollRequest).toBeNull()
})

it('divergenza persistita o JSON corrotto non sovrascrivono altre richieste', () => {
  const before = useStore.getState()
  localStorage.setItem(`${PERSIST_KEY}:playerScreen`, JSON.stringify({ ...before.playerScreen, rollRequest: { id: 'other' } }))
  expect(publishPlayerRequest(draft, context()).problem).toContain('altra finestra')
  expect(useStore.getState()).toBe(before)
  localStorage.setItem(`${PERSIST_KEY}:playerScreen`, '{')
  expect(publishPlayerRequest(draft, context()).problem).toContain('non leggibile')
  expect(withdrawPlayerRequest(context())).toContain('non leggibile')
  localStorage.setItem(`${PERSIST_KEY}:playerScreen`, JSON.stringify(before.playerScreen))
})

it.each([0, 41, 1.5, NaN, Infinity])('rifiuta Difficoltà %s senza pubblicazione', (difficulty) => {
  const before = useStore.getState()
  expect(publishPlayerRequest({ ...draft, difficulty }, context()).problem).toBeTruthy()
  expect(useStore.getState()).toBe(before)
})

it('campagna cambiata e PG morto o rimosso non ricevono la richiesta', () => {
  const expected = context()
  useStore.setState({ activeCampaignId: 'other' })
  expect(publishPlayerRequest(draft, expected).problem).toBeTruthy()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p', name: 'Aria', dead: true }] })
  expect(publishPlayerRequest(draft, context()).problem).toBeTruthy()
  expect(publishPlayerRequest({ ...draft, pcId: 'missing' }, context()).problem).toBeTruthy()
})

it('salvataggio fallito non restituisce una ricevuta di pubblicazione', () => {
  const setItem = localStorage.setItem.bind(localStorage)
  vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
    if (key === `${PERSIST_KEY}:playerScreen`) throw new DOMException('Spazio esaurito', 'QuotaExceededError')
    setItem(key, value)
  })
  const result = publishPlayerRequest(draft, context())
  expect(result.request).toBeUndefined()
  expect(result.problem).toContain('Salvataggio fallito')
  expect(useSaveStatus.getState().failed).toBe(true)
})
