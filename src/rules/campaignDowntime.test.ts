import { describe, expect, it, vi } from 'vitest'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { applyDowntimeMoves, type DowntimeMove } from './downtime.ts'
import { emptyMotherboard, emptyMotherboardPc } from './motherboard.ts'
import { prepareHuntRest, settleHuntRest } from './campaignRest.ts'
import type { Campaign, CampaignTracker } from '../types.ts'

const pc = () => ({ ...newPc(), id: 'p', name: 'PG inventato', hpMarked: 3, stressMarked: 3 })
const board = () => ({ ...emptyMotherboard(), enabled: true, designs: [{ id: 'd', name: 'Progetto inventato', tier: 1 as const, cost: { coil: 2 }, relics: 0, note: '' }], pcs: { p: { ...emptyMotherboardPc(), scrap: { coil: 4 } } } })
const craft: DowntimeMove = { key: 'craft', designId: 'd' }

describe('Scheda Madre nel budget di interludio', () => {
  it('senza Reticolo blocca prima delle cure, dei materiali e degli identificatori', () => {
    const rng = vi.fn(() => 0), makeId = vi.fn(() => 'u'), state = board(), before = structuredClone(state)
    const r = applyDowntimeMoves([pc()], ['p'], { p: [{ key: 'wounds' }, craft] }, 'short', {}, rng, {}, [], false, { state, lattice: {}, makeId })
    expect(r.problem).toContain('Reticolo'); expect(rng).not.toHaveBeenCalled(); expect(makeId).not.toHaveBeenCalled(); expect(state).toEqual(before)
  })
  it('crea due progetti come due mosse, spende esattamente i materiali', () => {
    const r = applyDowntimeMoves([pc()], ['p'], { p: [craft, craft] }, 'long', {}, () => 0, {}, [], false, { state: board(), lattice: { p: true }, makeId: vi.fn().mockReturnValueOnce('u1').mockReturnValueOnce('u2') })
    expect(r.problem).toBeUndefined(); expect(r.motherboard?.pcs.p.scrap.coil).toBe(0)
    expect(r.motherboard?.pcs.p.upgrades.map((u) => u.id)).toEqual(['u1', 'u2']); expect(r.pcs?.[0].hpMarked).toBe(3)
  })
  it('un costo successivo non pagabile rifiuta tutte le mosse prima dei dadi', () => {
    const state = board(); state.pcs.p.scrap.coil = 2
    const rng = vi.fn(() => 0), makeId = vi.fn(() => 'u')
    const r = applyDowntimeMoves([pc()], ['p'], { p: [{ key: 'wounds' }, craft, craft] }, 'short', { p: { count: 1, source: 'Privilegio inventato' } }, rng, {}, [], false, { state, lattice: { p: true }, makeId })
    expect(r.problem).toContain('Mancano'); expect(rng).not.toHaveBeenCalled(); expect(makeId).not.toHaveBeenCalled(); expect(state.pcs.p.scrap.coil).toBe(2)
  })
  it('controlla anche le scelte successive alla creazione prima dei dadi', () => {
    const rng = vi.fn(() => 0), makeId = vi.fn(() => 'u')
    const r = applyDowntimeMoves([pc()], ['p'], { p: [craft, { key: 'wounds', tableValue: 8 }] }, 'short', {}, rng, {}, [], false, { state: board(), lattice: { p: true }, makeId })
    expect(r.problem).toContain('d4'); expect(rng).not.toHaveBeenCalled(); expect(makeId).not.toHaveBeenCalled()
  })
  it('nessuna mossa non richiede accesso e non modifica i materiali', () => {
    const r = applyDowntimeMoves([pc()], ['p'], { p: [{ key: 'none' }, { key: 'none' }] }, 'short', {}, () => 0, {}, [], false, { state: board(), lattice: {} })
    expect(r.problem).toBeUndefined(); expect(r.motherboard).toBeUndefined()
  })
  it('non offre creazione senza modulo, né oltre il budget', () => {
    expect(applyDowntimeMoves([pc()], ['p'], { p: [craft] }, 'long').problem).toContain('non disponibile')
    expect(applyDowntimeMoves([pc()], ['p'], { p: [craft, craft, craft] }, 'long', {}, () => 0, {}, [], false, { state: board(), lattice: { p: true } }).problem).toContain('troppe mosse')
  })
  it('costi importati negativi o scorte non numeriche bloccano prima dei dadi', () => {
    for (const bad of ['cost', 'stock']) {
      const state = board(), rng = vi.fn(() => 0)
      if (bad === 'cost') state.designs[0].cost.coil = -1
      else state.pcs.p.scrap.coil = NaN
      const r = applyDowntimeMoves([pc()], ['p'], { p: [craft, { key: 'wounds' }] }, 'short', {}, rng, {}, [], false, { state, lattice: { p: true } })
      expect(r.problem).toContain('non valid'); expect(rng).not.toHaveBeenCalled()
    }
  })
})

const tracker = (name: string, value: number, max: number): CampaignTracker => ({ id: name, name, value, min: name === 'Potere di Kudamat' ? 0 : 1, max, perPc: false, pcValues: {}, note: '', sessionReset: 'none' })
const hunt = (value = 1): Campaign => ({ ...emptyCampaign(), colossus: { phase: 'hunt', felled: 0 }, trackers: [tracker('Potere di Kudamat', 90, 100), tracker('Indicatore di Accumulo', value, 4)] })
describe('Accumulo nel riposo', () => {
  it('breve e lungo segnano una e due caselle, senza cambiare il Potere', () => {
    for (const [kind, value] of [['short', 2], ['long', 3]] as const) {
      const r = settleHuntRest(prepareHuntRest(hunt(), kind).plan!)
      expect(r.trackers.map((t) => t.value)).toEqual([90, value])
    }
  })
  it('saturazione: convalida prima, poi massimo dei d12 e reset a 1', () => {
    const c = hunt(3), before = structuredClone(c), rng = vi.fn(() => 0)
    expect(prepareHuntRest(c, 'short', [3, 9]).problem).toContain('4 risultati')
    const plan = prepareHuntRest(c, 'short', [3, 9, 2, 5]).plan!
    expect(plan.dice).toBe(4); expect(c).toEqual(before)
    expect(settleHuntRest(plan, rng).trackers.map((t) => t.value)).toEqual([99, 1]); expect(rng).not.toHaveBeenCalled()
  })
  it('dadi dell’app solo nella conferma e Potere limitato dal tracciato', () => {
    const plan = prepareHuntRest(hunt(2), 'long').plan!, rng = vi.fn(() => .99)
    expect(settleHuntRest(plan, rng).trackers.map((t) => t.value)).toEqual([100, 1]); expect(rng).toHaveBeenCalledTimes(4)
  })
  it('intermezzo e riposi del montaggio gestiti separatamente non segnano', () => {
    const c = hunt()
    expect(prepareHuntRest({ ...c, colossus: { phase: 'interlude', felled: 1 } }, 'long').plan?.trackers).toBe(c.trackers)
    expect(prepareHuntRest(c, 'none').plan?.trackers).toBe(c.trackers)
  })
  it('tracciati mancanti, non validi o già saturi bloccano prima del riposo', () => {
    expect(prepareHuntRest({ ...hunt(), trackers: [] }, 'short').problem).toContain('servono')
    expect(prepareHuntRest(hunt(NaN), 'short').problem).toContain('Correggi')
    expect(prepareHuntRest(hunt(4), 'short').problem).toContain('saturo')
  })
})
