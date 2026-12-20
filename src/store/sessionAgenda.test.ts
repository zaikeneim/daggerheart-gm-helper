// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { agendaDate, agendaStamp, saveNextSessionDate } from './sessionAgenda.ts'
import { PERSIST_KEY, useStore } from './useStore.ts'

beforeEach(() => {
  useStore.persist.clearStorage()
  useStore.getState().resetAll()
})

it('valida una data civile e conserva la data in un backup compatibile', async () => {
  expect(agendaDate('2028-02-29')?.toISOString()).toBe('2028-02-29T00:00:00.000Z')
  expect(saveNextSessionDate(agendaStamp(), '2029-02-29')).toBe('Scegli una data valida.')
  expect(agendaDate('2026-03-32')).toBeNull()
  expect(agendaDate('12/04/2026')).toBeNull()
  expect(saveNextSessionDate(agendaStamp(), '2028-02-29')).toBeNull()
  const backup = JSON.parse(JSON.stringify(useStore.getState().exportBackup()))
  useStore.getState().resetAll()
  expect(useStore.getState().campaign.nextSessionDate).toBeUndefined()
  useStore.getState().importBackup(backup)
  await useStore.persist.rehydrate()
  expect(useStore.getState().campaign.nextSessionDate).toBe('2028-02-29')
  expect(saveNextSessionDate(agendaStamp(), null)).toBeNull()
  expect(useStore.getState().campaign.nextSessionDate).toBeUndefined()
})

it('all’avvio successivo libera la data nella stessa operazione che avanza la sessione', () => {
  const current = useStore.getState().session
  expect(saveNextSessionDate(agendaStamp(), '2028-02-29')).toBeNull()
  useStore.getState().newSession()
  expect(useStore.getState().session).toBe(current + 1)
  expect(useStore.getState().campaign.nextSessionDate).toBeUndefined()
})

it('rispetta una sessione cambiata in un’altra finestra a campagna invariata', () => {
  const draft = agendaStamp()
  const before = useStore.getState().campaign
  const savedSession = useStore.getState().session + 1
  const key = `${PERSIST_KEY}:session`
  localStorage.setItem(key, JSON.stringify(savedSession))
  expect(saveNextSessionDate(draft, '2028-02-29')).toContain('sessione')
  expect(useStore.getState().campaign).toBe(before)
  expect(localStorage.getItem(key)).toBe(String(savedSession))
})
