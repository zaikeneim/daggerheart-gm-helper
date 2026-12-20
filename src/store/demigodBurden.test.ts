// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import type { PC } from '../types.ts'
import { applyPcEvent } from '../rules/effects.ts'
import type { DualityResult } from '../rules/dice.ts'
import { demigodBurdenUsed, resolveDemigodBurden, type DemigodBurdenContext } from './demigodBurden.ts'
import { newPc, useStore } from './useStore.ts'

const result: DualityResult = { hope: 3, fear: 8, advantageDice: [], advantageApplied: 0, extra: 0, modifier: 1, total: 12, difficulty: 15, withHope: false, crit: false, success: false, outcome: 'failFear' }
const context = (patch: Partial<DemigodBurdenContext> = {}): DemigodBurdenContext => ({ id: 'r', actorId: 'p', rollStamp: 123, roll: result, applied: true, demigodAtRoll: true, ...patch })
const owner = (): PC => useStore.getState().pcs[0]
const patchOwner = (patch: Partial<PC>) => useStore.setState({ pcs: [{ ...owner(), ...patch }, ...useStore.getState().pcs.slice(1)] })

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({
    pcs: [{ ...newPc(), id: 'p', name: 'Semidio inventato', hope: 2, hpMax: 6, hpMarked: 1, stressMax: 6, stressMarked: 2, hf: { transformation: 'demigod' } }, { ...newPc(), id: 'other', name: 'Alleato inventato' }],
    fear: 2, log: [],
    lastRoll: { who: 'Semidio inventato', total: result.total, hope: result.hope, fear: result.fear, kind: 'fear', label: 'con Paura', reaction: false, ts: 123 },
  })
})

it.each(['stress', 'fear'] as const)('la scelta %s applica una sola conseguenza anche riusando il contesto originale', (choice) => {
  const original = context(), before = useStore.getState(), other = before.pcs[1]
  expect(resolveDemigodBurden(original, choice, true).roll).toEqual(result)
  expect(owner()).toMatchObject({ hope: 2, hpMarked: 1, stressMarked: choice === 'stress' ? 3 : 2 })
  expect(useStore.getState().fear).toBe(choice === 'fear' ? 3 : 2)
  expect(useStore.getState().pcs[1]).toBe(other)
  expect(useStore.getState().lastRoll).toEqual({ ...before.lastRoll, label: 'Fallimento con Paura' })
  expect(demigodBurdenUsed(owner(), original.id)).toBe(true)
  const resolved = useStore.getState()
  expect(resolveDemigodBurden(original, choice, true).problem).toContain('già')
  expect(resolveDemigodBurden(original, choice === 'stress' ? 'fear' : 'stress', true).problem).toContain('già')
  expect(useStore.getState()).toBe(resolved)
})

it('il riferimento viene consumato prima della conseguenza anche in caso di rientro', () => {
  let replay: ReturnType<typeof resolveDemigodBurden> | undefined
  const unsubscribe = useStore.subscribe((state, previous) => {
    if (demigodBurdenUsed(state.pcs[0], 'r') && !demigodBurdenUsed(previous.pcs[0], 'r')) replay = resolveDemigodBurden(context(), 'fear', true)
  })
  try {
    expect(resolveDemigodBurden(context(), 'stress', true).problem).toBeUndefined()
    expect(replay?.problem).toBeTruthy()
    expect(owner().stressMarked).toBe(3)
    expect(useStore.getState().fear).toBe(2)
  } finally { unsubscribe() }
})

it.each([false, true])('azioni e reazioni usano lo stesso fallimento confermato (reazione %s)', (reaction) => {
  useStore.setState({ lastRoll: { ...useStore.getState().lastRoll!, reaction } })
  const withoutDifficulty = { ...result, difficulty: undefined, success: undefined, outcome: undefined, withHope: true }
  const original = context({ roll: withoutDifficulty }), before = useStore.getState()
  expect(resolveDemigodBurden(original, 'fear', false).problem).toContain('Conferma')
  expect(useStore.getState()).toBe(before)
  expect(resolveDemigodBurden(original, 'fear', true).roll).toEqual({ ...withoutDifficulty, success: false, outcome: 'failHope' })
  expect(useStore.getState().lastRoll).toEqual({ ...before.lastRoll, label: 'Fallimento con Speranza' })
  expect(owner().hope).toBe(2)
})

it.each([
  { applied: false },
  { demigodAtRoll: false },
  { id: '' },
  { roll: { ...result, success: true } },
  { roll: { ...result, crit: true } },
] satisfies Partial<DemigodBurdenContext>[])('anteprima, sorgente assente, successo e critico non producono conseguenze: %j', (patch) => {
  const before = useStore.getState()
  expect(resolveDemigodBurden(context(patch), 'stress', true).problem).toBeTruthy()
  expect(useStore.getState()).toBe(before)
})

it('anche un fallimento noto richiede la conferma e una scelta valida', () => {
  const before = useStore.getState()
  expect(resolveDemigodBurden(context(), 'fear', false).problem).toContain('Conferma')
  expect(resolveDemigodBurden(context(), 'other' as 'fear', true).problem).toContain('Scegli')
  expect(useStore.getState()).toBe(before)
})

it('Stress pieno usa la conseguenza comune di un PF senza Paura aggiuntiva', () => {
  patchOwner({ stressMarked: 6 })
  expect(resolveDemigodBurden(context(), 'stress', true).problem).toBeUndefined()
  expect(owner()).toMatchObject({ stressMarked: 6, hpMarked: 2, hope: 2 })
  expect(useStore.getState().fear).toBe(2)
  expect(useStore.getState().log).toHaveLength(1)
  expect(useStore.getState().log[0].text).toContain('Stress pieno: segna 1 PF')
})

it('la Paura rispetta il tetto anche quando il GM è già al massimo', () => {
  useStore.setState({ fear: 12 })
  expect(resolveDemigodBurden(context(), 'fear', true).problem).toBeUndefined()
  expect(useStore.getState().fear).toBe(12)
  expect(demigodBurdenUsed(owner(), 'r')).toBe(true)
  expect(owner().stressMarked).toBe(2)
})

it.each(['stressMarked', 'stressMax', 'hpMarked', 'hpMax'] as const)('traccia %s non valida non consuma il riferimento', (field) => {
  for (const value of [NaN, Infinity, -1, 1.5]) {
    const original = owner()
    patchOwner({ [field]: value })
    const before = useStore.getState()
    expect(resolveDemigodBurden(context(), 'stress', true).problem).toContain('non validi')
    expect(useStore.getState()).toBe(before)
    patchOwner(original)
  }
})

it.each([-1, 13, NaN, Infinity, 1.5])('Paura non valida %s non consuma il riferimento', (fear) => {
  useStore.setState({ fear })
  const before = useStore.getState()
  expect(resolveDemigodBurden(context(), 'fear', true).problem).toContain('Paura non valida')
  expect(useStore.getState()).toBe(before)
})

it('tracce sopra il massimo, attore assente o trasformazione cambiata non producono effetti', () => {
  const original = owner()
  for (const patch of [{ stressMarked: 7 }, { hpMarked: 7 }, { hf: { transformation: 'ghost' as const } }]) {
    patchOwner(patch)
    const before = useStore.getState()
    expect(resolveDemigodBurden(context(), 'stress', true).problem).toBeTruthy()
    expect(useStore.getState()).toBe(before)
    patchOwner(original)
  }
  const before = useStore.getState()
  expect(resolveDemigodBurden(context({ actorId: 'missing' }), 'fear', true).problem).toBeTruthy()
  expect(useStore.getState()).toBe(before)
})

it('attore fuori gruppo e tiro obsoleto non cambiano lo stato', () => {
  const state = useStore.getState()
  useStore.setState({ campaign: { ...state.campaign, adventures: [{ adventureId: 'a', title: 'Avventura inventata', status: 'active', currentSceneId: null, playedSceneIds: [], sceneNotes: {}, adversaryIds: [], environmentIds: [], shareable: false, pcIds: ['other'] }] } })
  const outside = useStore.getState()
  expect(resolveDemigodBurden(context(), 'fear', true).problem).toBeTruthy()
  expect(useStore.getState()).toBe(outside)
  useStore.setState({ campaign: state.campaign })
  const before = useStore.getState()
  expect(resolveDemigodBurden(context({ rollStamp: 122 }), 'stress', true).problem).toContain('ultimo tiro')
  expect(useStore.getState()).toBe(before)
  useStore.setState({ lastRoll: null })
  const absent = useStore.getState()
  expect(resolveDemigodBurden(context(), 'fear', true).problem).toContain('ultimo tiro')
  expect(useStore.getState()).toBe(absent)
})

it('mantiene solo l’ultimo riferimento senza perdere altri effetti e scade all’azione', () => {
  const independent = { id: 'independent', name: 'Prova inventata', source: 'GM', expires: 'manual' as const, conditions: [] }
  patchOwner({ effects: [independent, { ...independent, id: 'hf:demigod-burden:old' }] })
  expect(resolveDemigodBurden(context(), 'stress', true).problem).toBeUndefined()
  expect(owner().effects).toContainEqual(independent)
  expect(owner().effects?.filter((e) => e.id.startsWith('hf:demigod-burden:'))).toHaveLength(1)
  expect(demigodBurdenUsed(owner(), 'old')).toBe(false)
  expect(applyPcEvent(owner(), 'action').effects).toEqual([independent])
})

it.each(['fear', 'log', 'pcs', 'lastRoll'] as const)('il salvataggio concorrente di %s blocca le scritture senza sovrascriverlo', (field) => {
  const before = useStore.getState(), key = `daggerheart-gm-helper:${field}`
  const raw = JSON.stringify(field === 'fear' ? 3 : field === 'log' ? [{ id: 'elsewhere', ts: 1, kind: 'note', text: 'Nota inventata' }] : field === 'pcs' ? [{ ...owner(), stressMarked: 4 }] : { ...before.lastRoll, ts: 456 })
  localStorage.setItem(key, raw)
  expect(resolveDemigodBurden(context(), 'stress', true).problem).toContain('Tavolo modificato')
  expect(useStore.getState()).toBe(before)
  expect(localStorage.getItem(key)).toBe(raw)
})
