// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CampaignFrame, LogEntry, PC, PcDomainCard } from '../types.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import type { ReanimatedRebirthRequest } from '../rules/reanimatedLoadout.ts'
import { applyReanimatedRebirth } from './reanimatedActions.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { LOG_LIMIT, newPc, PERSIST_KEY, useStore } from './useStore.ts'
import { startUndoRecorder, undoLast, useUndo } from './undo.ts'

const card = (id: string, active = true): PcDomainCard => ({ id, card: { id: `definition-${id}`, name: `Tecnica inventata ${id}`, domain: 'Lama', level: 1, type: 'Ability', recallCost: 2, text: 'Contenuto originale di prova.', source: 'custom' }, inLoadout: active, tokens: 3, exhausted: true, usage: { max: 3, used: 2, refresh: 'session', hopeCost: 1, stressCost: 0, armorCost: 0 } })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'r', name: 'Esploratore inventato', dead: true, unconscious: true, hpMarked: 6, stressMarked: 4, hope: 2, hf: { favor: 3 }, domainCards: [card('a'), card('b'), card('reserve', false), { ...card('retired', false), permanentVault: true }], ...patch })
const frame = (id = 'dark-heart-of-andaluria'): CampaignFrame => ({ id, name: 'Campagna inventata', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] })
const request = (patch: Partial<ReanimatedRebirthRequest> = {}): ReanimatedRebirthRequest => ({ confirmed: true, consent: true, awakeConfirmed: true, bodyAvailableConfirmed: true, keptCardId: 'b', ...patch })
const seed = (pc = hero(), id = 'dark-heart-of-andaluria') => useStore.setState({ pcs: [pc, hero({ id: 'other', dead: false, unconscious: false, domainCards: [] })], domainCards: pc.domainCards.map((entry) => entry.card), campaign: { ...emptyCampaign(), frame: frame(id) }, fear: 3, log: [] })
const current = () => useStore.getState().pcs.find((pc) => pc.id === 'r')!

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useUndo.setState({ steps: [] })
  seed()
})

function unchangedFailure(action: () => string | null): string {
  const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY), steps = useUndo.getState().steps, subscriber = vi.fn()
  const stop = useStore.subscribe(subscriber)
  let result: string | null
  try { result = action() } finally { stop() }
  expect(result!).toEqual(expect.any(String))
  expect(useStore.getState()).toBe(before)
  expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
  expect(useUndo.getState().steps).toBe(steps)
  expect(subscriber).not.toHaveBeenCalled()
  return result!
}

describe('azione atomica del risveglio del Rianimato', () => {
  it('pubblica trasformazione, capacità, carta scelta e nota insieme senza guarire o modificare il compendio', () => {
    const before = useStore.getState(), oldPc = current(), pcSnapshot = structuredClone(oldPc), subscriber = vi.fn((state) => {
      expect(state.pcs[0]).toMatchObject({ dead: false, unconscious: false, hf: { transformation: 'reanimated' }, reanimatedLoadoutMax: 1, hpMarked: 6, stressMarked: 4 })
      expect(state.pcs[0].domainCards.filter((entry: PcDomainCard) => entry.inLoadout).map((entry: PcDomainCard) => entry.id)).toEqual(['b'])
      expect(state.log[0]).toMatchObject({ kind: 'note' })
    })
    const stop = useStore.subscribe(subscriber)
    expect(applyReanimatedRebirth('r', request(), rollCommandStamp())).toBeNull()
    stop()
    const after = useStore.getState()
    expect(subscriber).toHaveBeenCalledTimes(1)
    expect(after.pcs[1]).toBe(before.pcs[1])
    expect(after.domainCards).toBe(before.domainCards)
    expect(after.campaign).toBe(before.campaign)
    for (const key of ['fear', 'combat', 'lastRoll', 'countdowns', 'session'] as const) expect(after[key]).toBe(before[key])
    for (const key of ['items', 'gold', 'resources', 'primaryWeapon', 'secondaryWeapon', 'inventoryWeapons'] as const) expect(current()[key]).toBe(oldPc[key])
    current().domainCards.forEach((entry, i) => {
      const old = oldPc.domainCards[i]
      expect(entry.tokens).toBe(old.tokens); expect(entry.exhausted).toBe(old.exhausted)
      expect(entry.usage).toBe(old.usage); expect(entry.permanentVault).toBe(old.permanentVault)
    })
    expect(oldPc).toEqual(pcSnapshot)
    expect(after.log).toHaveLength(1)
    expect(after.log[0].data?.roll).toBeUndefined()
    expect(useUndo.getState().steps).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(`${PERSIST_KEY}:pcs`)!)).toEqual(after.pcs)
  })

  it.each(['imp~hf~frame-il-cuore-oscuro-di-andaluria', 'imp-frame-dark-heart-of-andaluria'])('riconosce il modello importato %s', (id) => {
    seed(hero(), id)
    expect(applyReanimatedRebirth('r', request(), rollCommandStamp())).toBeNull()
    expect(current().reanimatedLoadoutMax).toBe(1)
  })

  it.each(['confirmed', 'consent', 'awakeConfirmed', 'bodyAvailableConfirmed'] as const)('rifiuta l’assenza del consenso o della conferma %s senza mutazioni', (field) => {
    expect(unchangedFailure(() => applyReanimatedRebirth('r', request({ [field]: false }), rollCommandStamp()))).toContain('Conferma')
  })

  it('richiede Andaluria e non deduce il modello dal nome visibile', () => {
    for (const selected of [null, { ...frame('other'), name: 'Il Cuore Oscuro di Andaluria' }, frame('the-age-of-umbra')]) {
      useStore.setState({ campaign: { ...emptyCampaign(), frame: selected } })
      expect(unchangedFailure(() => applyReanimatedRebirth('r', request(), rollCommandStamp()))).toContain('richiede il modello')
    }
  })

  it.each([
    { dead: false },
    { permanentDeparture: { pcId: 'r', kind: 'umbra', permanent: true } },
    { witheringBody: { pcId: 'r', tokensAtDeath: 2, permanent: true } },
    { witheringBody: null },
    { reanimatedLoadoutMax: null },
    { domainCards: [card('a'), card('a')] },
  ] as unknown as Partial<PC>[])('non resuscita vivi, esclusi, corpi perduti o schede incoerenti: %o', (patch) => {
    seed(hero(patch))
    unchangedFailure(() => applyReanimatedRebirth('r', request({ keptCardId: 'a' }), rollCommandStamp()))
  })

  it.each(['reserve', 'retired', 'definition-b', 'missing'])('rifiuta la selezione non ammissibile %s senza perdere carte', (keptCardId) => {
    unchangedFailure(() => applyReanimatedRebirth('r', request({ keptCardId }), rollCommandStamp()))
  })

  it('rifiuta destinatari assenti o duplicati', () => {
    unchangedFailure(() => applyReanimatedRebirth('absent', request(), rollCommandStamp()))
    useStore.setState({ pcs: [hero(), hero()] })
    unchangedFailure(() => applyReanimatedRebirth('r', request(), rollCommandStamp()))
  })

  it('non ripete la rinascita dopo il primo successo, neppure con un nuovo snapshot', () => {
    const stamp = rollCommandStamp()
    expect(applyReanimatedRebirth('r', request(), stamp)).toBeNull()
    expect(unchangedFailure(() => applyReanimatedRebirth('r', request(), stamp))).toContain('Tavolo modificato')
    expect(unchangedFailure(() => applyReanimatedRebirth('r', request(), rollCommandStamp()))).toContain('morte effettiva')
    expect(useStore.getState().log).toHaveLength(1)
  })

  it('rifiuta un cambiamento in memoria prima di pubblicare qualsiasi modifica', () => {
    const stamp = rollCommandStamp()
    useStore.setState({ pcs: useStore.getState().pcs.map((pc) => pc.id === 'r' ? { ...pc, hpMarked: 5 } : pc) })
    expect(unchangedFailure(() => applyReanimatedRebirth('r', request(), stamp))).toContain('Tavolo modificato')
    expect(current().hpMarked).toBe(5)
  })

  it.each(['pcs', 'campaign', 'log'] as const)('rifiuta %s modificato solo nel salvataggio senza sovrascriverlo', (field) => {
    const stamp = rollCommandStamp(), state = useStore.getState()
    const saved = JSON.stringify(field === 'pcs' ? state.pcs.map((pc) => pc.id === 'r' ? { ...pc, hpMarked: 5 } : pc) : field === 'campaign' ? { ...state.campaign, notes: 'Nota scritta altrove' } : [{ id: 'external', ts: 1, kind: 'note', text: 'Nota privata inventata' }])
    localStorage.setItem(`${PERSIST_KEY}:${field}`, saved)
    expect(unchangedFailure(() => applyReanimatedRebirth('r', request(), stamp))).toContain('Tavolo modificato')
    expect(localStorage.getItem(`${PERSIST_KEY}:${field}`)).toBe(saved)
    expect(current().dead).toBe(true)
  })

  it('Undo con registratore attivo ripristina insieme morte, trasformazione, capacità e dotazione', () => {
    const before = structuredClone(current()), stop = startUndoRecorder(useStore, () => 1000, () => false)
    try {
      expect(applyReanimatedRebirth('r', request(), rollCommandStamp())).toBeNull()
      expect(useUndo.getState().steps).toHaveLength(1)
      expect(undoLast()).toContain('Rianimato')
      expect(current()).toEqual(before)
      expect(useUndo.getState().steps).toHaveLength(0)
    } finally { stop() }
  })

  it('rehydration ripristina il risultato salvato senza applicarlo una seconda volta', async () => {
    expect(applyReanimatedRebirth('r', request(), rollCommandStamp())).toBeNull()
    const expected = structuredClone(useStore.getState().pcs), saved = localStorage.getItem(`${PERSIST_KEY}:pcs`)!, logs = useStore.getState().log.length
    useStore.setState({ pcs: [hero({ domainCards: [] })] })
    localStorage.setItem(`${PERSIST_KEY}:pcs`, saved)
    await useStore.persist.rehydrate()
    expect(useStore.getState().pcs).toEqual(expected)
    expect(current()).toMatchObject({ dead: false, hf: { transformation: 'reanimated' }, reanimatedLoadoutMax: 1, hpMarked: 6, stressMarked: 4 })
    expect(useStore.getState().log).toHaveLength(logs)
  })

  it('rispetta il limite del diario con un’unica nuova nota', () => {
    const log: LogEntry[] = Array.from({ length: LOG_LIMIT }, (_, i) => ({ id: `log-${i}`, ts: i, kind: 'note', text: 'Nota inventata' }))
    useStore.setState({ log })
    expect(applyReanimatedRebirth('r', request(), rollCommandStamp())).toBeNull()
    expect(useStore.getState().log).toHaveLength(LOG_LIMIT)
    expect(useStore.getState().log[1]).toBe(log[0])
  })
})
