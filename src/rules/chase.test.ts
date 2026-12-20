import { beforeEach, describe, expect, it } from 'vitest'
import { changeChase, chaseStatus, createChase, newChaseDraft } from './chase.ts'
import { dynamicTicks, tickCountdown } from './countdown.ts'
import { STORE_VERSION, useStore } from '../store/useStore.ts'
import { migrateState } from '../store/migrations.ts'
import { startUndoRecorder, undoLast, useUndo } from '../store/undo.ts'
import type { Countdown } from '../types.ts'

const ids = { progress: 'p', consequence: 'c' }
const pair = () => createChase([], newChaseDraft(), ids).countdowns!
beforeEach(() => { useStore.getState().resetAll(); useUndo.setState({ steps: [] }) })
describe('inseguimenti come coppia di conti esistenti', () => {
  it('vantaggio iniziale su Progresso o Conseguenza, condizioni e nessuna mutazione dell’input', () => {
    const empty: Countdown[] = [], draft = { ...newChaseDraft(), headstart: 2 }
    const r = createChase(empty, draft, ids).countdowns!
    expect(empty).toEqual([]); expect(r.map((c) => [c.start, c.current, c.kind])).toEqual([[6, 4, 'progress'], [6, 6, 'consequence']])
    expect(r[0].chase).toMatchObject({ consequenceId: 'c' }); expect(r[1].chaseOwnerId).toBe('p')
    expect(createChase([], { ...draft, advantage: 'threat' }, ids).countdowns!.map((c) => c.current)).toEqual([6, 4])
    expect(chaseStatus(r[0], r).outcome).toBe('running')
  })
  it('configurazioni non valide o ID ripetuti non aggiungono nemmeno uno dei conti', () => {
    for (const patch of [{ name: '' }, { success: '' }, { setback: '' }, { progress: 0 }, { progress: 101 }, { consequence: 1.2 }, { headstart: -1 }, { headstart: 6 }]) expect(createChase([], { ...newChaseDraft(), ...patch }, ids).countdowns).toBeUndefined()
    expect(createChase([], newChaseDraft(), { progress: 'x', consequence: 'x' }).countdowns).toBeUndefined()
    const existing = pair()
    expect(createChase(existing, newChaseDraft(), ids).countdowns).toBeUndefined(); expect(existing).toHaveLength(2)
  })
  it('usa la tabella dinamica già esistente, poi registra la condizione senza applicare cattura o danni', () => {
    const cds = pair(), advanced = cds.map((c) => tickCountdown(c, dynamicTicks(c, 'crit')).countdown)
    expect(advanced[0].current).toBe(3); expect(advanced[1].current).toBe(6)
    const end = [{ ...cds[0], current: 0 }, cds[1]]
    expect(chaseStatus(end[0], end).outcome).toBe('progress')
    const resolved = changeChase(end, 'p', 'resolve').countdowns!
    expect(resolved.every((c) => c.paused)).toBe(true)
    expect(resolved[0].chase?.resolution).toBe('progress')
    expect(changeChase(resolved, 'p', 'resolve').countdowns).toBeUndefined()
    expect(changeChase(pair(), 'p', 'resolve').countdowns).toBeUndefined()
  })
  it('conseguenza e arrivo simultaneo restano distinti, senza inventare un vincitore', () => {
    const cds = pair(), failure = [cds[0], { ...cds[1], current: 0 }], both = failure.map((c) => ({ ...c, current: 0 }))
    expect(chaseStatus(failure[0], failure).outcome).toBe('consequence')
    expect(chaseStatus(both[0], both).outcome).toBe('both')
    expect(changeChase(both, 'p', 'resolve').countdowns![0].chase?.resolution).toBe('both')
  })
  it('pausa ferma anche i tick manuali, i conti normali e gli avanzamenti da riposo', () => {
    const paused = changeChase(pair(), 'p', 'pause').countdowns!
    expect(chaseStatus(paused[0], paused).outcome).toBe('paused')
    for (const c of [...paused, { ...paused[0], longTerm: true, kind: 'normal' as const }]) {
      expect(dynamicTicks(c, 'crit')).toBe(0)
      expect(tickCountdown(c, 2).countdown).toBe(c); expect(tickCountdown(c, -1).countdown).toBe(c)
    }
    const resumed = changeChase(paused, 'p', 'resume').countdowns!
    expect(resumed.every((c) => !c.paused)).toBe(true)
    expect(tickCountdown(resumed[0], 1).countdown.current).toBe(5)
  })
  it('ricominciare è esplicito: ripristina i due valori iniziali e rimuove la sola conclusione', () => {
    const cds = pair().map((c) => ({ ...c, current: 0 })), closed = changeChase(cds, 'p', 'resolve').countdowns!
    const next = changeChase(closed, 'p', 'restart').countdowns!
    expect(next.map((c) => c.current)).toEqual([6, 6]); expect(next[0].chase?.resolution).toBeUndefined()
    expect(next[0].trigger).toBe(cds[0].trigger); expect(next[1].chaseOwnerId).toBe('p')
  })
  it('scollegare conserva testi e valori, mette in pausa e non elimina i conti', () => {
    const cds = pair(), next = changeChase(cds, 'p', 'unlink').countdowns!
    expect(next).toHaveLength(2); expect(next.map((c) => c.id)).toEqual(['p', 'c'])
    expect(next[0].chase).toBeUndefined(); expect(next[1].chaseOwnerId).toBeUndefined()
    expect(next.every((c) => c.paused)).toBe(true); expect(next.map((c) => c.trigger)).toEqual(cds.map((c) => c.trigger))
  })
  it('riferimenti mancanti o tipi modificati sono visibili, non riparati con nuovi conti', () => {
    const cds = pair()
    expect(chaseStatus(cds[0], [cds[0]]).outcome).toBe('invalid')
    expect(changeChase([cds[0]], 'p', 'resolve').countdowns).toBeUndefined()
    expect(changeChase([cds[0]], 'p', 'unlink').countdowns).toHaveLength(1)
    expect(chaseStatus({ ...cds[0], mode: 'loop' }, cds).outcome).toBe('invalid')
    expect(chaseStatus(cds[0], [cds[0], { ...cds[1], chaseOwnerId: 'wrong' }]).outcome).toBe('invalid')
  })
  it('serializzazione e migrazione conservano i campi facoltativi della coppia', () => {
    const countdowns = changeChase(pair(), 'p', 'pause').countdowns!
    const restored = migrateState(JSON.parse(JSON.stringify({ countdowns })), STORE_VERSION)
    expect(restored.countdowns).toEqual(countdowns)
  })
  it('Annulla ripristina insieme i due conti e i riferimenti, senza modificare il registratore', () => {
    const stop = startUndoRecorder(useStore, () => 5_000, () => false)
    useStore.setState({ countdowns: pair() })
    stop()
    expect(undoLast()).not.toBeNull(); expect(useStore.getState().countdowns).toEqual([])
  })
})
