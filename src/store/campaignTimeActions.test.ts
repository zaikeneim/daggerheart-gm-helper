// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { emptyCampaign } from '../rules/campaign.ts'
import { defaultCalendarDefinition, type CampaignCalendar } from '../rules/campaignCalendar.ts'
import { newObjective } from '../rules/fiveBanners.ts'
import type { Countdown } from '../types.ts'
import { advanceNationWeek } from './campaignTimeActions.ts'
import { readPersistedRaw } from './layeredStorage.ts'
import { rollCommandStamp } from './rollCommandGuard.ts'
import { undoLast, useUndo } from './undo.ts'
import { newPc, PERSIST_KEY, useStore } from './useStore.ts'

const calendar = (now = 20): CampaignCalendar => ({ definition: { ...defaultCalendarDefinition(), minutesPerDay: 90, weekdays: ['Alba', 'Ramo', 'Foglia', 'Notte'] }, now, entries: [] })
const objective = (id: string, nation: string, current: number): Countdown => ({ ...newObjective(nation, 'secondary', 4, 'Un obiettivo originale'), id, current, triggeredTimes: 0 })
const choices = { Armada: 'armada', Polaris: 'polaris' }

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
  useStore.setState({ campaign: { ...emptyCampaign(), calendar: calendar() }, pcs: [{ ...newPc(), id: 'p', hope: 2 }], fear: 5, countdowns: [objective('armada', 'Armada', 3), objective('polaris', 'Polaris', 1)], log: [] })
  useUndo.setState({ steps: [] })
})

it('pubblica obiettivi, calendario personalizzato e diario in una sola scrittura senza cambiare PG o Paura', () => {
  const before = useStore.getState(), writes: ReturnType<typeof useStore.getState>[] = []
  const stop = useStore.subscribe((state) => writes.push(state))
  const result = advanceNationWeek(rollCommandStamp(), choices, 'week-1')
  stop()
  expect(result.problem).toBeUndefined()
  expect(result.completed?.map((cd) => cd.id)).toEqual(['polaris'])
  expect(writes).toHaveLength(1)
  const after = writes[0]
  expect(after.countdowns.map((cd) => cd.current)).toEqual([2, 0])
  expect(after.campaign.calendar).toMatchObject({ now: 380, nationWeek: 1, resolvedEventIds: ['week-1'] })
  expect(after.campaign.calendar!.entries).toHaveLength(1)
  expect(after.pcs).toBe(before.pcs)
  expect(after.fear).toBe(before.fear)
  expect(after.lastRoll).toBe(before.lastRoll)
  expect(after.combat).toBe(before.combat)
  expect(after.log).toHaveLength(1)
  expect(after.log[0]).toMatchObject({ kind: 'countdown', text: result.note })
  expect(useUndo.getState().steps).toHaveLength(1)
})

it('recupera un arretrato senza muovere la data né risolvere più di una settimana', () => {
  useStore.getState().setCampaign({ calendar: calendar(740) })
  const result = advanceNationWeek(rollCommandStamp(), { Armada: 'armada' }, 'overdue-1')
  expect(result.problem).toBeUndefined()
  expect(useStore.getState().campaign.calendar).toMatchObject({ now: 740, nationWeek: 1 })
  expect(useStore.getState().campaign.calendar!.entries[0]).toMatchObject({ start: 740, end: 740 })
  expect(useStore.getState().countdowns.map((cd) => cd.current)).toEqual([2, 1])
})

it('senza calendario conserva l’avanzamento precedente senza creare un calendario', () => {
  useStore.getState().setCampaign({ calendar: undefined })
  const before = useStore.getState()
  expect(advanceNationWeek(rollCommandStamp(), choices, 'without-calendar').problem).toBeUndefined()
  const after = useStore.getState()
  expect(after.campaign).toBe(before.campaign)
  expect(after.campaign.calendar).toBeUndefined()
  expect(after.countdowns.map((cd) => cd.current)).toEqual([2, 0])
  expect(after.log).toHaveLength(1)
})

it('annulla calendario, ricevuta e obiettivi insieme e permette una nuova conferma dopo l’annullamento', () => {
  const before = useStore.getState()
  advanceNationWeek(rollCommandStamp(), choices, 'undo-week')
  expect(undoLast()).toBeTruthy()
  const restored = useStore.getState()
  expect(restored.countdowns).toBe(before.countdowns)
  expect(restored.campaign.calendar).toBe(before.campaign.calendar)
  expect(restored.pcs).toBe(before.pcs)
  expect(restored.fear).toBe(before.fear)
  expect(useUndo.getState().steps).toHaveLength(0)
  expect(advanceNationWeek(rollCommandStamp(), choices, 'undo-week').problem).toBeUndefined()
})

it('una ricevuta ripetuta con timbro aggiornato non avanza di nuovo gli obiettivi', () => {
  const selected = { Armada: 'armada' }
  expect(advanceNationWeek(rollCommandStamp(), selected, 'once').problem).toBeUndefined()
  const after = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
  expect(advanceNationWeek(rollCommandStamp(), selected, 'once').problem).toContain('già stato risolto')
  expect(useStore.getState()).toBe(after)
  expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
  expect(useUndo.getState().steps).toHaveLength(1)
})

it('calendario riavvolto, invalido o fuori intervallo impedisce anche l’avanzamento degli obiettivi', () => {
  for (const bad of [{ ...calendar(), nationWeek: 4 }, { ...calendar(), now: Infinity }, { ...calendar(1_000_000_000_000), nationWeek: Math.floor(1_000_000_000_000 / 360) }]) {
    useStore.getState().setCampaign({ calendar: bad })
    const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
    expect(advanceNationWeek(rollCommandStamp(), choices, 'invalid-time').problem).toBeTruthy()
    expect(useStore.getState()).toBe(before)
    expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
    expect(useUndo.getState().steps).toHaveLength(0)
  }
})

it.each([{}, { Armada: 'missing' }, { Polaris: 'armada' }, { Armada: 'polaris' }, { Armada: 5 }, null, []])('scelte non valide bloccano calendario, diario e obiettivi: %j', (selected) => {
  const before = useStore.getState(), saved = readPersistedRaw(PERSIST_KEY)
  expect(advanceNationWeek(rollCommandStamp(), selected as Record<string, string | null>, 'bad-choice').problem).toBeTruthy()
  expect(useStore.getState()).toBe(before)
  expect(readPersistedRaw(PERSIST_KEY)).toBe(saved)
})

it('conti sospesi o completati non consumano tempo', () => {
  useStore.setState({ countdowns: useStore.getState().countdowns.map((cd) => ({ ...cd, paused: true })) })
  const before = useStore.getState()
  expect(advanceNationWeek(rollCommandStamp(), choices, 'paused').problem).toContain('pausa')
  expect(useStore.getState()).toBe(before)
})

it('un timbro obsoleto, anche per cambio campagna, non applica alcuna parte del comando', () => {
  const stamp = rollCommandStamp()
  useStore.setState({ activeCampaignId: 'another-campaign' })
  const before = useStore.getState()
  expect(advanceNationWeek(stamp, choices, 'stale').problem).toContain('Tavolo modificato')
  expect(useStore.getState()).toBe(before)
})

it.each(['campaign', 'countdowns', 'log', 'fear', 'activeCampaignId'] as const)('la guardia persistita conserva modifiche remote: %s', (field) => {
  const stamp = rollCommandStamp(), before = useStore.getState()
  const remote = field === 'campaign' ? { ...before.campaign, notes: 'Nota remota' } : field === 'countdowns' ? [] : field === 'log' ? [{ id: 'remote', ts: 1, kind: 'note', text: 'Nota remota' }] : field === 'fear' ? 1 : 'remote-campaign'
  const key = `${PERSIST_KEY}:${field}`, raw = JSON.stringify(remote)
  localStorage.setItem(key, raw)
  expect(advanceNationWeek(stamp, choices, 'remote').problem).toContain('Tavolo modificato')
  expect(useStore.getState()).toBe(before)
  expect(localStorage.getItem(key)).toBe(raw)
  expect(useUndo.getState().steps).toHaveLength(0)
})
