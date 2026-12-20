import { beforeEach, describe, expect, it } from 'vitest'
import type { Combat } from '../types.ts'
import { blankAdversary } from '../store/factories.ts'
import { useStore } from '../store/useStore.ts'
import { colossusDefeated, colossusProblem, reconcileColossi, type ColossusCombat } from './colossusCombat.ts'
import { resolveAdversaryAction } from './adversaryActions.ts'
import { prepareCooperation, settleCooperation, type CooperationRequest } from './cooperation.ts'
import { newPc } from '../store/core.ts'

const group = (patch: Partial<ColossusCombat> = {}): ColossusCombat => ({ id: 'g', name: 'Colosso inventato', segmentIds: ['a', 'b', 'c'], major: 10, severe: 20, stress: 6, stressMarked: 0, brokenIds: [], fatalIds: [], cohesion: {}, ...patch })
const combat = (patch: Partial<ColossusCombat> = {}): Combat => ({ id: 'fight', name: 'Scontro inventato', environment: null, startedAt: 0, colossi: [group(patch)], adversaries: ['a', 'b', 'c'].map((id) => ({ id, label: `Segmento ${id}`, template: { ...blankAdversary(), id: `t-${id}`, name: `Segmento ${id}`, type: 'Solo', hp: 3, stress: 6, major: 10, severe: 20 }, hpMarked: 0, stressMarked: 0, conditions: [], tokens: 0, defeated: false, acted: false, notes: '' })) })
const hp = (c: Combat, id: string, n = 3) => ({ ...c, adversaries: c.adversaries.map((a) => a.id === id ? { ...a, hpMarked: n, defeated: n >= 3 } : a) })

describe('Colosso esplicito dello scontro', () => {
  it('non riconosce automaticamente nomi o testi e conserva gli scontri ordinari', () => {
    const c = { ...combat(), colossi: undefined }; expect(reconcileColossi(null, c)).toBe(c)
    expect(colossusProblem(c, group({ segmentIds: ['a'] }))).toContain('2 a 30')
  })
  it('Stress di un segmento condiviso, anche nei risultati puri delle azioni', () => {
    const before = combat(), r = resolveAdversaryAction(before, 5, 'a', { mode: 'action', stress: 2 })
    expect(r.problem).toBeUndefined(); expect(r.combat?.adversaries.map((a) => a.stressMarked)).toEqual([2, 2, 2])
    expect(r.combat?.colossi?.[0].stressMarked).toBe(2)
    expect(reconcileColossi(before, r.combat!).adversaries.map((a) => a.stressMarked)).toEqual([2, 2, 2])
    expect(resolveAdversaryAction(r.combat!, 5, 'b', { mode: 'reaction', stress: 5 }).problem).toContain('insufficiente')
  })
  it('Spezzato blocca azioni e reazioni, conservando PF e passivi', () => {
    const c = combat({ brokenIds: ['a'] })
    for (const mode of ['action', 'reaction'] as const) expect(resolveAdversaryAction(c, 5, 'a', { mode, stress: 1 }).problem).toContain('Spezzato')
    expect(resolveAdversaryAction(c, 5, 'a', { mode: 'spotlight' }).problem).toBeUndefined()
    expect(resolveAdversaryAction(c, 5, 'a', { mode: 'passive', featureName: 'Passivo inventato' }).problem).toBeUndefined()
    expect(c.adversaries[0].hpMarked).toBe(0)
  })
  it('Fatale distrutto sconfigge il gruppo senza distruggere gli altri segmenti', () => {
    const c = combat({ fatalIds: ['a'] }), after = reconcileColossi(c, hp(c, 'a'))
    expect(after.adversaries.every((a) => a.defeated)).toBe(true); expect(after.adversaries.map((a) => a.hpMarked)).toEqual([3, 0, 0])
    const reloaded = reconcileColossi(null, JSON.parse(JSON.stringify(after)))
    expect(reloaded.adversaries.map((a) => a.hpMarked)).toEqual([3, 0, 0]); expect(colossusDefeated(reloaded, reloaded.colossi![0])).toBe(true)
  })
  it('Coesione richiede tutti i suoi segmenti; senza alternative servono tutti i segmenti', () => {
    const c = combat({ cohesion: { A: ['a', 'b'] } }), first = reconcileColossi(c, hp(c, 'a')), second = reconcileColossi(first, hp(first, 'b'))
    expect(first.adversaries[2].defeated).toBe(false); expect(second.adversaries.every((a) => a.defeated)).toBe(true)
    const ordinary = combat(), two = reconcileColossi(ordinary, hp(hp(ordinary, 'a'), 'b'))
    expect(two.adversaries[2].defeated).toBe(false); expect(reconcileColossi(two, hp(two, 'c')).adversaries.every((a) => a.defeated)).toBe(true)
  })
  it('rimuovere PF da Fatale riapre il gruppo coerentemente', () => {
    const c = combat({ fatalIds: ['a'] }), dead = reconcileColossi(c, hp(c, 'a')), restored = reconcileColossi(dead, hp(dead, 'a', 2))
    expect(restored.adversaries.every((a) => !a.defeated)).toBe(true)
  })
  it('rifiuta membri mancanti, duplicati o legati ad altri gruppi', () => {
    const c = combat()
    expect(colossusProblem(c, group({ segmentIds: ['a', 'missing'] }))).toBeTruthy()
    expect(colossusProblem(c, group({ segmentIds: ['a', 'a'] }))).toBeTruthy()
    expect(colossusProblem({ ...c, colossi: [group({ id: 'other' })] }, group())).toContain('altro colosso')
    expect(colossusProblem(c, group({ cohesion: { A: ['a'] } }))).toContain('due segmenti')
    expect(colossusProblem({ ...c, colossi: [group(), group()] }, group())).toContain('duplicato')
    expect(colossusProblem(hp(c, 'a', 4), group())).toContain('validi')
  })
  it('Combinato illimitato contro un colosso, con costo normale e uso precedente conservato', () => {
    const p = { ...newPc(), id: 'p', hope: 6, resources: [{ id: 'core:tag-team', name: 'Tiro Combinato', source: 'core', max: 1, current: 0, refresh: 'session' as const }] }, q = { ...p, id: 'q' }
    const request: CooperationRequest = { mode: 'tag', confirmed: true, difficulty: 5, actors: ['p', 'q'].map((id) => ({ id, trait: 'agility', modifier: 0, advantage: 0, disadvantage: 0, classAdvantage: false, table: { hope: 8, fear: 3 } })) }
    const c = combat()
    expect(prepareCooperation([p, q], request, () => 0).problem).toContain('esaurito')
    const draft = prepareCooperation([p, q], request, () => 0, undefined, c).draft!
    expect(draft).toBeDefined(); expect(draft.pcs[0].hope).toBe(3); expect(draft.pcs[0].resources?.[0].current).toBe(0)
    expect(settleCooperation(draft, [p, q], 0, () => 0, {}, undefined, { ...c, colossi: [] }).problem).toContain('scontro')
    const paid = settleCooperation(draft, [p, q], 0, () => 0, {}, undefined, c).pcs!
    expect(prepareCooperation(paid, request, () => 0, undefined, c).draft?.pcs[0].hope).toBe(1)
  })
})

describe('invariante delle scritture dello store', () => {
  beforeEach(() => useStore.getState().resetAll())
  it('slice e scrittura diretta mantengono Stress e soglie senza doppio pagamento', () => {
    useStore.setState({ combat: combat() })
    useStore.getState().updateInstance('a', { stressMarked: 2 })
    expect(useStore.getState().combat!.adversaries.map((a) => a.stressMarked)).toEqual([2, 2, 2])
    const s = useStore.getState(), paid = resolveAdversaryAction(s.combat!, 5, 'b', { mode: 'reaction', stress: 1 })
    useStore.setState({ combat: paid.combat! })
    expect(useStore.getState().combat!.adversaries.map((a) => a.stressMarked)).toEqual([3, 3, 3])
  })
  it('anche una scrittura funzionale applica Fatale nella stessa notifica', () => {
    useStore.setState({ combat: combat({ fatalIds: ['a'] }) }); const seen: Combat[] = []
    const stop = useStore.subscribe((s, old) => { if (s.combat !== old.combat && s.combat) seen.push(s.combat) })
    useStore.setState((s) => ({ combat: hp(s.combat!, 'a') })); stop()
    expect(seen).toHaveLength(1); expect(seen[0].adversaries.every((a) => a.defeated)).toBe(true)
  })
  it('backup e ripristino conservano il gruppo sconfitto senza distruggere altri segmenti', () => {
    useStore.setState({ combat: combat({ fatalIds: ['a'] }) }); useStore.getState().updateInstance('a', { hpMarked: 3, defeated: true })
    const before = useStore.getState().combat, saved = JSON.parse(JSON.stringify(useStore.getState().exportBackup()))
    useStore.getState().resetAll(); useStore.getState().importBackup(saved)
    expect(useStore.getState().combat).toEqual(before)
    expect(useStore.getState().combat!.adversaries.map((a) => a.hpMarked)).toEqual([3, 0, 0])
  })
})
