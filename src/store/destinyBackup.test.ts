// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { emptyCampaign } from '../rules/campaign.ts'
import { resolveDestiny } from '../rules/destiny.ts'
import { duplicateCampaign, migrateSlice, sliceOf, type CampaignSlotDeps } from './campaignSlots.ts'
import { newPc, useStore } from './useStore.ts'

beforeEach(() => useStore.getState().resetAll())
it('backup personale e slice mantengono caselle e sessioni risolte, senza attivare le altre campagne', async () => {
  const pc = { ...newPc(), id: 'p', level: 8 }
  const active = resolveDestiny({ campaign: emptyCampaign(), pcs: [pc], session: 4, fear: 2 }, { mode: 'activate', boxes: [], confirmed: true }).campaign!
  const resolved = resolveDestiny({ campaign: active, pcs: [pc], session: 4, fear: 2 }, { mode: 'session', session: 4, boxes: ['4.1'], confirmed: true }).campaign!
  useStore.setState({ campaign: resolved, pcs: [pc], session: 4, fear: 2 })
  const backup = JSON.parse(JSON.stringify(useStore.getState().exportBackup()))
  useStore.getState().resetAll()
  expect(useStore.getState().campaign.destiny).toBeUndefined()
  useStore.getState().importBackup(backup)
  expect(useStore.getState().campaign.destiny).toEqual(resolved.destiny)
  const slice = migrateSlice(JSON.parse(JSON.stringify(sliceOf(useStore.getState()))))
  expect(slice.campaign.destiny).toEqual(resolved.destiny)
  expect(resolveDestiny({ ...slice, pcs: [pc] }, { mode: 'session', session: 4, boxes: ['4.1', '4.2'], confirmed: true }).problem).toContain('già risolta')
  let state = useStore.getState()
  const blobs = new Map<string, Blob>()
  const deps: CampaignSlotDeps = {
    getState: () => state, setState: (patch) => { state = { ...state, ...patch } },
    getBlob: async (key) => blobs.get(key), putBlob: async (key, blob) => { blobs.set(key, blob); return key },
    deleteBlob: async (key) => { blobs.delete(key) }, listBlobKeys: async () => [...blobs.keys()],
  }
  const copy = await duplicateCampaign(state.activeCampaignId, 'Copia inventata', deps)
  const archived = JSON.parse(await blobs.get(`campaign:${copy}`)!.text())
  expect(archived.slice.campaign.destiny).toEqual(resolved.destiny)
  expect(archived.slice.campaign.name).toBe('Copia inventata')
  expect(state.campaign.name).toBe(resolved.name)
})
