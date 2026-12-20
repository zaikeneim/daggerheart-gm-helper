import { describe, expect, it } from 'vitest'
import { emptyCampaign } from './campaign.ts'
import { firstSteps } from './firstSteps.ts'
import { newPc } from '../store/useStore.ts'

const base = { domainCards: [], adversaries: [], campaign: emptyCampaign(), pcs: [], encounters: [], lastBackupAt: null }

describe('primi passi', () => {
  it('all’inizio nessun passo è fatto, e ognuno porta alla sua rotta', () => {
    const steps = firstSteps(base)
    expect(steps.filter((s) => s.done)).toEqual([])
    expect(steps.map((s) => s.route.view)).toEqual(['bestiary', 'campaign', 'party', 'campaign', 'campaign', 'settings'])
  })

  it('si spuntano da soli leggendo lo stato', () => {
    const campaign = { ...emptyCampaign(), sessionZero: { ...emptyCampaign().sessionZero, veils: ['ragni'] } }
    const steps = firstSteps({ ...base, campaign, pcs: [newPc()], lastBackupAt: 1, domainCards: [{}] })
    expect(steps.filter((s) => s.done).map((s) => s.key)).toEqual(['compendium', 'pcs', 'sessionZero', 'backup'])
  })
})
