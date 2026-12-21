// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Adventure, Countdown } from '../types.ts'
import type { EnvironmentActionRequest } from '../rules/environmentAction.ts'
import { conditionsOf } from '../rules/effects.ts'
import { libraryEntryOf, newCampaignAdventure } from '../rules/adventure.ts'
import { markdownToBlocks } from '../import/adventure/markdown.ts'
import { structureAdventure } from '../import/adventure/structure.ts'
import { blankAdversary, blankEnvironment } from './factories.ts'
import { applyEnvironmentAction, environmentCommandStamp } from './environmentActions.ts'
import { PERSIST_KEY, newPc, useStore } from './useStore.ts'
import { undoLast, useUndo } from './undo.ts'
import { useSaveStatus } from './safeStorage.ts'

const { documents, readAdventure } = vi.hoisted(() => ({ documents: new Map<string, Adventure>(), readAdventure: vi.fn() }))
vi.mock('../storage/adventureStore.ts', () => ({ loadAdventure: readAdventure }))

const clock = (): Countdown => ({ id: 'clock', name: 'Marea', start: 4, current: 3, mode: 'standard', kind: 'normal', longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 })
const command = (): EnvironmentActionRequest => ({ environmentId: 'env', featureIndex: 0, confirmed: true, links: {
  countdown: { id: 'clock', ticks: 2 },
  effect: { pcId: 'pc', effect: { id: 'linked-effect', name: 'Fango', source: 'Palude', expires: 'scene', conditions: ['restrained'], modifiers: { evasion: -2 } } },
  adversary: { templateId: 'enemy', instanceId: 'arrival' },
} })
const table = () => {
  const { fear, pcs, countdowns, combat, log, campaign, environments, adversaries } = useStore.getState()
  return { fear, pcs, countdowns, combat, log, campaign, environments, adversaries }
}
function seedEmbeddedSource() {
  const provided = useStore.getState().environments[0]
  const document = structureAdventure(markdownToBlocks('# Avventura originale\n## Sessione\n### Scena\nTesto originale.'), { fileName: 'privata.md', kind: 'markdown' }).adventure
  document.id = 'private-source'
  document.shareable = false
  document.bestiary = { adversaries: [], environments: [structuredClone(provided)] }
  documents.set(document.id, document)
  useStore.setState({
    environments: [],
    adventureLibrary: [libraryEntryOf(document)],
    campaign: { ...useStore.getState().campaign, adventures: [newCampaignAdventure(document, { active: true, adversaryIds: [], environmentIds: [] })] },
  })
  return { provided, document }
}

beforeEach(() => {
  useSaveStatus.setState({ failed: false })
  documents.clear()
  readAdventure.mockReset()
  readAdventure.mockImplementation(async (id: string) => documents.get(id) ?? null)
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({
    fear: 5,
    pcs: [{ ...newPc(), id: 'pc', name: 'Alba', conditions: ['vulnerable'] }],
    countdowns: [clock()],
    environments: [{ ...blankEnvironment(), id: 'env', name: 'Palude', features: [{ kind: 'Action', name: 'Marea ostile', text: 'Conseguenze confermate dal GM.', fearCost: 2 }] }],
    adversaries: [{ ...blankAdversary(), id: 'enemy', name: 'Guardiano' }],
    combat: { id: 'combat', name: 'Scontro', startedAt: 1, adversaries: [], environment: null },
  })
  useUndo.setState({ steps: [] })
})

describe('environment action store transaction', () => {
  it('publishes cost, all three links and log once, then undoes all table changes together', async () => {
    const before = table()
    const publications: ReturnType<typeof table>[] = []
    const unsubscribe = useStore.subscribe(() => publications.push(table()))
    try {
      expect(await applyEnvironmentAction(command(), environmentCommandStamp())).toBeNull()
    } finally { unsubscribe() }
    expect(publications).toHaveLength(1)
    expect(publications[0]).toMatchObject({ fear: 3, countdowns: [{ current: 1 }], combat: { adversaries: [{ id: 'arrival', label: 'Guardiano' }] } })
    expect(conditionsOf(publications[0].pcs[0])).toEqual(['vulnerable', 'restrained'])
    expect(publications[0].pcs[0].effects?.[0]).toMatchObject({ id: 'linked-effect', expires: 'scene', modifiers: { evasion: -2 } })
    expect(publications[0].log).toHaveLength(before.log.length + 1)
    expect(publications[0].campaign).toBe(before.campaign)
    expect(publications[0].environments).toBe(before.environments)
    expect(publications[0].adversaries).toBe(before.adversaries)
    expect(useUndo.getState().steps).toHaveLength(1)
    expect(undoLast()).toContain('Paura spesa')
    expect(table()).toMatchObject({ fear: before.fear, pcs: before.pcs, countdowns: before.countdowns, combat: before.combat })
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('rehydrates the linked effect, countdown, enemy snapshot and paid cost', async () => {
    expect(await applyEnvironmentAction(command(), environmentCommandStamp())).toBeNull()
    const saved = structuredClone(table())
    await useStore.persist.rehydrate()
    expect(table()).toEqual(saved)
    expect(useStore.getState().combat?.adversaries[0].template.name).toBe('Guardiano')
  })

  it.each(['live-table', 'live-environment', 'live-adversary', 'persisted-table', 'persisted-environment', 'persisted-adversary'] as const)('rejects stale %s without any new publication or Undo', async (kind) => {
    const expected = environmentCommandStamp()
    if (kind === 'live-table') useStore.setState({ fear: 4 })
    if (kind === 'live-environment') useStore.setState({ environments: [] })
    if (kind === 'live-adversary') useStore.setState({ adversaries: [] })
    if (kind === 'persisted-table') localStorage.setItem(`${PERSIST_KEY}:session`, '99')
    if (kind === 'persisted-environment') localStorage.setItem(`${PERSIST_KEY}:environments`, '[]')
    if (kind === 'persisted-adversary') localStorage.setItem(`${PERSIST_KEY}:adversaries`, '[]')
    const before = table()
    let publications = 0
    const unsubscribe = useStore.subscribe(() => { publications++ })
    try { expect(await applyEnvironmentAction(command(), expected)).toBeTruthy() }
    finally { unsubscribe() }
    expect(publications).toBe(0)
    expect(table()).toEqual(before)
    for (const key of ['pcs', 'countdowns', 'combat', 'log'] as const) expect(table()[key]).toBe(before[key])
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('rejects an invalid last link without paying or applying the earlier valid links', async () => {
    const request = command()
    request.links!.adversary!.templateId = 'removed'
    const before = table()
    expect(await applyEnvironmentAction(request, environmentCommandStamp())).toContain('modello')
    expect(table()).toEqual(before)
    expect(table().pcs).toBe(before.pcs)
    expect(table().countdowns).toBe(before.countdowns)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('accepts a saved private embedded environment without importing it into the catalog', async () => {
    const { provided } = seedEmbeddedSource()
    expect(await applyEnvironmentAction(command(), environmentCommandStamp(), provided)).toBeNull()
    expect(table().fear).toBe(3)
    expect(table().combat?.adversaries).toHaveLength(1)
    expect(table().environments).toEqual([])
    expect(readAdventure).toHaveBeenCalledTimes(1)
    expect(readAdventure.mock.calls[0][0]).toBe('private-source')
  })

  it('uses a corrected catalog as authority over a stale embedded copy with the same id', async () => {
    const provided = useStore.getState().environments[0]
    useStore.setState({ environments: [{ ...provided, features: [{ ...provided.features[0], fearCost: 4 }] }] })
    const before = table()
    expect(await applyEnvironmentAction(command(), environmentCommandStamp(), provided)).toContain('mostrata è cambiata')
    expect(table()).toEqual(before)
    expect(readAdventure).not.toHaveBeenCalled()
  })

  it('rejects a remotely restored embedded source even when metadata and catalogs have not changed', async () => {
    const { provided, document } = seedEmbeddedSource()
    const expected = environmentCommandStamp(), before = table()
    documents.set(document.id, { ...document, bestiary: { adversaries: [], environments: [{ ...provided, features: [{ ...provided.features[0], fearCost: 4 }] }] } })
    expect(environmentCommandStamp()).toBe(expected)
    expect(await applyEnvironmentAction(command(), expected, provided)).toContain('fonte')
    expect(table()).toEqual(before)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it.each(['missing', 'unreadable'] as const)('rejects a %s embedded document with zero cost and no effects', async (kind) => {
    const { provided } = seedEmbeddedSource()
    if (kind === 'missing') documents.clear()
    else readAdventure.mockRejectedValueOnce(new Error('Archivio non leggibile'))
    const before = table()
    expect(await applyEnvironmentAction(command(), environmentCommandStamp(), provided)).toBeTruthy()
    expect(table()).toEqual(before)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it.each(['live', 'persisted'] as const)('rechecks %s table state after the embedded document await', async (kind) => {
    const { provided, document } = seedEmbeddedSource()
    let release!: (document: Adventure) => void
    readAdventure.mockImplementationOnce(() => new Promise<Adventure>((resolve) => { release = resolve }))
    const pending = applyEnvironmentAction(command(), environmentCommandStamp(), provided)
    if (kind === 'live') useStore.setState({ fear: 4 })
    else localStorage.setItem(`${PERSIST_KEY}:session`, '99')
    const before = table()
    release(document)
    expect(await pending).toBeTruthy()
    expect(table()).toEqual(before)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('rejects repeat confirmation with the old stamp instead of charging twice', async () => {
    const expected = environmentCommandStamp()
    expect(await applyEnvironmentAction(command(), expected)).toBeNull()
    const after = table()
    expect(await applyEnvironmentAction(command(), expected)).toBeTruthy()
    expect(table()).toEqual(after)
    expect(useUndo.getState().steps).toHaveLength(1)
  })

  it('rejects the same event with a fresh stamp and retains journal history when undo restores consequences', async () => {
    expect(await applyEnvironmentAction(command(), environmentCommandStamp(), undefined, 'live-event')).toBeNull()
    const after = table()
    expect(after.log[0].id).toBe('environment:live-event')
    expect(await applyEnvironmentAction(command(), environmentCommandStamp(), undefined, 'live-event')).toContain('già applicata')
    expect(table()).toEqual(after)
    undoLast(useStore)
    expect(useStore.getState().fear).toBe(5)
    expect(useStore.getState().log.some((entry) => entry.id === 'environment:live-event')).toBe(true)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('uses the guarded current encounter snapshot when its environment is not in the catalog', async () => {
    const provided = useStore.getState().environments[0]
    useStore.setState({ environments: [], combat: { ...useStore.getState().combat!, environment: provided } })
    expect(await applyEnvironmentAction(command(), environmentCommandStamp(), provided, 'encounter-env')).toBeNull()
    expect(useStore.getState().fear).toBe(3)
    expect(readAdventure).not.toHaveBeenCalled()
  })

  it('blocks a known saving failure without changing the table', async () => {
    useSaveStatus.setState({ failed: true })
    const before = table()
    expect(await applyEnvironmentAction(command(), environmentCommandStamp())).toContain('Salvataggio fallito')
    expect(table()).toEqual(before)
  })

  it('rejects a dead effect recipient without paying any linked consequence', async () => {
    useStore.setState({ pcs: useStore.getState().pcs.map((pc) => ({ ...pc, dead: true })) })
    const before = table()
    expect(await applyEnvironmentAction(command(), environmentCommandStamp())).toContain('destinatario')
    expect(table()).toEqual(before)
  })

  it('reports a persistence failure instead of confirming the command', async () => {
    const expected = environmentCommandStamp()
    const original = localStorage.setItem.bind(localStorage)
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key.startsWith(PERSIST_KEY)) throw new DOMException('Full', 'QuotaExceededError')
      original(key, value)
    })
    try { expect(await applyEnvironmentAction(command(), expected)).toContain('Salvataggio fallito') }
    finally { vi.restoreAllMocks(); useSaveStatus.setState({ failed: false }) }
  })
})
