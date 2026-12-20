import { describe, expect, it, vi } from 'vitest'
import type { PC, PcDomainCard } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyDowntimeMoves, targetsAlly, type DowntimeMove, type RestType } from './downtime.ts'

const card = (id = 'a'): PcDomainCard => ({ id, card: { id: `definition-${id}`, name: 'Tecnica originale inventata', domain: 'Lama', level: 1, type: 'Ability', recallCost: 2, text: 'Contenuto originale sintetico.', source: 'custom' }, inLoadout: id === 'a', exhausted: true, tokens: 3, usage: { max: 2, used: 1, refresh: 'session', hopeCost: 1, stressCost: 0, armorCost: 0 }, ...(id === 'retired' ? { permanentVault: true } : {}) })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'r', name: 'Ricucito inventato', hpMarked: 4, stressMarked: 3, armorMarked: 1, hope: 2, hf: { transformation: 'reanimated', favor: 3 }, reanimatedLoadoutMax: 1, domainCards: [card(), card('reserve'), card('retired')], ...patch })
const recover = (patch: Partial<DowntimeMove> = {}): DowntimeMove => ({ key: 'reanimatedLoadout', ...patch })

describe('recupero della dotazione come mossa di Interludio', () => {
  it.each(['short', 'long'] as const)('due mosse nello stesso riposo %s aumentano la capacità da uno a tre senza altri recuperi', (type) => {
    const pc = hero(), absent = hero({ id: 'outside' }), before = structuredClone([pc, absent]), rng = vi.fn(() => 0)
    const result = applyDowntimeMoves([pc, absent], ['r'], { r: [recover(), recover()] }, type, {}, rng)
    expect(result.problem).toBeUndefined()
    expect(result.pcs?.[0]).toEqual({ ...pc, reanimatedLoadoutMax: 3 })
    expect(result.pcs?.[0].domainCards).toBe(pc.domainCards)
    expect(result.pcs?.[0].hf).toBe(pc.hf)
    expect(result.pcs?.[0].items).toBe(pc.items)
    expect(result.pcs?.[0].resources).toBe(pc.resources)
    expect(result.pcs?.[1]).toBe(absent)
    expect(result.notes).toHaveLength(2)
    expect(rng).not.toHaveBeenCalled(); expect([pc, absent]).toEqual(before)
  })

  it('il ramo lungo usato dal montaggio esteso conserva gli altri benefici del riposo', () => {
    const pc = hero({ unconscious: true })
    const result = applyDowntimeMoves([pc], ['r'], { r: [recover(), { key: 'stress' }] }, 'long')
    expect(result.pcs?.[0]).toMatchObject({ reanimatedLoadoutMax: 2, hpMarked: 4, stressMarked: 0, armorMarked: 1, unconscious: false })
    expect(result.notes.some((note) => note.includes('riprende i sensi'))).toBe(true)
  })

  it('può recuperare una capacità ulteriore nei riposi successivi fino a cinque', () => {
    const pc = hero()
    const first = applyDowntimeMoves([pc], ['r'], { r: [recover(), recover()] }, 'short').pcs!
    const second = applyDowntimeMoves(first, ['r'], { r: [recover(), recover()] }, 'long').pcs!
    expect(second[0].reanimatedLoadoutMax).toBe(5)
    expect(second[0].domainCards).toBe(pc.domainCards)
  })

  it('il limite dei due slot normali continua a valere, mentre una deroga permette tre recuperi reali', () => {
    const pc = hero(), rng = vi.fn(() => 0), choices = { r: [recover(), recover(), recover()] }
    expect(applyDowntimeMoves([pc], ['r'], choices, 'short', {}, rng).problem).toContain('troppe mosse')
    expect(applyDowntimeMoves([pc], ['r'], choices, 'long', { r: { count: 1, source: 'Deroga di prova' } }, rng).pcs?.[0].reanimatedLoadoutMax).toBe(4)
    expect(rng).not.toHaveBeenCalled()
  })

  it.each(['short', 'long'] as const)('capacità quattro con due mosse annulla anche scelte precedenti nel riposo %s', (type) => {
    const healer = hero({ id: 'h', hf: undefined, reanimatedLoadoutMax: undefined }), pc = hero({ reanimatedLoadoutMax: 4 }), party = [healer, pc], before = structuredClone(party), rng = vi.fn(() => 0)
    const result = applyDowntimeMoves(party, ['h', 'r'], { h: [{ key: 'wounds' }, { key: 'prepare' }], r: [recover(), recover()] }, type, {}, rng)
    expect(result.problem).toContain('più mosse')
    expect(result.pcs).toBeUndefined(); expect(result.notes).toEqual([])
    expect(rng).not.toHaveBeenCalled(); expect(party).toEqual(before)
  })

  it('la mossa è personale e non usa resti o la capacità dell’alleato', () => {
    const pc = hero(), ally = hero({ id: 'ally', reanimatedLoadoutMax: 4 }), rng = vi.fn(() => 0)
    expect(targetsAlly('reanimatedLoadout')).toBe(false)
    const invalid = applyDowntimeMoves([pc, ally], ['r', 'ally'], { r: [recover({ targetId: 'ally' })] }, 'short', {}, rng)
    expect(invalid.pcs).toBeUndefined(); expect(invalid.problem).toContain('Solo curare PF')
    const result = applyDowntimeMoves([pc, ally], ['r'], { r: [recover({ targetId: 'r' })] }, 'short', {}, rng)
    expect(result.pcs?.[0]).toMatchObject({ reanimatedLoadoutMax: 2, hpMarked: 4 })
    expect(result.pcs?.[1]).toBe(ally)
    expect(rng).not.toHaveBeenCalled()
  })

  it('recupera passivamente anche da incosciente o pietrificato, senza permettere azioni attive', () => {
    const pc = hero({ unconscious: true, hf: { transformation: 'reanimated', curse: 'petrified' } })
    expect(applyDowntimeMoves([pc], ['r'], { r: [recover()] }, 'short').pcs?.[0]).toMatchObject({ reanimatedLoadoutMax: 2, unconscious: true, hpMarked: 4, hf: { curse: 'petrified' } })
    expect(applyDowntimeMoves([pc], ['r'], { r: [recover(), { key: 'project' }] }, 'long').pcs).toBeUndefined()
  })

  it.each([
    { dead: true }, { hf: undefined }, { hf: { transformation: 'vampire' } },
    { reanimatedLoadoutMax: undefined }, { reanimatedLoadoutMax: 5 },
    { reanimatedLoadoutMax: null }, { reanimatedLoadoutMax: 0 }, { reanimatedLoadoutMax: 6 }, { reanimatedLoadoutMax: 1.5 }, { reanimatedLoadoutMax: NaN },
    { domainCards: [card(), card()] }, { domainCards: null }, { domainCards: [card(), { ...card('b'), inLoadout: true }] },
  ] as unknown as Partial<PC>[])('dati inammissibili bloccano l’intero gruppo prima dei dadi: %o', (patch) => {
    const healer = hero({ id: 'h', hf: undefined, reanimatedLoadoutMax: undefined }), pc = hero(patch), party = [healer, pc], before = structuredClone(party), rng = vi.fn(() => 0)
    const result = applyDowntimeMoves(party, ['h', 'r'], { h: [{ key: 'wounds' }], r: [recover()] }, 'short', {}, rng)
    expect(result.pcs).toBeUndefined(); expect(result.problem).toBeTruthy(); expect(result.notes).toEqual([])
    expect(rng).not.toHaveBeenCalled(); expect(party).toEqual(before)
  })

  it.each(['short', 'long'] as RestType[])('una cura confermata e il recupero della capacità si sommano nel riposo %s in entrambi gli ordini', (type) => {
    for (const moves of [[{ key: 'wounds', tableValue: 1 }, recover()], [recover(), { key: 'wounds', tableValue: 1 }]] as DowntimeMove[][]) {
      const pc = hero(), rng = vi.fn(() => 0)
      const result = applyDowntimeMoves([pc], ['r'], { r: moves }, type, {}, rng, { r: true })
      expect(result.pcs?.[0]).toMatchObject({ reanimatedLoadoutMax: 2, hpMarked: type === 'long' ? 0 : 2, stressMarked: 3 })
      expect(rng).not.toHaveBeenCalled()
    }
  })

  it('il recupero di capacità non consente una cura PF senza i resti confermati', () => {
    const pc = hero(), rng = vi.fn(() => 0)
    const result = applyDowntimeMoves([pc], ['r'], { r: [recover(), { key: 'wounds' }] }, 'short', {}, rng)
    expect(result.pcs).toBeUndefined(); expect(result.problem).toContain('resti')
    expect(rng).not.toHaveBeenCalled(); expect(pc.reanimatedLoadoutMax).toBe(1)
  })
})
