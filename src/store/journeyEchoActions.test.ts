// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CampaignFrame, CustomClass, DomainCard, LogEntry, PC } from '../types.ts'
import { emptyCampaign } from '../rules/campaign.ts'
import type { JourneyEchoPlan, JourneyEchoRequest, JourneyEchoState } from '../rules/journeyEchoes.ts'
import { applyJourneyEchoCommand, initializeJourneyEchoesCommand, journeyEchoStamp } from './journeyEchoActions.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { LOG_LIMIT, newPc, PERSIST_KEY, uid, useStore } from './useStore.ts'
import { startUndoRecorder, undoLast, useUndo } from './undo.ts'

const sequence = vi.hoisted(() => ({ next: 0 }))
vi.mock('./useStore.ts', async (original) => ({ ...await original<typeof import('./useStore.ts')>(), uid: vi.fn((prefix = 'id') => `${prefix}-test-${sequence.next++}`) }))

const frame = (id = 'journey-to-horizon'): CampaignFrame => ({ id, name: 'Cammino inventato', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] })
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Viandante ${id}`, classId: 'warrior', subclass: 'Chiamata del Coraggio', coreRules: 'automatic', level: 1, proficiency: 1, hpMax: 6, stressMax: 6, hpMarked: 4, stressMarked: 3, hope: 2, experiences: [{ name: 'Esperienza originale', bonus: 2 }], notes: 'Segreto privato del GM', ...patch })
const card: DomainCard = { id: 'blade', name: 'Carta inventata', domain: 'Blade', level: 1, type: 'Ability', recallCost: 1, text: 'Contenuto originale.', source: 'custom' }
const custom: CustomClass = { id: 'custom-original', name: 'Classe originale', origin: 'Della casa', domains: ['Blade', 'Grace'], hp: 6, evasion: 10, hopeFeature: { name: 'Speranza originale', text: '' }, features: [], subclasses: [], notes: '' }
const history = (count = 1): JourneyEchoState => ({ echoes: Array.from({ length: count }, (_, i) => ({ id: `old-echo-${i}`, name: `Eco storica ${i}`, sanctuary: i ? `Santuario ${i}` : '' })) })
const plan = (patch: Partial<JourneyEchoPlan> = {}): JourneyEchoPlan => ({ picks: [{ tier: 2, id: 'hp' }, { tier: 2, id: 'stress' }], choices: { newExperience: 'Nuova Esperienza', traits: [], experiences: [], cards: { ids: [], defer: true } }, ...patch })
const request = (patch: Partial<JourneyEchoRequest> = {}): JourneyEchoRequest => ({ confirmed: true, name: 'Eco nuova inventata', sanctuary: 'Santuario originale', plans: { p: plan(), q: plan() }, ...patch })
function seed(echoes?: JourneyEchoState, level = 1) {
  useStore.setState({ activeCampaignId: 'journey-campaign', pcs: [hero('p', { level }), hero('q', { level }), hero('outside', { level: 7 }), hero('departed', { level: 9, permanentDeparture: { pcId: 'departed', kind: 'umbra', permanent: true } })],
    campaign: { ...emptyCampaign(), frame: frame(), ...(echoes ? { journeyEchoes: echoes } : {}), adventures: [{ adventureId: 'journey', title: 'Viaggio originale', status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false, pcIds: ['p', 'q', 'departed'] }] },
    domainCards: [card], customClasses: [custom], fear: 3, log: [], combat: null, countdowns: [], lastRoll: { who: 'Viandante p', label: 'Tiro precedente', hope: 7, fear: 2, total: 9, kind: 'hope', reaction: false, ts: 1 },
  })
}
beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  seed()
  useUndo.setState({ steps: [] })
  vi.mocked(uid).mockClear(); sequence.next = 0
})
afterEach(() => vi.restoreAllMocks())

function unchangedFailure(action: () => string | null): string {
  const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY), steps = useUndo.getState().steps, calls = vi.mocked(uid).mock.calls.length, subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
  let result: string | null
  try { result = action() } finally { stop() }
  expect(result!).toEqual(expect.any(String))
  expect(useStore.getState()).toBe(before); expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
  expect(useUndo.getState().steps).toBe(steps); expect(subscriber).not.toHaveBeenCalled()
  expect(uid).toHaveBeenCalledTimes(calls)
  return result!
}

describe('storia degli Echi dichiarata dal GM', () => {
  it('inizializza esplicitamente il gruppo attivo con una sola pubblicazione e nessun avanzamento', () => {
    const before = useStore.getState(), subscriber = vi.fn(), stop = useStore.subscribe(subscriber), rng = vi.spyOn(Math, 'random')
    try { expect(initializeJourneyEchoesCommand(journeyEchoStamp(), [' Eco iniziale '], true)).toBeNull() } finally { stop() }
    const after = useStore.getState()
    expect(subscriber).toHaveBeenCalledTimes(1); expect(rng).not.toHaveBeenCalled()
    expect(after.pcs).toBe(before.pcs)
    expect(after.campaign.journeyEchoes).toEqual({ echoes: [{ id: 'echo-state-test-0', name: 'Eco iniziale', sanctuary: '' }] })
    expect(after.campaign.adventures).toBe(before.campaign.adventures)
    for (const key of ['fear', 'lastRoll', 'combat', 'countdowns', 'domainCards', 'customClasses', 'session'] as const) expect(after[key]).toBe(before[key])
    expect(after.log).toHaveLength(1); expect(after.log[0]).toMatchObject({ kind: 'note' }); expect(after.log[0].data?.roll).toBeUndefined()
    expect(after.log[0].text).not.toContain('Segreto privato')
    expect(useUndo.getState().steps).toHaveLength(1)
  })
  it('rifiuta assenza di consenso, storia incoerente o duplicata prima di allocare ID', () => {
    unchangedFailure(() => initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], false))
    for (const names of [[], ['Prima', 'Seconda'], [' Prima ', 'prima'], null, 'Prima']) unchangedFailure(() => initializeJourneyEchoesCommand(journeyEchoStamp(), names as string[], true))
    seed(history())
    expect(unchangedFailure(() => initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], true))).toContain('già inizializzata')
  })
  it('non inizializza automaticamente vecchi dati e non avanza senza storia dichiarata', () => {
    expect(useStore.getState().campaign.journeyEchoes).toBeUndefined()
    expect(unchangedFailure(() => applyJourneyEchoCommand(journeyEchoStamp(), request()))).toContain('Registra e conferma')
    expect(useStore.getState().campaign.journeyEchoes).toBeUndefined()
  })
  it('Undo e rehydration conservano la dichiarazione senza alterare i PG', async () => {
    const before = useStore.getState(), stop = startUndoRecorder(useStore, () => 1000, () => false)
    try {
      expect(initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], true)).toBeNull()
      expect(useUndo.getState().steps).toHaveLength(1)
      expect(undoLast()).toContain('Echi già posseduti')
      expect(useStore.getState().campaign.journeyEchoes).toBeUndefined(); expect(useStore.getState().pcs).toBe(before.pcs)
      expect(initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], true)).toBeNull()
      const expected = structuredClone(useStore.getState().campaign), logs = structuredClone(useStore.getState().log)
      await useStore.persist.rehydrate()
      expect(useStore.getState().campaign).toEqual(expected); expect(useStore.getState().log).toEqual(logs)
      unchangedFailure(() => initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], true))
    } finally { stop() }
  })
})

describe('nuova Eco e avanzamenti atomici', () => {
  it('pubblica tutti e soli i PG in gioco, storia e nota insieme senza cure, premi o dadi', () => {
    seed(history())
    const before = useStore.getState(), snapshot = structuredClone(before.pcs), next = request()
    next.plans.p.choices.cards = { ids: ['blade'], defer: false }
    const subscriber = vi.fn((state) => {
      expect(state.campaign.journeyEchoes.echoes).toHaveLength(2)
      expect(state.pcs.slice(0, 2).map((pc: PC) => pc.level)).toEqual([2, 2])
      expect(state.log[0].text).toContain('Eco dell’Anima')
    }), stop = useStore.subscribe(subscriber), rng = vi.spyOn(Math, 'random')
    try { expect(applyJourneyEchoCommand(journeyEchoStamp(), next)).toBeNull() } finally { stop() }
    const after = useStore.getState()
    expect(subscriber).toHaveBeenCalledTimes(1); expect(rng).not.toHaveBeenCalled()
    expect(after.pcs.slice(0, 2)).toMatchObject([{ level: 2, proficiency: 2, hpMax: 7, stressMax: 7, hpMarked: 4, stressMarked: 3, hope: 2 }, { level: 2, proficiency: 2, hpMarked: 4, stressMarked: 3, hope: 2 }])
    expect(after.pcs[0].domainCards[0]).toMatchObject({ id: 'echo-state-test-0', card, inLoadout: true })
    expect(after.pcs[1].pendingDomainChoices).toHaveLength(1)
    expect(after.pcs[2]).toBe(before.pcs[2]); expect(after.pcs[3]).toBe(before.pcs[3]); expect(before.pcs).toEqual(snapshot)
    expect(after.campaign.journeyEchoes?.echoes.at(-1)).toMatchObject({ id: 'echo-state-test-1', name: next.name, sanctuary: next.sanctuary })
    for (const key of ['fear', 'lastRoll', 'combat', 'countdowns', 'session', 'domainCards', 'customClasses'] as const) expect(after[key]).toBe(before[key])
    expect(after.log).toHaveLength(1); expect(after.log[0].data?.roll).toBeUndefined(); expect(after.log[0].text).not.toContain('Segreto privato')
    expect(useUndo.getState().steps).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(`${PERSIST_KEY}:pcs`)!)).toEqual(after.pcs)
    expect(JSON.parse(localStorage.getItem(`${PERSIST_KEY}:campaign`)!)).toEqual(after.campaign)
  })
  it('l’ultimo piano invalido blocca anche la carta valida del primo PG senza consumare ID', () => {
    seed(history())
    const next = request(); next.plans.p.choices.cards = { ids: ['blade'], defer: false }; next.plans.q.picks.pop()
    expect(unchangedFailure(() => applyJourneyEchoCommand(journeyEchoStamp(), next))).toContain('Viandante q')
    expect(useStore.getState().pcs[0].domainCards).toEqual([])
  })
  it('richiede esattamente i membri attuali e rifiuta input malformati senza pubblicazioni', () => {
    seed(history())
    for (const next of [null, [], {}, request({ confirmed: false }), request({ plans: { p: plan() } }), request({ plans: { p: plan(), q: plan(), outside: plan() } }), request({ plans: { p: plan(), q: null as unknown as JourneyEchoPlan } })]) unchangedFailure(() => applyJourneyEchoCommand(journeyEchoStamp(), next as JourneyEchoRequest))
    for (const stamp of ['', '{}', 'invalid', null]) unchangedFailure(() => applyJourneyEchoCommand(stamp as string, request()))
  })
  it('rifiuta sorgente duplicata e massimo dieci anche con uno stamp aggiornato', () => {
    seed(history())
    expect(applyJourneyEchoCommand(journeyEchoStamp(), request())).toBeNull()
    expect(unchangedFailure(() => applyJourneyEchoCommand(journeyEchoStamp(), request({ name: '  ECO NUOVA INVENTATA ', sanctuary: ' Santuario originale  ' })))).toContain('già registrata')
    seed(history(10), 10)
    expect(unchangedFailure(() => applyJourneyEchoCommand(journeyEchoStamp(), request()))).toContain('livello massimo')
  })
  it('Undo ripristina insieme storia e gruppo; rehydration non ripete gli avanzamenti', async () => {
    seed(history())
    const before = useStore.getState(), stop = startUndoRecorder(useStore, () => 1000, () => false)
    try {
      expect(applyJourneyEchoCommand(journeyEchoStamp(), request())).toBeNull()
      expect(useUndo.getState().steps).toHaveLength(1)
      expect(undoLast()).toContain('Eco dell’Anima')
      expect(useStore.getState().pcs).toBe(before.pcs); expect(useStore.getState().campaign.journeyEchoes).toBe(before.campaign.journeyEchoes)
      expect(useStore.getState().fear).toBe(before.fear); expect(useStore.getState().lastRoll).toBe(before.lastRoll)
      expect(applyJourneyEchoCommand(journeyEchoStamp(), request())).toBeNull()
      const expected = structuredClone({ pcs: useStore.getState().pcs, campaign: useStore.getState().campaign, log: useStore.getState().log })
      await useStore.persist.rehydrate()
      expect({ pcs: useStore.getState().pcs, campaign: useStore.getState().campaign, log: useStore.getState().log }).toEqual(expected)
      unchangedFailure(() => applyJourneyEchoCommand(journeyEchoStamp(), request()))
    } finally { stop() }
  })
  it('mantiene il limite del diario con una sola nota', () => {
    seed(history())
    const log: LogEntry[] = Array.from({ length: LOG_LIMIT }, (_, i) => ({ id: `log-${i}`, kind: 'note', ts: i, text: 'Nota originale' }))
    useStore.setState({ log })
    expect(applyJourneyEchoCommand(journeyEchoStamp(), request())).toBeNull()
    expect(useStore.getState().log).toHaveLength(LOG_LIMIT); expect(useStore.getState().log[1]).toBe(log[0])
  })
})

describe('guardia del tavolo e dei cataloghi prima degli ID', () => {
  it.each(['initialize', 'advance'] as const)('%s rifiuta modello assente o differente anche con lo stesso nome visibile', (mode) => {
    for (const selected of [null, { ...frame('other'), name: 'Cammino verso l’Orizzonte' }]) {
      seed(mode === 'advance' ? history() : undefined)
      useStore.setState({ campaign: { ...useStore.getState().campaign, frame: selected } })
      expect(unchangedFailure(() => mode === 'initialize' ? initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], true) : applyJourneyEchoCommand(journeyEchoStamp(), request()))).toContain('richiedono il modello')
    }
  })
  it.each(['imp~hf~frame-il-cammino-verso-l-orizzonte', 'imp-frame-journey-to-horizon'])('riconosce il modello importato %s', (id) => {
    useStore.setState({ campaign: { ...useStore.getState().campaign, frame: frame(id) } })
    expect(initializeJourneyEchoesCommand(journeyEchoStamp(), ['Prima'], true)).toBeNull()
    expect(applyJourneyEchoCommand(journeyEchoStamp(), request())).toBeNull()
  })
  it.each(['memory-pcs', 'memory-campaign', 'memory-domainCards', 'memory-customClasses', 'memory-activeCampaignId', 'persisted-pcs', 'persisted-campaign', 'persisted-domainCards', 'persisted-customClasses', 'persisted-invalid'] as const)('%s impedisce sia inizializzazione sia avanzamento senza perdere dati esterni', (kind) => {
    for (const mode of ['initialize', 'advance'] as const) {
      seed(mode === 'advance' ? history() : undefined)
      const stamp = journeyEchoStamp(), state = useStore.getState()
      const field = kind.replace(/^(memory|persisted)-/, ''), value = field === 'pcs' ? state.pcs.map((pc) => ({ ...pc, hope: 1 })) : field === 'campaign' ? { ...state.campaign, notes: 'Nota esterna' } : field === 'domainCards' ? [{ ...card, text: 'Carta modificata altrove' }] : field === 'customClasses' ? [{ ...custom, name: 'Classe modificata altrove' }] : 'another-campaign'
      if (kind.startsWith('memory-')) useStore.setState({ [field]: value })
      else localStorage.setItem(`${PERSIST_KEY}:${kind === 'persisted-invalid' ? 'domainCards' : field}`, kind === 'persisted-invalid' ? '{' : JSON.stringify(value))
      unchangedFailure(() => mode === 'initialize' ? initializeJourneyEchoesCommand(stamp, ['Prima'], true) : applyJourneyEchoCommand(stamp, request()))
    }
  })
})
