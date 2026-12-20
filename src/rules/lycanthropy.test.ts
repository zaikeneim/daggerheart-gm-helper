import { describe, expect, it } from 'vitest'
import type { Countdown } from '../types.ts'
import { LYCANTHROPY_START, lycanthropyCountdown, lycanthropyOf, resolveLycanthropyRest } from './lycanthropy.ts'

const bruna = { id: 'pc-1', name: 'Bruna', dead: false }
const ottavio = { id: 'pc-2', name: 'Ottavio', dead: false }
const counter = (patch: Partial<Countdown> = {}): Countdown => ({ ...lycanthropyCountdown(bruna), id: 'cd-1', triggeredTimes: 0, ...patch })

describe('licantropia dopo il morso', () => {
  it('è un conto a lungo termine da 6 con il nome del PG', () => {
    const cd = lycanthropyCountdown({ name: 'Bruna' })
    expect(cd).toMatchObject({ name: 'Licantropia di Bruna', start: LYCANTHROPY_START, current: 6, longTerm: true, mode: 'standard' })
    expect(cd.trigger).toContain('consenso del giocatore')
  })

  it('si ritrova fra i conti alla rovescia della campagna', () => {
    const list = [{ ...lycanthropyCountdown({ name: 'Bruna' }), id: 'cd-1', triggeredTimes: 0 }] as Countdown[]
    expect(lycanthropyOf({ name: 'Bruna' }, list)?.id).toBe('cd-1')
    expect(lycanthropyOf({ name: 'Ottavio' }, list)).toBeUndefined()
  })

  it('collega i nuovi conti al PG e li conserva dopo un cambio di nome', () => {
    const cd = counter()
    expect(cd.lycanthropyOwnerId).toBe(bruna.id)
    expect(lycanthropyOf({ ...bruna, name: 'Nuovo nome' }, [cd])).toBe(cd)
    expect(lycanthropyOf({ ...ottavio, name: bruna.name }, [cd])).toBeUndefined()
  })

  it('avanza a ogni riposo concluso e non riutilizza la vecchia pausa', () => {
    const original = counter({ paused: true })
    const first = resolveLycanthropyRest([bruna], [original], [bruna.id], {})
    expect(first.countdowns?.[0]).toMatchObject({ current: 5, paused: false })
    const second = resolveLycanthropyRest([bruna], first.countdowns!, [bruna.id], {})
    expect(second.countdowns?.[0].current).toBe(4)
    expect(original).toMatchObject({ current: 6, paused: true })
  })

  it('arresta solo il riposo in cui è consumata una mossa esplicita', () => {
    const resisted = resolveLycanthropyRest([bruna], [counter()], [bruna.id], { [bruna.id]: [{ key: 'lycanthropy' }, { key: 'stress' }] })
    expect(resisted.problem).toBeUndefined()
    expect(resisted.countdowns?.[0]).toMatchObject({ current: 6, paused: false })
    expect(resolveLycanthropyRest([bruna], resisted.countdowns!, [bruna.id], {}).countdowns?.[0].current).toBe(5)
  })

  it('recupera il conto legacy dal nome senza modificare conti estranei o assenti', () => {
    const legacy = counter({ lycanthropyOwnerId: undefined })
    const absent = { ...counter(), id: 'cd-2', name: 'Licantropia di Ottavio', lycanthropyOwnerId: ottavio.id }
    const unrelated = counter({ id: 'project', name: 'Progetto', lycanthropyOwnerId: undefined })
    const result = resolveLycanthropyRest([bruna, ottavio], [legacy, absent, unrelated], [bruna.id], {})
    expect(result.countdowns?.[0]).toMatchObject({ current: 5, lycanthropyOwnerId: bruna.id })
    expect(result.countdowns?.[1]).toBe(absent)
    expect(result.countdowns?.[2]).toBe(unrelated)
  })

  it('segnala la trasformazione a zero e innesca una volta sola', () => {
    const result = resolveLycanthropyRest([bruna], [counter({ current: 1 })], [bruna.id], {})
    expect(result.transformedIds).toEqual([bruna.id])
    expect(result.countdowns?.[0]).toMatchObject({ current: 0, triggeredTimes: 1 })
    const next = resolveLycanthropyRest([bruna], result.countdowns!, [bruna.id], {})
    expect(next.countdowns?.[0].triggeredTimes).toBe(1)
    expect(next.transformedIds).toEqual([bruna.id])
  })

  it('non fa progredire la licantropia dei morti', () => {
    const cd = counter()
    expect(resolveLycanthropyRest([{ ...bruna, dead: true }], [cd], [bruna.id], {}).countdowns?.[0]).toBe(cd)
  })

  it('rifiuta il contrasto senza conto attivo o con più mosse duplicate', () => {
    const moves = { [bruna.id]: [{ key: 'lycanthropy' }] }
    expect(resolveLycanthropyRest([bruna], [], [bruna.id], moves).problem).toBeTruthy()
    expect(resolveLycanthropyRest([bruna], [counter({ current: 0 })], [bruna.id], moves).problem).toBeTruthy()
    expect(resolveLycanthropyRest([bruna], [counter()], [bruna.id], { [bruna.id]: [...moves[bruna.id], ...moves[bruna.id]] }).problem).toBeTruthy()
  })

  it('rifiuta nomi legacy ambigui e conti duplicati senza pubblicare progressi parziali', () => {
    const legacy = counter({ lycanthropyOwnerId: undefined })
    const ambiguous = resolveLycanthropyRest([bruna, { ...ottavio, name: bruna.name }], [legacy], [bruna.id], {})
    expect(ambiguous.problem).toBeTruthy()
    expect(ambiguous.countdowns).toBeUndefined()
    expect(resolveLycanthropyRest([bruna], [counter(), counter({ id: 'cd-2' })], [bruna.id], {}).problem).toBeTruthy()
    expect(lycanthropyOf(bruna, [counter(), counter({ id: 'cd-2' })])).toBeUndefined()
  })

  it.each([
    { current: null }, { current: NaN }, { current: -1 }, { current: 7 },
    { lycanthropyOwnerId: null }, { lycanthropyOwnerId: 'missing' },
    { paused: null }, { triggeredTimes: Number.MAX_SAFE_INTEGER },
  ])('rifiuta dati del conto non validi: %j', (patch) => {
    const result = resolveLycanthropyRest([bruna], [counter(patch as unknown as Partial<Countdown>)], [bruna.id], {})
    expect(result.problem).toBeTruthy()
    expect(result.countdowns).toBeUndefined()
  })

  it('rifiuta null nelle mosse e nei conti, senza trattarlo come assenza', () => {
    expect(resolveLycanthropyRest([bruna], [counter()], [bruna.id], { [bruna.id]: null } as unknown as Record<string, { key: string }[]>).problem).toBeTruthy()
    expect(resolveLycanthropyRest([bruna], [null] as unknown as Countdown[], [bruna.id], {}).problem).toBeTruthy()
    expect(resolveLycanthropyRest([bruna], [counter()], [bruna.id], null as unknown as Record<string, { key: string }[]>).problem).toBeTruthy()
  })
})
