import { describe, expect, it } from 'vitest'
import type { CampaignAdventure } from '../types.ts'
import { adventureTitlesById, adventuresUsing, inAdventure } from './compendiumAdventures.ts'

// due avventure inventate che condividono un avversario
const adv = (adventureId: string, title: string, adversaryIds: string[], environmentIds: string[] = []) =>
  ({ adventureId, title, adversaryIds, environmentIds }) as unknown as CampaignAdventure
const list = [adv('a1', 'La fiera dei lampioni', ['lupo', 'ladro']), adv('a2', 'Il bosco muto', ['lupo'], ['radura']), adv('a3', 'Solo appunti', [])]

describe('avventure nel compendio', () => {
  it('elenca solo le avventure con elementi collegati', () => {
    expect(adventuresUsing(list, 'adversaryIds').map((a) => a.title)).toEqual(['La fiera dei lampioni', 'Il bosco muto'])
    expect(adventuresUsing(list, 'environmentIds').map((a) => a.title)).toEqual(['Il bosco muto'])
    expect(adventuresUsing(undefined, 'adversaryIds')).toEqual([])
  })

  it('titoli per elemento, anche condiviso', () => {
    const titles = adventureTitlesById(list, 'adversaryIds')
    expect(titles.get('lupo')).toEqual(['La fiera dei lampioni', 'Il bosco muto'])
    expect(titles.get('ladro')).toEqual(['La fiera dei lampioni'])
    expect(titles.get('drago')).toBeUndefined()
  })

  it('filtro per avventura', () => {
    expect(inAdventure(list, 'adversaryIds', '', 'drago')).toBe(true)
    expect(inAdventure(list, 'adversaryIds', 'a2', 'lupo')).toBe(true)
    expect(inAdventure(list, 'adversaryIds', 'a2', 'ladro')).toBe(false)
    expect(inAdventure(list, 'environmentIds', 'a2', 'radura')).toBe(true)
  })
})
