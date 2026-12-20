import { describe, expect, it } from 'vitest'
import { addZone, distanceBetween, moveTo, newStage, removeZone, setDistance, stageSummary, syncStage, toggleAirborne, toggleEngaged } from './stage.ts'

let n = 0
const id = () => `z${n++}`

describe('teatro della mente a zone', () => {
  it('distanze per differenza di zona e mischia', () => {
    n = 0
    let s = newStage(['a', 'b'], ['o'], id)
    expect(distanceBetween(s, 'a', 'b')).toBe('Very Close')
    expect(distanceBetween(s, 'a', 'o')).toBe('Close')
    s = moveTo(s, 'o', 'z2')
    expect(distanceBetween(s, 'a', 'o')).toBe('Far')
    s = addZone(s, 'z3')
    s = moveTo(s, 'o', 'z3')
    expect(distanceBetween(s, 'a', 'o')).toBe('Very Far')
  })

  it('ingaggiare sposta nella zona del bersaglio; muoversi sgancia', () => {
    n = 0
    let s = newStage(['a'], ['o', 'p'], id)
    s = toggleEngaged(s, 'a', 'o')
    expect(s.where.a).toBe(s.where.o)
    expect(distanceBetween(s, 'a', 'o')).toBe('Melee')
    s = toggleEngaged(s, 'a', 'p')
    expect(s.engaged).toHaveLength(2)
    s = moveTo(s, 'a', 'z0')
    expect(s.engaged).toEqual([])
    s = toggleEngaged(toggleEngaged(s, 'a', 'o'), 'a', 'o')
    expect(s.engaged).toEqual([])
  })

  it('sincronizza partecipanti, non elimina zone occupate e riassume', () => {
    n = 0
    let s = newStage(['a'], ['o'], id)
    s = syncStage(s, ['a', 'b'], [])
    expect(s.where).toEqual({ a: 'z0', b: 'z0' })
    expect(removeZone(s, 'z0')).toBe(s)
    expect(removeZone(s, 'z2').zones).toHaveLength(2)
    s = { ...s, zones: s.zones.map((z) => (z.id === 'z0' ? { ...z, feature: 'tavoli rovesciati' } : z)) }
    expect(stageSummary(s, (x) => x.toUpperCase())[0]).toBe('Dove sono i PG — tavoli rovesciati: A, B.')
  })

  it('assegna una distanza simmetrica a ogni coppia senza cambiare le altre', () => {
    n = 0
    let s = newStage(['a', 'b'], ['o'], id)
    s = setDistance(s, 'a', 'o', 'Very Far')
    expect(distanceBetween(s, 'o', 'a')).toBe('Very Far')
    expect(distanceBetween(s, 'b', 'o')).toBe('Close')
    expect(stageSummary(s, (x) => x.toUpperCase())).toContain('A ↔ O: Remota (assegnata).')
    s = setDistance(s, 'o', 'a', null)
    expect(distanceBetween(s, 'a', 'o')).toBe('Close')
  })

  it('la mischia è esplicita; lo spostamento ricalcola le distanze del partecipante', () => {
    n = 0
    let s = newStage(['a', 'b'], ['o'], id)
    s = setDistance(s, 'a', 'o', 'Melee')
    expect(distanceBetween(s, 'o', 'a')).toBe('Melee')
    s = setDistance(s, 'a', 'o', 'Far')
    expect(distanceBetween(s, 'a', 'o')).toBe('Far')
    s = setDistance(s, 'a', 'b', 'Very Far')
    s = moveTo(s, 'a', 'z2')
    expect(distanceBetween(s, 'a', 'o')).toBe('Close')
    expect(distanceBetween(s, 'a', 'b')).toBe('Far')
    expect(s.ranges).toEqual({})
  })

  it('mostra il volo e rimuove stato e distanze dei partecipanti usciti', () => {
    n = 0
    let s = newStage(['a'], ['o'], id)
    s = toggleAirborne(s, 'o')
    s = setDistance(s, 'a', 'o', 'Far')
    expect(stageSummary(s, (x) => x.toUpperCase()).join(' ')).toContain('O (in volo)')
    s = syncStage(s, ['a'], [])
    expect(s.airborne).toEqual([])
    expect(s.ranges).toEqual({})
  })

  it('ignora chiavi di distanza non valide in un backup', () => {
    n = 0
    const s = newStage(['a'], ['o'], id)
    const damaged = { ...s, ranges: { 'non-json': 'Far' as const, '["a","o"]': 'Close' as const } }
    expect(stageSummary(damaged, (x) => x.toUpperCase())).toContain('A ↔ O: Ravvicinata (assegnata).')
  })
})
