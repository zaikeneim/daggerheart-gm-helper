import { describe, expect, it } from 'vitest'
import { addCoins, addGold, goldLabel } from './equipment.ts'
import { advanceFixed, GM_SLOT, markActed, moveInOrder, newPace, rangeWithGrid, rollFate, spendToken, syncPace } from './variants.ts'

const pcs = [
  { id: 'a', name: 'Aria', agility: 1 },
  { id: 'b', name: 'Bram', agility: 2 },
]

describe('ritmo dello scontro', () => {
  it('gettoni azione: si spendono e si ricaricano quando finiscono a tutti', () => {
    let p = newPace('tokens', pcs, 1)
    p = spendToken(p, 'a')
    expect(p.tokens).toEqual({ a: 0, b: 1 })
    expect(spendToken(p, 'a')).toBe(p)
    p = spendToken(p, 'b')
    expect(p.tokens).toEqual({ a: 1, b: 1 })
    expect(p.round).toBe(2)
  })

  it('a catena: il giro si chiude quando hanno agito tutti, GM compreso', () => {
    let p = newPace('popcorn', pcs)
    p = markActed(p, 'a', ['a', 'b'])
    p = markActed(p, GM_SLOT, ['a', 'b'])
    expect(p.round).toBe(1)
    p = markActed(p, 'b', ['a', 'b'])
    expect(p).toMatchObject({ round: 2, acted: [] })
  })

  it('alternata: dopo un PG tocca al GM, il giro finisce con l\'ultimo PG', () => {
    let p = newPace('alternating', pcs)
    p = markActed(p, 'a', ['a', 'b'])
    expect(p.nextSide).toBe('gm')
    p = markActed(p, GM_SLOT, ['a', 'b'])
    expect(p.nextSide).toBe('pc')
    p = markActed(p, 'b', ['a', 'b'])
    expect(p).toMatchObject({ round: 2, acted: [], nextSide: 'gm' })
  })

  it('ordine fisso: per Agilità con il GM in coda, si scorre e si riordina', () => {
    let p = newPace('fixed', pcs)
    expect(p.order).toEqual(['b', 'a', GM_SLOT])
    p = advanceFixed(advanceFixed(advanceFixed(p)))
    expect(p).toMatchObject({ current: 0, round: 2 })
    p = moveInOrder(p, 0, 1)
    expect(p.order).toEqual(['a', 'b', GM_SLOT])
    expect(p.current).toBe(1)
  })

  it('PG aggiunti a scontro iniziato ricevono gettoni e un posto nell\'ordine', () => {
    const p = syncPace(newPace('fixed', pcs, 2), ['a', 'b', 'c'])
    expect(p.tokens.c).toBe(2)
    expect(p.order).toEqual(['b', 'a', GM_SLOT, 'c'])
    expect(syncPace({ ...p, order: ['a', 'gm-4'] }, ['a']).order).toEqual(['a', 'gm-4'])
  })
})

describe('regole opzionali', () => {
  it('distanze precise', () => {
    expect(rangeWithGrid('Ravvicinata', 'Close', true)).toBe('Ravvicinata (6 caselle)')
    expect(rangeWithGrid('Ravvicinata', 'Close', false)).toBe('Ravvicinata')
  })

  it('monete d\'oro con riporto e manciate che non perdono le monete', () => {
    expect(addCoins({ handfuls: 0, bags: 0, chests: 0, coins: 9 }, 1)).toEqual({ handfuls: 1, bags: 0, chests: 0, coins: 0 })
    expect(addCoins({ handfuls: 1, bags: 0, chests: 0 }, -1)).toEqual({ handfuls: 0, bags: 0, chests: 0, coins: 9 })
    expect(addGold({ handfuls: 1, bags: 0, chests: 0, coins: 3 }, 1)).toEqual({ handfuls: 2, bags: 0, chests: 0, coins: 3 })
    expect(goldLabel({ handfuls: 2, bags: 1, chests: 0, coins: 1 })).toBe('1 sacco, 2 manciate, 1 moneta')
  })

  it('tiro del fato con soglia', () => {
    expect(rollFate('fear', 4, () => 0.2)).toEqual({ die: 'fear', value: 3, hit: true })
    expect(rollFate('hope', undefined, () => 0.99)).toEqual({ die: 'hope', value: 12 })
  })
})
