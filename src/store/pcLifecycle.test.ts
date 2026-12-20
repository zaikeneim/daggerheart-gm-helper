// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Campaign, LogEntry, PC } from '../types.ts'
import { emptyCampaign, FRAME_PRESETS } from '../rules/campaign.ts'
import { LOG_LIMIT, newPc, PERSIST_KEY, useStore } from './useStore.ts'
import { startUndoRecorder, undoLast, useUndo } from './undo.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Viandante inventato', coreRules: 'manual', classId: 'guardian', subclass: '', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, hope: 1, scars: 0, dead: false, unconscious: false, ...patch })
const campaign = (id = 'the-age-of-umbra', tokens = 0): Campaign => ({ ...emptyCampaign(), frame: { id, name: 'Campagna inventata', source: 'custom', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [] }, ...(id === 'the-witherwild' ? { trackers: [{ ...FRAME_PRESETS['the-witherwild'].trackers[0], id: 'withering', pcValues: { p: tokens, q: 7 } }] } : {}) })
const current = () => useStore.getState().pcs.find((p) => p.id === 'p')!
const seed = (pc = hero(), c = campaign()) => useStore.setState({ pcs: [pc, hero({ id: 'q' })], campaign: c, log: [], fear: 3 })

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useUndo.setState({ steps: [] })
  seed()
})

describe('updatePc: transazioni del destino permanente', () => {
  it('mantiene la riconciliazione dell’identità e i normali campi senza inventare note', () => {
    seed(hero({ coreRules: 'automatic' }), emptyCampaign())
    const before = useStore.getState(), other = before.pcs[1], subscriber = vi.fn()
    const stop = useStore.subscribe(subscriber)
    expect(before.updatePc('p', { classId: 'wizard', subclass: 'Scuola della Guerra', notes: 'Nota inventata' })).toBeNull()
    stop()
    expect(current()).toMatchObject({ classId: 'wizard', hpMax: 7, stressMax: 6, notes: 'Nota inventata', dead: false })
    expect(useStore.getState().pcs[1]).toBe(other)
    expect(useStore.getState().log).toBe(before.log)
    expect(subscriber).toHaveBeenCalledTimes(1)
  })

  it('pubblica Cicatrice, uscita e nota in un solo stato, senza morte o perdita di equipaggiamento', () => {
    seed(hero({ scars: 5, hope: 1 }))
    const before = current(), beforeState = useStore.getState(), subscriber = vi.fn((s) => {
      expect(s.pcs[0].permanentDeparture).toEqual({ pcId: 'p', kind: 'umbra', permanent: true })
      expect(s.log[0].kind).toBe('note')
    })
    const stop = useStore.subscribe(subscriber)
    expect(beforeState.updatePc('p', { scars: 6, hope: 4 })).toBeNull()
    stop()
    expect(subscriber).toHaveBeenCalledTimes(1)
    expect(current()).toMatchObject({ scars: 6, hope: 0, dead: false })
    for (const key of ['gold', 'storedGold', 'items', 'primaryWeapon', 'secondaryWeapon', 'inventoryWeapons'] as const) expect(current()[key]).toBe(before[key])
    expect(useStore.getState().fear).toBe(beforeState.fear)
    expect(useStore.getState().log).toHaveLength(1)
  })

  it('la sola spesa di tutta la Speranza non fa uscire il PG', () => {
    expect(useStore.getState().updatePc('p', { hope: 0 })).toBeNull()
    expect(current().permanentDeparture).toBeUndefined()
    expect(useStore.getState().log).toHaveLength(0)
  })

  it('la casella aggiuntiva del compagno conserva il PG nel gruppo', () => {
    seed(hero({ scars: 5, classId: 'ranger', subclass: 'Ferale', companion: { name: 'Compagno inventato', species: 'Creatura', experiences: [], attack: 'Attacco', damageType: 'phy', stressMarked: 0, upgrades: ['light'], viciousDie: 0, away: false } }))
    expect(useStore.getState().updatePc('p', { scars: 6 })).toBeNull()
    expect(current().permanentDeparture).toBeUndefined()
    expect(current().hope).toBe(1)
  })

  it('conserva l’uscita dopo cambio modello, Cicatrici e patch undefined senza duplicare note', () => {
    seed(hero({ scars: 5 }))
    useStore.getState().updatePc('p', { scars: 6 })
    const marker = current().permanentDeparture, log = useStore.getState().log
    useStore.setState({ campaign: emptyCampaign() })
    expect(useStore.getState().updatePc('p', { scars: 0, hope: 6, permanentDeparture: undefined, notes: 'Correzione inventata' })).toBeNull()
    expect(current().permanentDeparture).toBe(marker)
    expect(current()).toMatchObject({ scars: 0, hope: 6, notes: 'Correzione inventata', dead: false })
    expect(useStore.getState().log).toBe(log)
    expect(useStore.getState().updatePc('p', { spotlight: 1 })).toBeNull()
    expect(useStore.getState().log).toBe(log)
  })

  it('registra corpo e morte insieme ai gettoni del momento senza spendere risorse', () => {
    seed(hero({ hpMarked: 6 }), campaign('the-witherwild', 3))
    const before = useStore.getState(), tracker = before.campaign.trackers[0], subscriber = vi.fn((s) => {
      expect(s.pcs[0].dead).toBe(true)
      expect(s.pcs[0].witheringBody).toEqual({ pcId: 'p', tokensAtDeath: 3, permanent: true })
      expect(s.log).toHaveLength(1)
    })
    const stop = useStore.subscribe(subscriber)
    expect(before.updatePc('p', { dead: true })).toBeNull()
    stop()
    expect(subscriber).toHaveBeenCalledTimes(1)
    expect(useStore.getState().campaign.trackers[0]).toBe(tracker)
    expect(useStore.getState().fear).toBe(before.fear)
    expect(current().gold).toBe(before.pcs[0].gold)
  })

  it('ultimo PF, incoscienza e variante non letale non reclamano un corpo', () => {
    seed(hero(), campaign('the-witherwild', 2))
    expect(useStore.getState().updatePc('p', { hpMarked: 6, unconscious: true })).toBeNull()
    expect(current()).toMatchObject({ hpMarked: 6, unconscious: true, dead: false })
    expect(current().witheringBody).toBeUndefined()
    expect(useStore.getState().log).toHaveLength(0)
  })

  it('una morte senza gettoni propri non usa quelli di altri personaggi', () => {
    seed(hero(), campaign('the-witherwild', 0))
    expect(useStore.getState().updatePc('p', { dead: true })).toBeNull()
    expect(current().dead).toBe(true)
    expect(current().witheringBody).toBeUndefined()
  })

  it('non attribuisce una perdita retroattiva a un morto storico dopo cambio modello', () => {
    seed(hero({ dead: true }), emptyCampaign())
    useStore.setState({ campaign: campaign('the-witherwild', 4) })
    expect(useStore.getState().updatePc('p', { dead: true, notes: 'Morte storica' })).toBeNull()
    expect(current().witheringBody).toBeUndefined()
    expect(useStore.getState().log).toHaveLength(0)
  })

  it('conserva il corpo perduto dopo azzeramento, altro modello e correzione di dead', () => {
    seed(hero(), campaign('the-witherwild', 2))
    useStore.getState().updatePc('p', { dead: true })
    const marker = current().witheringBody, log = useStore.getState().log
    useStore.setState({ campaign: emptyCampaign() })
    expect(useStore.getState().updatePc('p', { dead: false, witheringBody: undefined })).toBeNull()
    expect(current().witheringBody).toBe(marker)
    expect(useStore.getState().log).toBe(log)
  })

  it.each(['departure', 'body'] as const)('un marker %s già malformato blocca l’intera modifica', (kind) => {
    seed(hero(kind === 'departure' ? { permanentDeparture: null as unknown as PC['permanentDeparture'] } : { witheringBody: null as unknown as PC['witheringBody'] }))
    const before = useStore.getState(), stored = localStorage.getItem(`${PERSIST_KEY}:pcs`), subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    expect(before.updatePc('p', { notes: 'Non applicata' })).toEqual(expect.any(String))
    stop()
    expect(useStore.getState()).toBe(before)
    expect(localStorage.getItem(`${PERSIST_KEY}:pcs`)).toBe(stored)
    expect(subscriber).not.toHaveBeenCalled()
  })

  it.each([null, -1, 1.5, NaN])('un contatore invalido (%s) blocca morte, patch e diario insieme', (tokens) => {
    const c = campaign('the-witherwild')
    c.trackers[0].pcValues = { p: tokens } as unknown as Record<string, number>
    seed(hero(), c)
    const before = useStore.getState(), subscriber = vi.fn(), stop = useStore.subscribe(subscriber)
    expect(before.updatePc('p', { dead: true, notes: 'Non applicata' })).toEqual(expect.any(String))
    stop()
    expect(useStore.getState()).toBe(before)
    expect(current().dead).toBe(false)
    expect(subscriber).not.toHaveBeenCalled()
  })

  it('rifiuta marker arbitrari nel patch e identità ambigue senza modifiche parziali', () => {
    const before = useStore.getState()
    for (const patch of [{ permanentDeparture: null }, { permanentDeparture: { pcId: 'p', kind: 'umbra', permanent: true } }, { witheringBody: { pcId: 'p', tokensAtDeath: 2, permanent: true } }, { id: 'other' }]) {
      expect(before.updatePc('p', patch as Partial<PC>)).toEqual(expect.any(String))
      expect(useStore.getState()).toBe(before)
    }
    expect(before.updatePc('missing', {})).toEqual(expect.any(String))
    expect(before.updatePc('p', null as unknown as Partial<PC>)).toEqual(expect.any(String))
    useStore.setState({ pcs: [hero(), hero()] })
    const duplicated = useStore.getState()
    expect(duplicated.updatePc('p', { hope: 0 })).toEqual(expect.any(String))
    expect(useStore.getState()).toBe(duplicated)
  })

  it('rispetta LOG_LIMIT con una sola nota della nuova conseguenza', () => {
    seed(hero({ scars: 5 }))
    const log: LogEntry[] = Array.from({ length: LOG_LIMIT }, (_, n) => ({ id: `log-${n}`, ts: n, kind: 'note', text: 'Nota storica inventata' }))
    useStore.setState({ log })
    expect(useStore.getState().updatePc('p', { scars: 6 })).toBeNull()
    expect(useStore.getState().log).toHaveLength(LOG_LIMIT)
    expect(useStore.getState().log[1]).toBe(log[0])
  })

  it.each(['umbra', 'body'] as const)('Undo ripristina insieme stato e marker %s', (kind) => {
    seed(hero({ scars: kind === 'umbra' ? 5 : 0 }), campaign(kind === 'umbra' ? 'the-age-of-umbra' : 'the-witherwild', 2))
    const before = structuredClone(current()), stop = startUndoRecorder(useStore, () => 1000, () => false)
    try {
      expect(useStore.getState().updatePc('p', kind === 'umbra' ? { scars: 6 } : { dead: true })).toBeNull()
      expect(useUndo.getState().steps).toHaveLength(1)
      expect(undoLast()).toEqual(expect.any(String))
      expect(current()).toEqual(before)
    } finally { stop() }
  })

  it('rehydration conserva i marker senza inventare note o nuove conseguenze', async () => {
    seed(hero({ scars: 5 }), campaign('the-witherwild', 2))
    expect(useStore.getState().updatePc('p', { dead: true })).toBeNull()
    useStore.setState({ campaign: campaign('the-age-of-umbra') })
    expect(useStore.getState().updatePc('q', { scars: 6 })).toBeNull()
    const before = structuredClone(useStore.getState().pcs), notes = useStore.getState().log.length
    expect(JSON.parse(localStorage.getItem(`${PERSIST_KEY}:pcs`)!)).toEqual(before)
    await useStore.persist.rehydrate()
    expect(useStore.getState().pcs).toEqual(before)
    expect(useStore.getState().log).toHaveLength(notes)
    expect(current().witheringBody).toMatchObject({ permanent: true, tokensAtDeath: 2 })
    expect(useStore.getState().pcs.find((p) => p.id === 'q')?.permanentDeparture).toMatchObject({ permanent: true, kind: 'umbra' })
  })
})
