import { describe, expect, it, vi } from 'vitest'
import type { PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyDowntimeMoves, targetsAlly, type DowntimeMove, type RestType } from './downtime.ts'

const hero = (id = 'p', patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: `Viandante ${id}`, dead: false, unconscious: false, hpMarked: 4, stressMarked: 3, armorMarked: 1, hope: 2, ...patch })
const locate = (direction: NonNullable<DowntimeMove['echo']>['direction'] = 'NE'): DowntimeMove => ({ key: 'locateEcho', echo: { direction, closestConfirmed: true } })
const run = (pcs: PC[], choices: Record<string, DowntimeMove[]>, type: RestType = 'short', rng = vi.fn(() => 0), journey = true) => applyDowntimeMoves(pcs, pcs.map((p) => p.id), choices, type, {}, rng, {}, [], false, undefined, undefined, journey)

describe('Individuare gli Echi come mossa di Interludio', () => {
  it.each(['short', 'long'] as const)('nel riposo %s usa uno slot senza dadi, costi o cure e riporta il rischio dei Cercatori', (type) => {
    const pcs = [hero(), hero('q')], before = structuredClone(pcs), rng = vi.fn(() => 0)
    const out = run(pcs, { p: [locate()] }, type, rng)
    expect(out.problem).toBeUndefined(); expect(out.pcs).toEqual(pcs)
    expect(out.pcs?.[0]).toBe(pcs[0]); expect(out.pcs?.[1]).toBe(pcs[1])
    expect(out.notes).toHaveLength(1)
    expect(out.notes[0]).toContain('santuario più vicino con un’Eco verso NE')
    expect(out.notes[0]).toContain('una mossa di Interludio')
    expect(out.notes[0]).toContain('Cercatori vicini possono apprendere la direzione generale del Ricettacolo; decide il GM')
    expect(rng).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
  })

  it.each(['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const)('registra la direzione %s senza generare coordinate o scegliere un santuario', (direction) => {
    const out = run([hero()], { p: [locate(direction)] })
    expect(out.problem).toBeUndefined()
    expect(out.notes[0]).toContain(`verso ${direction} (una mossa`)
  })

  it('ammette due scelte nello stesso riposo, ma il terzo slot normale non esiste', () => {
    const pcs = [hero()], rng = vi.fn(() => 0)
    const two = run(pcs, { p: [locate('N'), locate('S')] }, 'short', rng)
    expect(two.pcs).toEqual(pcs); expect(two.notes).toHaveLength(2)
    const three = run(pcs, { p: [locate(), locate(), { key: 'prepare' }] }, 'long', rng)
    expect(three.pcs).toBeUndefined(); expect(three.problem).toContain('troppe mosse')
    expect(rng).not.toHaveBeenCalled()
  })

  it('non usa il consenso di un altro modello né abilita implicitamente il nuovo argomento', () => {
    const pcs = [hero()], choices = { p: [locate()] }, rng = vi.fn(() => 0)
    expect(run(pcs, choices, 'short', rng, false).pcs).toBeUndefined()
    expect(applyDowntimeMoves(pcs, ['p'], choices, 'short', {}, rng).pcs).toBeUndefined()
    expect(applyDowntimeMoves(pcs, ['p'], choices, 'short', {}, rng, {}, [], true).pcs).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })

  it('destinatario esplicito proprio ammesso; il consenso non si trasferisce a un alleato', () => {
    const pcs = [hero(), hero('q')], rng = vi.fn(() => 0)
    expect(targetsAlly('locateEcho')).toBe(false)
    expect(run(pcs, { p: [{ ...locate(), targetId: 'p' }] }, 'short', rng).problem).toBeUndefined()
    const out = run(pcs, { p: [{ ...locate(), targetId: 'q' }] }, 'short', rng)
    expect(out.pcs).toBeUndefined(); expect(out.problem).toContain('Solo curare PF')
    expect(rng).not.toHaveBeenCalled()
  })

  it.each([
    { dead: true }, { unconscious: true },
    { hf: { curse: 'petrified' } }, { hf: { curse: 'weredrake' } },
    { permanentDeparture: { pcId: 'p', kind: 'umbra', permanent: true } },
  ] as Partial<PC>[])('morti, incoscienti, maledetti e usciti dal gruppo non effettuano la mossa: %o', (patch) => {
    const pcs = [hero('p', patch)], before = structuredClone(pcs), rng = vi.fn(() => 0)
    const out = run(pcs, { p: [locate()] }, 'long', rng)
    expect(out.pcs).toBeUndefined(); expect(out.problem).toBeTruthy()
    expect(rng).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
  })

  it.each([
    { key: 'locateEcho' },
    { key: 'locateEcho', echo: null },
    { key: 'locateEcho', echo: { direction: 'NW', closestConfirmed: true } },
    { key: 'locateEcho', echo: { direction: '', closestConfirmed: true } },
    { key: 'locateEcho', echo: { direction: 'N', closestConfirmed: false } },
    { key: 'locateEcho', echo: { direction: 'N' } },
    { key: 'locateEcho', echo: { direction: 'N', closestConfirmed: 'true' } },
  ] as unknown as DowntimeMove[])('una scelta finale non valida annulla anche le cure precedenti prima del RNG: %o', (move) => {
    const pcs = [hero(), hero('q')], before = structuredClone(pcs), rng = vi.fn(() => 0)
    const out = run(pcs, { p: [{ key: 'wounds' }, { key: 'prepare' }], q: [move] }, 'short', rng)
    expect(out.pcs).toBeUndefined(); expect(out.problem).toBeTruthy(); expect(out.notes).toEqual([])
    expect(rng).not.toHaveBeenCalled(); expect(pcs).toEqual(before)
  })

  it('con una mossa ordinaria conserva i benefici consueti, senza aggiungere risorse alla localizzazione', () => {
    const pc = hero(), out = run([pc], { p: [locate(), { key: 'prepare' }] }, 'long')
    expect(out.pcs?.[0]).toEqual({ ...pc, hope: 3 })
    expect(out.notes).toHaveLength(2)
    const oldApi = applyDowntimeMoves([pc], ['p'], { p: [{ key: 'prepare' }] }, 'short')
    expect(oldApi.pcs?.[0]).toEqual({ ...pc, hope: 3 })
  })
})
