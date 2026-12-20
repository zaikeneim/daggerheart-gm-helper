import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { Campaign, CampaignAdventure } from '../types.ts'
import { activeAdventure, assignToAdventure, pcsInPlay, togglePcInAdventure, withNewPcs } from './party.ts'

const link = (id: string, status: CampaignAdventure['status'], pcIds?: string[]): CampaignAdventure => ({
  adventureId: id,
  title: id,
  status,
  currentSceneId: null,
  playedSceneIds: [],
  sceneNotes: {},
  adversaryIds: [],
  environmentIds: [],
  shareable: true,
  ...(pcIds ? { pcIds } : {}),
})

const pc = (id: string) => ({ ...newPc(), id, name: id })
const pcs = [pc('ada'), pc('bru'), pc('cleo')]

describe('gruppo dell’avventura', () => {
  it('senza elenco o senza avventura attiva giocano tutti', () => {
    expect(pcsInPlay(pcs, { adventures: [] }).map((p) => p.id)).toEqual(['ada', 'bru', 'cleo'])
    expect(pcsInPlay(pcs, { adventures: [link('a', 'active')] })).toHaveLength(3)
    expect(pcsInPlay(pcs, { adventures: [link('a', 'planned', ['ada'])] })).toHaveLength(3)
  })

  it('con l’avventura attiva giocano solo i suoi PG, ignorando quelli eliminati', () => {
    const campaign = { adventures: [link('a', 'done', ['cleo']), link('b', 'active', ['ada', 'bru', 'sparito'])] }
    expect(activeAdventure(campaign)?.adventureId).toBe('b')
    expect(pcsInPlay(pcs, campaign).map((p) => p.id)).toEqual(['ada', 'bru'])
  })

  it('togliere e rimettere un PG; tutti dentro torna a «tutti»', () => {
    const all = pcs.map((p) => p.id)
    const without = togglePcInAdventure(link('a', 'active'), 'bru', all)
    expect(without.pcIds).toEqual(['ada', 'cleo'])
    expect(togglePcInAdventure(without, 'bru', all).pcIds).toBeUndefined()
  })

  it('i PG nuovi entrano nell’avventura attiva solo se ha un gruppo proprio', () => {
    const base = { adventures: [link('a', 'active', ['ada'])] } as unknown as Campaign
    expect(activeAdventure(withNewPcs(base, ['dora']))?.pcIds).toEqual(['ada', 'dora'])
    const open = { adventures: [link('a', 'active')] } as unknown as Campaign
    expect(withNewPcs(open, ['dora'])).toBe(open)
  })
})

describe('PG importati per un’avventura', () => {
  it('formano il gruppo se la campagna aveva già PG, altrimenti restano «tutti»; escono dagli altri gruppi', () => {
    const base = { adventures: [link('a', 'active', ['ada', 'nuovo']), link('b', 'planned')] } as unknown as Campaign
    const formed = assignToAdventure(base, 'b', ['nuovo'], true)
    expect(formed.adventures!.map((a) => a.pcIds)).toEqual([['ada'], ['nuovo']])
    expect(assignToAdventure(base, 'b', ['nuovo'], false).adventures![1].pcIds).toBeUndefined()
    expect(assignToAdventure(formed, 'b', ['altro'], true).adventures![1].pcIds).toEqual(['nuovo', 'altro'])
  })
})
