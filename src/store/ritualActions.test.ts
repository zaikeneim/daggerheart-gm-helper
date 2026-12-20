// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { emptyRituals } from '../rules/rituals.ts'
import { migrateSlice, sliceOf } from './campaignSlots.ts'
import { runRitualAction } from './ritualActions.ts'
import { newPc, useStore } from './useStore.ts'
import { undoLast, useUndo, withRestUndo, withRitualUndo } from './undo.ts'

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ pcs: [{ ...newPc(), id: 'p' }], fear: 1 })
  useUndo.setState({ steps: [] })
})

it('abilita soltanto la campagna corrente; annulla anche una modifica senza tracce', () => {
  expect(useStore.getState().campaign.domainRituals).toBeUndefined()
  expect(runRitualAction(() => ({ state: { ...emptyRituals(), enabled: true }, note: 'Attiva rituali' }))).toBeNull()
  expect(useStore.getState().campaign.domainRituals?.enabled).toBe(true)
  expect(useUndo.getState().steps).toHaveLength(1)
  expect(undoLast()).toBe('Attiva rituali')
  expect(useStore.getState().campaign.domainRituals).toBeUndefined()
})

it('rende atomici modulo, costi PG e Paura; conserva altre note di campagna durante Undo', () => {
  const before = useStore.getState()
  expect(runRitualAction((s) => ({ state: { ...emptyRituals(), enabled: true }, pcs: s.pcs.map((p) => ({ ...p, stressMarked: 2 })), fearDelta: 2, note: 'Rituale pagato' }))).toBeNull()
  expect(useStore.getState().pcs[0].stressMarked).toBe(2)
  expect(useStore.getState().fear).toBe(3)
  useStore.getState().setCampaign({ notes: 'Altra nota privata' })
  expect(undoLast()).toBe('Rituale pagato')
  expect(useStore.getState().pcs).toEqual(before.pcs)
  expect(useStore.getState().fear).toBe(1)
  expect(useStore.getState().campaign.domainRituals).toBeUndefined()
  expect(useStore.getState().campaign.notes).toBe('Altra nota privata')
})

it('rifiuta una finestra obsoleta prima di invocare calcoli e dadi', () => {
  const callback = vi.fn(() => ({ state: { ...emptyRituals(), enabled: true } }))
  const before = useStore.getState()
  localStorage.setItem('daggerheart-gm-helper:campaign', JSON.stringify({ ...before.campaign, notes: 'Scritta altrove' }))
  expect(runRitualAction(callback)).toContain('Tavolo modificato')
  expect(callback).not.toHaveBeenCalled()
  expect(useStore.getState().pcs).toBe(before.pcs)
  expect(useUndo.getState().steps).toHaveLength(0)
})

it('rifiuta dati incoerenti e modifiche intervenute durante il calcolo', () => {
  const before = useStore.getState()
  expect(runRitualAction(() => ({ state: { ...emptyRituals(), rites: [{}] } as never }))).toBeTruthy()
  expect(useStore.getState().campaign).toBe(before.campaign)
  expect(runRitualAction(() => {
    localStorage.setItem('daggerheart-gm-helper:session', '99')
    return { state: { ...emptyRituals(), enabled: true } }
  })).toContain('Tavolo modificato')
  expect(useStore.getState().campaign).toBe(before.campaign)
})

it('backup e archivio conservano i rituali conosciuti anche con modulo disattivato; nuove campagne restano senza modulo', () => {
  const domainRituals = { ...emptyRituals(), known: [{ id: 'k', pcId: 'p', name: 'Rito inventato', domain: 'Codex' as const, power: 'minor' as const, intent: 'Accendere un segnale', trait: 'knowledge' as const, catalyst: '', origin: 'creation' as const }] }
  useStore.getState().setCampaign({ domainRituals })
  const backup = JSON.parse(JSON.stringify(useStore.getState().exportBackup()))
  const slice = migrateSlice(JSON.parse(JSON.stringify(sliceOf(useStore.getState()))))
  expect(slice.campaign.domainRituals).toEqual(domainRituals)
  useStore.getState().resetAll()
  expect(useStore.getState().campaign.domainRituals).toBeUndefined()
  useStore.getState().importBackup(backup)
  expect(useStore.getState().campaign.domainRituals).toEqual(domainRituals)
})

it('i dati del modulo 1.1 restano intatti accanto ai nuovi e si eliminano con Annulla disponibile', () => {
  const legacy = { enabled: true, training: [{ pcId: 'p', trait: 'knowledge', learned: ['Ritualismo'], grants: [], arcaneSphere: '' }], rites: [] }
  useStore.getState().setCampaign({ rituals: legacy })
  expect(runRitualAction(() => ({ state: { ...emptyRituals(), enabled: true }, note: 'Attiva rituali di Dominio' }))).toBeNull()
  expect(useStore.getState().campaign.rituals).toEqual(legacy)
  const slice = migrateSlice(JSON.parse(JSON.stringify(sliceOf(useStore.getState()))))
  expect(slice.campaign.rituals).toEqual(legacy)
  withRitualUndo(() => useStore.getState().setCampaign({ rituals: undefined }))
  expect(useStore.getState().campaign.rituals).toBeUndefined()
  undoLast()
  expect(useStore.getState().campaign.rituals).toEqual(legacy)
})

it('Undo del riposo continua a catturare soltanto i suoi moduli', () => {
  const before = useStore.getState()
  withRestUndo(() => {
    useStore.setState({ campaign: { ...before.campaign, domainRituals: { ...emptyRituals(), enabled: true } }, pcs: before.pcs.map((p) => ({ ...p, hope: 1 })) })
  })
  expect(undoLast()).toBe('Riposo')
  expect(useStore.getState().pcs).toEqual(before.pcs)
  expect(useStore.getState().campaign.domainRituals?.enabled).toBe(true)
})

it('Undo ritira anche ultimo tiro e Conti, così un esito annullato non alimenta altri preparativi', () => {
  const clock = { id: 'c', name: 'Conto inventato', start: 6, current: 6, mode: 'standard' as const, kind: 'normal' as const, longTerm: false, trigger: '', beats: {}, triggeredTimes: 0 }
  useStore.setState({ countdowns: [clock], lastRoll: null })
  expect(runRitualAction(() => ({
    state: { ...emptyRituals(), enabled: true },
    countdowns: [{ ...clock, current: 4 }],
    lastRoll: { who: 'p', total: 16, hope: 12, fear: 4, kind: 'hope', label: 'Attivazione rituale', reaction: false, ts: 100 },
    note: 'Esito rituale',
  }))).toBeNull()
  expect(useStore.getState().lastRoll?.ts).toBe(100)
  expect(undoLast()).toBe('Esito rituale')
  expect(useStore.getState().lastRoll).toBeNull()
  expect(useStore.getState().countdowns).toEqual([clock])
})
