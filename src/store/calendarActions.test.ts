// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { defaultCalendarDefinition, type CampaignCalendar } from '../rules/campaignCalendar.ts'
import { saveCampaignCalendar } from './calendarActions.ts'
import { historyCommandStamp } from './historyCommandGuard.ts'
import { migrateSlice, sliceOf, emptySlice, switchCampaign, type CampaignSlotDeps } from './campaignSlots.ts'
import { PERSIST_KEY, STORE_VERSION, useStore } from './useStore.ts'

const calendar = (): CampaignCalendar => ({ definition: defaultCalendarDefinition(), now: 1440, entries: [{ id: 'e', title: 'Viaggio', start: 0, end: 1440, participants: 'Aelar', notes: 'SEGRETO del GM' }] })
beforeEach(() => { useStore.persist.clearStorage(); useStore.getState().resetAll() })

it('salva e clona; backup, ripristino e ricarica conservano tutto il calendario', async () => {
  const original = calendar()
  expect(saveCampaignCalendar(historyCommandStamp(), original)).toBeNull()
  original.entries[0].notes = 'Modifica esterna'
  const saved = structuredClone(useStore.getState().campaign.calendar)
  expect(saved?.entries[0].notes).toBe('SEGRETO del GM')
  const backup = JSON.parse(JSON.stringify(useStore.getState().exportBackup()))
  expect(backup.campaign.calendar).toEqual(saved)
  useStore.getState().resetAll()
  expect(useStore.getState().campaign.calendar).toBeUndefined()
  useStore.getState().importBackup(backup)
  expect(useStore.getState().campaign.calendar).toEqual(saved)
  await useStore.persist.rehydrate()
  expect(useStore.getState().campaign.calendar).toEqual(saved)
})

it.each(['campaign', 'activeCampaignId', 'playerScreen'] as const)('blocca salvataggio remoto cambiato: %s', (field) => {
  const stamp = historyCommandStamp(), before = useStore.getState().campaign
  const key = `${PERSIST_KEY}:${field}`
  const remote = field === 'campaign' ? { ...before, notes: 'Nota remota' } : field === 'activeCampaignId' ? 'altra' : { ...useStore.getState().playerScreen, sceneTitle: 'Scena remota' }
  localStorage.setItem(key, JSON.stringify(remote))
  expect(saveCampaignCalendar(stamp, calendar())).toContain('Riapri il calendario')
  expect(useStore.getState().campaign).toBe(before)
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(remote)
})

it('blocca bozze vecchie, dati invalidi e salvataggi orfani senza sovrascriverli', () => {
  const stamp = historyCommandStamp()
  useStore.getState().setCampaign({ notes: 'Nuova nota' })
  const before = useStore.getState().campaign
  expect(saveCampaignCalendar(stamp, calendar())).toContain('modificati')
  expect(saveCampaignCalendar(historyCommandStamp(), { ...calendar(), now: NaN })).toContain('non valide')
  expect(useStore.getState().campaign).toBe(before)
  useStore.persist.clearStorage()
  localStorage.setItem(`${PERSIST_KEY}:campaign`, '{}')
  expect(saveCampaignCalendar(historyCommandStamp(), calendar())).toContain('non leggibile')
})

it('cambio campagna e migrazione archivio conservano calendari distinti; quelle vecchie restano senza calendario', async () => {
  useStore.getState().setCampaign({ calendar: calendar() })
  const state = useStore.getState(), firstId = state.activeCampaignId
  let current = state
  const second = emptySlice('Seconda')
  const blobs = new Map<string, Blob>([['campaign:second', new Blob([JSON.stringify({ schemaVersion: STORE_VERSION, slice: second })])]])
  const deps: CampaignSlotDeps = {
    getState: () => current,
    setState: (patch) => { current = { ...current, ...patch } },
    putBlob: async (key, blob) => { blobs.set(key, blob); return key },
    getBlob: async (key) => blobs.get(key),
    deleteBlob: async (key) => { blobs.delete(key) },
    listBlobKeys: async () => [...blobs.keys()],
  }
  current = { ...current, campaignIndex: [...state.campaignIndex, { id: 'second', name: 'Seconda', session: 1, pcCount: 0, updatedAt: 0 }] }
  await switchCampaign('second', deps)
  expect(current.campaign.calendar).toBeUndefined()
  expect(migrateSlice(second).campaign.calendar).toBeUndefined()
  await switchCampaign(firstId, deps)
  expect(current.campaign.calendar).toEqual(calendar())
  expect(migrateSlice(sliceOf(current)).campaign.calendar).toEqual(calendar())
})
