import { describe, expect, it } from 'vitest'
import { diffSnapshots, takeSnapshot, type SnapshotStateSource } from './snapshot.ts'
import { newPc } from '../store/useStore.ts'
import type { PC } from '../types.ts'

function createDummyPc(overrides: Partial<PC> = {}): PC {
  return {
    ...newPc(),
    id: 'pc-1',
    name: 'Tabitha',
    level: 2,
    hpMarked: 1,
    hpMax: 6,
    stressMarked: 2,
    stressMax: 5,
    hope: 3,
    gold: { handfuls: 5, bags: 1, chests: 0 },
    conditions: ['vulnerable'],
    dead: false,
    unconscious: false,
    ...overrides,
  }
}

describe('snapshot: cattura e diff dello stato del tavolo', () => {
  it('takeSnapshot crea una copia profonda disaccoppiata dallo stato originale', () => {
    const pc = createDummyPc()
    const state: SnapshotStateSource = {
      fear: 4,
      pcs: [pc],
      countdowns: [
        {
          id: 'cd-1',
          name: 'Marea',
          current: 3,
          start: 6,
          mode: 'standard',
          kind: 'normal',
          longTerm: false,
          trigger: '',
          beats: {},
          triggeredTimes: 0,
        },
      ],
      campaign: {
        trackers: [
          {
            id: 't-1',
            name: 'Corruzione',
            value: 2,
            min: 0,
            max: 10,
            perPc: false,
            pcValues: {},
            note: '',
            sessionReset: 'none',
          },
        ],
      },
    }

    const snap = takeSnapshot(state)
    expect(snap.fear).toBe(4)
    expect(snap.pcs[0].name).toBe('Tabitha')
    expect(snap.pcs[0].conditions).toEqual(['vulnerable'])

    // Mutazione successiva dello stato originale
    state.fear = 9
    pc.hpMarked = 5
    pc.conditions.push('restrained')
    state.countdowns[0].current = 0
    state.campaign.trackers[0].value = 8

    // L'istantanea congelata non deve essere cambiata
    expect(snap.fear).toBe(4)
    expect(snap.pcs[0].hpMarked).toBe(1)
    expect(snap.pcs[0].conditions).toEqual(['vulnerable'])
    expect(snap.countdowns[0].current).toBe(3)
    expect(snap.trackers[0].value).toBe(2)
  })

  it('include correttamente PG morti e privi di sensi', () => {
    const pcDead = createDummyPc({ id: 'pc-dead', name: 'Morta', dead: true })
    const pcUnconscious = createDummyPc({ id: 'pc-unc', name: 'Svenuta', unconscious: true })
    const state: SnapshotStateSource = {
      fear: 2,
      pcs: [pcDead, pcUnconscious],
      countdowns: [],
      campaign: { trackers: [] },
    }

    const snap = takeSnapshot(state)
    expect(snap.pcs.find((p) => p.id === 'pc-dead')?.dead).toBe(true)
    expect(snap.pcs.find((p) => p.id === 'pc-unc')?.unconscious).toBe(true)
  })

  it('diffSnapshots calcola differenze di livello, Paura, countdown, oro e PG aggiunti/rimossi', () => {
    const pcOld = createDummyPc({
      id: 'pc-1',
      level: 2,
      hpMarked: 1,
      hope: 2,
      gold: { handfuls: 0, bags: 1, chests: 0 }, // 10 manciate
    })
    const pcRemoved = createDummyPc({ id: 'pc-gone', name: 'Caduto' })

    const snapPrev = takeSnapshot({
      fear: 3,
      pcs: [pcOld, pcRemoved],
      countdowns: [
        {
          id: 'cd-1',
          name: 'Assedio',
          current: 4,
          start: 6,
          mode: 'standard',
          kind: 'normal',
          longTerm: false,
          trigger: '',
          beats: {},
          triggeredTimes: 0,
        },
      ],
      campaign: {
        trackers: [
          {
            id: 'tr-1',
            name: 'Fama',
            value: 5,
            min: 0,
            max: 20,
            perPc: false,
            pcValues: {},
            note: '',
            sessionReset: 'none',
          },
        ],
      },
    })

    const pcNew = createDummyPc({
      id: 'pc-1',
      level: 3,
      hpMarked: 4,
      hope: 4,
      gold: { handfuls: 5, bags: 2, chests: 0 }, // 25 manciate (diff +15)
    })
    const pcAdded = createDummyPc({ id: 'pc-new', name: 'Nuovo PG' })

    const snapCurr = takeSnapshot({
      fear: 6,
      pcs: [pcNew, pcAdded],
      countdowns: [
        {
          id: 'cd-1',
          name: 'Assedio',
          current: 1,
          start: 6,
          mode: 'standard',
          kind: 'normal',
          longTerm: false,
          trigger: '',
          beats: {},
          triggeredTimes: 0,
        },
      ],
      campaign: {
        trackers: [
          {
            id: 'tr-1',
            name: 'Fama',
            value: 8,
            min: 0,
            max: 20,
            perPc: false,
            pcValues: {},
            note: '',
            sessionReset: 'none',
          },
        ],
      },
    })

    const diff = diffSnapshots(snapPrev, snapCurr)

    expect(diff.hasPrev).toBe(true)
    expect(diff.fearDiff).toEqual({ from: 3, to: 6 })

    // PG 1 modificato
    const p1 = diff.pcs.find((p) => p.id === 'pc-1')
    expect(p1?.status).toBe('changed')
    expect(p1?.levelDiff).toBe(1)
    expect(p1?.hpDiff).toBe(3)
    expect(p1?.hopeDiff).toBe(2)
    expect(p1?.goldDiff).toBe(15)

    // PG nuovo e rimosso
    const pNew = diff.pcs.find((p) => p.id === 'pc-new')
    expect(pNew?.status).toBe('added')
    const pGone = diff.pcs.find((p) => p.id === 'pc-gone')
    expect(pGone?.status).toBe('removed')

    // Conto alla rovescia
    const cd1 = diff.countdowns.find((c) => c.id === 'cd-1')
    expect(cd1?.status).toBe('changed')
    expect(cd1?.from).toBe(4)
    expect(cd1?.to).toBe(1)

    // Tracciato
    const tr1 = diff.trackers.find((t) => t.id === 'tr-1')
    expect(tr1?.status).toBe('changed')
    expect(tr1?.from).toBe(5)
    expect(tr1?.to).toBe(8)
  })
})

describe('snapshot: statistiche della sessione', () => {
  it('con il diario porta le statistiche della sessione corrente, senza resta com’era', () => {
    const pc = { ...newPc(), id: 'p1', name: 'Aria' } as PC
    const base: SnapshotStateSource = { fear: 2, pcs: [pc], countdowns: [], campaign: { trackers: [] } }
    expect(takeSnapshot(base).stats).toBeUndefined()
    const log = [
      { id: '3', ts: 3, kind: 'roll' as const, text: 'Aria: tiro = 15 (Speranza 9, Paura 4)' },
      { id: '2', ts: 2, kind: 'note' as const, text: '— Inizio sessione 2 —' },
      { id: '1', ts: 1, kind: 'roll' as const, text: 'Aria: tiro = 10 (Speranza 2, Paura 8)' },
    ]
    expect(takeSnapshot({ ...base, log }).stats).toMatchObject({ rolls: 1, hope: 1, fear: 0, perPc: [{ id: 'p1', name: 'Aria', actions: 1 }] })
  })
})
