import { describe, expect, it } from 'vitest'
import { newPc } from '../store/useStore.ts'
import type { Companion, PC } from '../types.ts'
import { companionAttack, companionDamage, companionEvasion, companionHopeBonus, companionRest, companionStressMax, companionTakesHit, isBeastbound, newCompanion, upgradeSlots } from './companion.ts'

const comp = (patch: Partial<Companion> = {}): Companion => ({ ...newCompanion(), name: 'Zanna', ...patch })

describe('compagno del Ranger Ferale', () => {
  it('solo il Ranger Ferale (nome italiano o inglese)', () => {
    expect(isBeastbound({ classId: 'ranger', subclass: 'Ferale' })).toBe(true)
    expect(isBeastbound({ classId: 'ranger', subclass: 'Beastbound' })).toBe(true)
    expect(isBeastbound({ classId: 'ranger', subclass: 'Apripista' })).toBe(false)
    expect(isBeastbound({ classId: 'druid', subclass: 'Ferale' })).toBe(false)
  })

  it('al livello 1: Evasione 10, 3 Stress, d6 in Mischia; le opzioni li aumentano', () => {
    const c = comp()
    expect([companionEvasion(c), companionStressMax(c)]).toEqual([10, 3])
    expect(companionAttack(c)).toEqual({ die: 'd6', range: 'Melee', rangeName: 'Mischia' })
    const up = comp({ upgrades: ['aware', 'resilient', 'resilient', 'vicious', 'vicious'], viciousDie: 1 })
    expect([companionEvasion(up), companionStressMax(up)]).toEqual([12, 5])
    // un «Feroce» al dado (d8), l'altro alla portata (Prossima)
    expect(companionAttack(up)).toEqual({ die: 'd8', range: 'Very Close', rangeName: 'Prossima' })
    expect(companionDamage(up, 2)).toBe('2d8')
  })

  it('i danni diventano Stress; all’ultimo esce di scena e torna al riposo con 1 Stress in meno', () => {
    let c = comp({ stressMarked: 1 })
    c = companionTakesHit(c)
    expect(c).toMatchObject({ stressMarked: 2, away: false })
    c = companionTakesHit(c)
    expect(c).toMatchObject({ stressMarked: 3, away: true })
    expect(companionTakesHit(c)).toBe(c)
    expect(companionRest(c, 0)).toMatchObject({ stressMarked: 2, away: false })
    // la mossa di riposo del PG che toglie 2 Stress li toglie anche al compagno
    expect(companionRest(comp({ stressMarked: 2 }), 2)).toMatchObject({ stressMarked: 0 })
  })

  it('opzioni disponibili: una per livello oltre il primo, più Specializzazione e Maestria', () => {
    const pc = { ...newPc(), classId: 'ranger', subclass: 'Ferale', level: 4 } as PC
    expect(upgradeSlots(pc)).toBe(3)
    expect(upgradeSlots({ ...pc, subclassStage: 'specialization' })).toBe(4)
    expect(upgradeSlots({ ...pc, subclassStage: 'mastery' })).toBe(6)
  })

  it('Luce nell’Oscurità: una Speranza in più', () => {
    const pc = { ...newPc(), classId: 'ranger', subclass: 'Ferale' } as PC
    expect(companionHopeBonus({ ...pc, companion: comp() })).toBe(0)
    expect(companionHopeBonus({ ...pc, companion: comp({ upgrades: ['light'] }) })).toBe(1)
  })
})
