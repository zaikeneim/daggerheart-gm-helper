import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { applyDowntimeMoves } from './downtime.ts'
import { prepareUmbraRolls, settleUmbraRolls, umbraRestAvailable } from './umbraRest.ts'

const hero = (id = 'p') => ({ ...newPc(), id, name: `Sentinella ${id}`, hpMarked: 3, stressMarked: 3, hope: 2 })

describe('Veglia e Oscurità in Agguato', () => {
  it('Veglia occupa una mossa senza curare o assegnare premi ordinari', () => {
    const pc = hero(), rng = vi.fn(() => 0.5)
    const r = applyDowntimeMoves([pc], ['p'], { p: [{ key: 'watch' }, { key: 'stress', tableValue: 1 }] }, 'short', {}, rng, {}, [], true)
    expect(r.problem).toBeUndefined(); expect(r.pcs?.[0]).toMatchObject({ hpMarked: 3, stressMarked: 1, hope: 2 })
    expect(r.notes[0]).toContain('Veglia'); expect(rng).not.toHaveBeenCalled()
  })
  it('rifiuta Veglia fuori modello, da morti o incoscienti e oltre le mosse disponibili', () => {
    const pc = hero(), choices = { p: [{ key: 'watch' as const }] }, rng = vi.fn()
    expect(applyDowntimeMoves([pc], ['p'], choices, 'short', {}, rng).pcs).toBeUndefined()
    for (const patch of [{ dead: true }, { unconscious: true }]) expect(applyDowntimeMoves([{ ...pc, ...patch }], ['p'], choices, 'short', {}, rng, {}, [], true).pcs).toBeUndefined()
    expect(applyDowntimeMoves([pc], ['p'], { p: [...choices.p, ...choices.p, ...choices.p] }, 'short', {}, rng, {}, [], true).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('riconosce soltanto i modelli Umbra noti, inclusa l’importazione italiana', () => {
    const state = emptyCampaign()
    expect(umbraRestAvailable(state)).toBe(false)
    for (const id of ['the-age-of-umbra', 'imp-frame-l-era-di-umbra', 'imp~core~frame-the-age-of-umbra']) expect(umbraRestAvailable({ ...state, frame: { id } as NonNullable<typeof state.frame> })).toBe(true)
    expect(umbraRestAvailable({ ...state, frame: { id: 'other' } as NonNullable<typeof state.frame> })).toBe(false)
  })
  it('valida tutti i dadi prima del RNG e non ammette sentinelle estranee, duplicate o mancanti', () => {
    const pc = hero(), rng = vi.fn(() => 0.5)
    for (const gm of [0, 13, 1.5, NaN]) expect(prepareUmbraRolls([pc], ['p'], gm, { p: { sides: 12 } }, rng).rolls).toBeUndefined()
    for (const value of [0, 13, 2.5, NaN]) expect(prepareUmbraRolls([pc], ['p'], undefined, { p: { sides: 12, value } }, rng).rolls).toBeUndefined()
    expect(prepareUmbraRolls([pc], ['q'], undefined, { q: { sides: 12 } }, rng).rolls).toBeUndefined()
    expect(prepareUmbraRolls([pc], ['p', 'p'], undefined, { p: { sides: 12 } }, rng).rolls).toBeUndefined()
    expect(prepareUmbraRolls([pc], ['p'], undefined, {}, rng).rolls).toBeUndefined()
    expect(prepareUmbraRolls([pc], [], undefined, { p: { sides: 12 } }, rng).rolls).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('tira una volta il GM e ciascun giocatore, mentre i valori fisici non vengono ritirati', () => {
    const pcs = [hero(), hero('q')], before = structuredClone(pcs), rng = vi.fn(() => 0.5)
    const rolled = prepareUmbraRolls(pcs, ['p', 'q'], undefined, { p: { sides: 12 }, q: { sides: 12, value: 10 } }, rng).rolls!
    expect(rolled.gm).toBe(7); expect(rolled.watchers.map((w) => w.value)).toEqual([7, 10]); expect(rng).toHaveBeenCalledTimes(2)
    expect(pcs).toEqual(before)
    for (const replace of [true, false, true]) expect(settleUmbraRolls(rolled, replace).outcome).toBeDefined()
    expect(rng).toHaveBeenCalledTimes(2)
  })
  it('sostituire è facoltativo e più Veglie usano il massimo senza somma', () => {
    const rolls = prepareUmbraRolls([hero(), hero('q')], ['p', 'q'], 12, { p: { sides: 12, value: 4 }, q: { sides: 12, value: 7 } }).rolls!
    expect(settleUmbraRolls(rolls, false).outcome).toMatchObject({ fear: 0, hope: true })
    expect(settleUmbraRolls(rolls, true).outcome).toMatchObject({ fear: 1, hope: false })
    expect(settleUmbraRolls(rolls, true).outcome?.note).toContain('sostituito con 7')
  })
  it.each([[1, 0, false], [2, 0, false], [3, 2, false], [5, 2, false], [6, 1, false], [9, 1, false], [10, 0, false], [11, 0, false], [12, 0, true]] as const)('esito %i: Paura %i e presagio %s', (gm, fear, hope) => {
    const r = settleUmbraRolls({ gm, watchers: [] }, false)
    expect(r.outcome).toMatchObject({ fear, hope })
    if (gm <= 2) expect(r.outcome?.note).toContain('conflitto')
  })
  it('il d20 richiede Raccogliere la Sfida ancora disponibile dopo i recuperi', () => {
    const pc = { ...hero(), classId: 'warrior' as const, subclass: 'Chiamata del Coraggio', subclassStage: 'specialization' as const, hpMarked: 4, hpMax: 6 }
    expect(prepareUmbraRolls([pc], ['p'], 2, { p: { sides: 20, value: 19 } }).rolls).toBeDefined()
    expect(prepareUmbraRolls([{ ...pc, hpMarked: 0 }], ['p'], 2, { p: { sides: 20, value: 19 } }).rolls).toBeUndefined()
  })
  it('non inventa una riga per risultati oltre 12: accordo esplicito o dado GM', () => {
    const rolls = { gm: 3, watchers: [{ id: 'p', name: 'Sentinella', sides: 20 as const, value: 19 }] }
    expect(settleUmbraRolls(rolls, true).outcome).toBeUndefined()
    expect(settleUmbraRolls(rolls, true, 12).outcome).toMatchObject({ fear: 0, hope: true })
    expect(settleUmbraRolls(rolls, true, 12).outcome?.note).toContain('esito concordato 12')
    expect(settleUmbraRolls(rolls, false).outcome).toMatchObject({ fear: 2, hope: false })
    expect(settleUmbraRolls({ gm: 1, watchers: [] }, true).outcome).toBeUndefined()
  })
})
