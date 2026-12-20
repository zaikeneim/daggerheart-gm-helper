// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat, LastRoll, PC } from '../types.ts'
import { conditionsOf } from '../rules/effects.ts'
import type { ShadowCloudRequest } from '../rules/shadowCloud.ts'
import { blankAdversary } from './factories.ts'
import { changeShadowCloud } from './shadowCloudActions.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { newPc, PERSIST_KEY, useStore } from './useStore.ts'
import { undoLast, useUndo } from './undo.ts'

const hero = (): PC => ({ ...newPc(), id: 'rogue', name: 'Ombra originale', classId: 'rogue', subclass: 'Ombra Notturna', subclassStage: 'specialization', level: 5,
  coreRules: 'manual', hope: 4, stressMarked: 1, classState: { cloaked: false }, conditions: ['vulnerable'] })
const cast = (): LastRoll => ({ who: 'Ombra originale', hope: 9, fear: 4, total: 16, kind: 'hope', label: 'Incantesimo riuscito', reaction: false, ts: 10,
  declaration: { id: 'cast-one', pcId: 'rogue', feature: 'shadow-cloud', trait: 'finesse', spell: true, attack: false, difficulty: 15, resourcesApplied: true } })
const battle = (): Combat => ({ id: 'battle', name: 'Scontro originale', startedAt: 1, environment: null, adversaries: ['one', 'two'].map((id) => ({ id, label: `Guardia ${id}`, template: blankAdversary(), hpMarked: 0, stressMarked: 0, conditions: [], defeated: false, acted: false, tokens: 0, notes: 'Nota privata avversario' })) })
const command = (ids = ['one']): ShadowCloudRequest => ({ confirmed: true, visibilityConfirmed: true, blockedEnemyIds: ids })
const owner = () => useStore.getState().pcs[0]
const create = () => changeShadowCloud('rogue', 'create', rollCommandStamp(), command())

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ pcs: [hero()], lastRoll: cast(), combat: battle(), fear: 5, countdowns: [], log: [] })
  useUndo.setState({ steps: [] })
})
afterEach(() => vi.restoreAllMocks())

describe('Nube di Tenebra: transazione dello store', () => {
  it('pubblica soltanto nube e nota, senza ripetere il tiro, premi o costi già applicati', () => {
    const before = useStore.getState(), publications = vi.fn(), stop = useStore.subscribe(publications)
    try { expect(create()).toBeNull() } finally { stop() }
    const after = useStore.getState()
    expect(publications).toHaveBeenCalledTimes(1)
    expect(owner()).toEqual({ ...before.pcs[0], shadowCloud: { rollId: 'cast-one', active: true, combatId: 'battle', blockedEnemyIds: ['one'] } })
    expect(owner().classState).toBe(before.pcs[0].classState)
    expect(conditionsOf(owner())).toEqual(['vulnerable'])
    for (const field of ['fear', 'lastRoll', 'combat', 'countdowns', 'campaign', 'session'] as const) expect(after[field]).toBe(before[field])
    expect(after.log).toHaveLength(1)
    expect(after.log[0].text).not.toContain('Nota privata avversario')
    expect(useUndo.getState().steps).toHaveLength(1)
  })

  it('la stessa ricevuta non crea una seconda nube, neppure dopo la fine', () => {
    expect(create()).toBeNull()
    expect(create()).toContain('già creato')
    expect(changeShadowCloud('rogue', 'end', rollCommandStamp())).toBeNull()
    expect(owner().shadowCloud).toMatchObject({ rollId: 'cast-one', active: false })
    const before = useStore.getState(), steps = useUndo.getState().steps.length
    expect(create()).toContain('già creato')
    expect(useStore.getState()).toBe(before)
    expect(useUndo.getState().steps).toHaveLength(steps)
  })

  it('il GM aggiorna le visuali e termina l’area anche quando il lanciatore non può agire', () => {
    expect(create()).toBeNull()
    useStore.setState({ pcs: [{ ...owner(), dead: true, unconscious: true, hpMarked: owner().hpMax, hf: { transformation: 'ghost', curse: 'petrified' } }] })
    const before = useStore.getState()
    expect(changeShadowCloud('rogue', 'scope', rollCommandStamp(), command(['two']))).toBeNull()
    expect(owner().shadowCloud).toMatchObject({ active: true, rollId: 'cast-one', blockedEnemyIds: ['two'] })
    expect(owner()).toMatchObject({ dead: true, unconscious: true, hope: before.pcs[0].hope, stressMarked: before.pcs[0].stressMarked })
    expect(useStore.getState().lastRoll).toBe(before.lastRoll)
    expect(changeShadowCloud('rogue', 'end', rollCommandStamp())).toBeNull()
    expect(owner().shadowCloud?.active).toBe(false)
  })

  it('annulla insieme l’intera nube senza annullare o duplicare il tiro nativo precedente', () => {
    const before = structuredClone(owner()), lastRoll = useStore.getState().lastRoll
    expect(create()).toBeNull()
    expect(undoLast()).toContain('Nube di Tenebra')
    expect(owner()).toEqual(before)
    expect(useStore.getState().lastRoll).toBe(lastRoll)
    expect(useStore.getState().fear).toBe(5)
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it('rehydration conserva ambito e ricevuta di una nube terminata, senza nuovi eventi', async () => {
    expect(create()).toBeNull()
    expect(changeShadowCloud('rogue', 'end', rollCommandStamp())).toBeNull()
    const before = structuredClone({ pcs: useStore.getState().pcs, lastRoll: useStore.getState().lastRoll, log: useStore.getState().log })
    await useStore.persist.rehydrate()
    expect({ pcs: useStore.getState().pcs, lastRoll: useStore.getState().lastRoll, log: useStore.getState().log }).toEqual(before)
    expect(create()).toContain('già creato')
  })

  it.each(['memory-pc', 'memory-combat', 'memory-roll', 'persisted-pc', 'persisted-combat', 'persisted-roll', 'persisted-invalid'] as const)('rifiuta stato obsoleto %s prima di pubblicare o registrare Undo', (kind) => {
    const expected = rollCommandStamp()
    if (kind === 'memory-pc') useStore.setState({ pcs: [{ ...owner(), hope: 3 }] })
    if (kind === 'memory-combat') useStore.setState({ combat: null })
    if (kind === 'memory-roll') useStore.setState({ lastRoll: null })
    if (kind === 'persisted-pc') localStorage.setItem(`${PERSIST_KEY}:pcs`, JSON.stringify([{ ...owner(), hope: 3 }]))
    if (kind === 'persisted-combat') localStorage.setItem(`${PERSIST_KEY}:combat`, 'null')
    if (kind === 'persisted-roll') localStorage.setItem(`${PERSIST_KEY}:lastRoll`, 'null')
    if (kind === 'persisted-invalid') localStorage.setItem(`${PERSIST_KEY}:lastRoll`, '{')
    const before = useStore.getState(), publications = vi.fn(), stop = useStore.subscribe(publications)
    try { expect(changeShadowCloud('rogue', 'create', expected, command())).toEqual(expect.any(String)) } finally { stop() }
    expect(useStore.getState()).toBe(before)
    expect(publications).not.toHaveBeenCalled()
    expect(useUndo.getState().steps).toHaveLength(0)
  })

  it.each([
    ['senza dichiarazione', (roll: LastRoll) => { delete roll.declaration }],
    ['senza privilegio dichiarato', (roll: LastRoll) => { delete roll.declaration!.feature }],
    ['altro PG', (roll: LastRoll) => { roll.declaration!.pcId = 'other' }],
    ['altro tratto', (roll: LastRoll) => { roll.declaration!.trait = 'agility' }],
    ['altra difficoltà', (roll: LastRoll) => { roll.declaration!.difficulty = 14 }],
    ['nessun incantesimo', (roll: LastRoll) => { roll.declaration!.spell = false }],
    ['attacco', (roll: LastRoll) => { roll.declaration!.attack = true }],
    ['risorse non applicate', (roll: LastRoll) => { roll.declaration!.resourcesApplied = false }],
    ['reazione', (roll: LastRoll) => { roll.reaction = true }],
    ['tiro fallito', (roll: LastRoll) => { roll.total = 14 }],
    ['faccia fuori d12', (roll: LastRoll) => { roll.hope = 13 }],
    ['facce dichiarate non valide', (roll: LastRoll) => { Object.assign(roll.declaration!, { hopeSides: 13 }) }],
  ] as const)('rifiuta %s senza cambiare risorse o risultato', (_, invalidate) => {
    const lastRoll = cast(); invalidate(lastRoll); useStore.setState({ lastRoll })
    const before = useStore.getState()
    expect(create()).toEqual(expect.any(String))
    expect(useStore.getState()).toBe(before)
    expect(owner().shadowCloud).toBeUndefined()
  })

  it('accetta un Dado Paura d20 esplicito conservando risultato e Paura già risolti', () => {
    const lastRoll = cast()
    Object.assign(lastRoll, { hope: 4, fear: 18, kind: 'fear', total: 24 })
    Object.assign(lastRoll.declaration!, { fearSides: 20 })
    useStore.setState({ lastRoll })
    expect(create()).toBeNull()
    expect(useStore.getState().lastRoll).toBe(lastRoll)
    expect(useStore.getState().fear).toBe(5)
    expect(owner().hope).toBe(4)
  })

  it('accetta la conversione nativa Paura → Speranza soltanto con la ricevuta già applicata', () => {
    const lastRoll = cast()
    Object.assign(lastRoll, { hope: 4, fear: 9, kind: 'hope', total: 16 })
    useStore.setState({ lastRoll })
    const missingReceipt = useStore.getState()
    expect(create()).toEqual(expect.any(String))
    expect(useStore.getState()).toBe(missingReceipt)
    Object.assign(lastRoll.declaration!, { kindConverted: true })
    useStore.setState({ lastRoll: { ...lastRoll } })
    const before = useStore.getState()
    expect(create()).toBeNull()
    expect(owner().shadowCloud).toMatchObject({ active: true, rollId: 'cast-one' })
    expect(useStore.getState().lastRoll).toBe(before.lastRoll)
    expect(useStore.getState().lastRoll?.declaration).toMatchObject({ kindConverted: true })
    expect(owner().hope).toBe(before.pcs[0].hope)
    expect(owner().stressMarked).toBe(before.pcs[0].stressMarked)
    expect(useStore.getState().fear).toBe(before.fear)
  })

  it('il GM applica l’effetto del tiro già riuscito anche se il PG è diventato incapace dopo averlo lanciato', () => {
    useStore.setState({ pcs: [{ ...owner(), unconscious: true, hpMarked: owner().hpMax }] })
    const before = useStore.getState()
    expect(create()).toBeNull()
    expect(owner()).toEqual({ ...before.pcs[0], shadowCloud: { active: true, rollId: 'cast-one', combatId: 'battle', blockedEnemyIds: ['one'] } })
    expect(useStore.getState().lastRoll).toBe(before.lastRoll)
    expect(useStore.getState().fear).toBe(before.fear)
  })

  it('non crea riferimenti verso avversari assenti o sconfitti né per identità PG duplicate', () => {
    const before = useStore.getState()
    expect(changeShadowCloud('rogue', 'create', rollCommandStamp(), command(['removed']))).toEqual(expect.any(String))
    expect(useStore.getState()).toBe(before)
    useStore.setState({ combat: { ...before.combat!, adversaries: before.combat!.adversaries.map((enemy) => ({ ...enemy, defeated: enemy.id === 'one' })) } })
    const defeated = useStore.getState()
    expect(create()).toEqual(expect.any(String))
    expect(useStore.getState()).toBe(defeated)
    useStore.setState({ pcs: [owner(), { ...owner() }] })
    const duplicate = useStore.getState()
    expect(create()).toContain('duplicata')
    expect(useStore.getState()).toBe(duplicate)
  })

  it('Undo ripristina in ordine visibilità e fine della nube senza perdere la ricevuta', () => {
    expect(create()).toBeNull()
    expect(changeShadowCloud('rogue', 'scope', rollCommandStamp(), command(['two']))).toBeNull()
    expect(changeShadowCloud('rogue', 'end', rollCommandStamp())).toBeNull()
    expect(useUndo.getState().steps).toHaveLength(3)
    undoLast()
    expect(owner().shadowCloud).toMatchObject({ active: true, blockedEnemyIds: ['two'], rollId: 'cast-one' })
    undoLast()
    expect(owner().shadowCloud).toMatchObject({ active: true, blockedEnemyIds: ['one'], rollId: 'cast-one' })
    expect(useStore.getState().lastRoll?.declaration?.id).toBe('cast-one')
    expect(owner().hope).toBe(4)
    expect(owner().stressMarked).toBe(1)
  })
})
