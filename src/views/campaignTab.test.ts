// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { parseRoute } from '../router.ts'
import { openCampaignTab } from './campaignTab.ts'

describe('schede della vista Campagna', () => {
  it('aprire una scheda porta alla sua rotta', () => {
    openCampaignTab('map')
    expect(parseRoute(window.location.hash)).toEqual({ view: 'campaign', tab: 'mappa' })
    openCampaignTab('adventure')
    expect(window.location.hash).toBe('#/campagna/avventura')
  })
})
