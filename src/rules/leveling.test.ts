import { describe, expect, it } from 'vitest'
import { newPc } from '../store/useStore.ts'
import type { PC } from '../types.ts'
import { applyLevelUp, levelUpProblems, remaining, subclassStage, tiersFor, type LevelUpChoices } from './leveling.ts'
import { sanitizePc } from './pcSheet.ts'

const base = (over: Partial<PC> = {}): PC => ({ ...newPc(), level: 1, proficiency: 1, hpMax: 6, stressMax: 6, evasionBonus: 0, experiences: [{ name: 'Guida', bonus: 2 }, { name: 'Ladra', bonus: 2 }], ...over })
const none: LevelUpChoices = { newExperience: 'Cartografa', traits: [[], []], experiences: [] }

describe('salire di livello', () => {
  it('tappa del livello 2: Competenza, nuova Esperienza e due avanzamenti', () => {
    const pc = base()
    const choices = { ...none, traits: [['agility', 'strength']] } as LevelUpChoices
    const picks = [
      { tier: 2 as const, id: 'traits' as const },
      { tier: 2 as const, id: 'hp' as const },
    ]
    expect(levelUpProblems(pc, picks, choices)).toEqual([])
    const { patch } = applyLevelUp(pc, picks, choices)
    expect(patch).toMatchObject({ level: 2, proficiency: 2, hpMax: 7, markedTraits: ['agility', 'strength'] })
    expect(patch.experiences?.at(-1)).toEqual({ name: 'Cartografa', bonus: 2 })
    expect(patch.traits?.agility).toBe(pc.traits.agility + 1)
  })

  it('tratti marcati non si riaumentano; al livello 5 si liberano', () => {
    const pc = base({ level: 3, markedTraits: ['agility'] })
    const picks = [{ tier: 2 as const, id: 'traits' as const }, { tier: 2 as const, id: 'evasion' as const }]
    expect(levelUpProblems(pc, picks, { ...none, traits: [['agility', 'finesse']] })).toContain('Uno dei tratti scelti è già marcato.')
    const at4 = base({ level: 4, markedTraits: ['agility'] })
    expect(levelUpProblems(at4, picks, { ...none, traits: [['agility', 'finesse']] })).toEqual([])
    expect(applyLevelUp(at4, picks, { ...none, traits: [['agility', 'finesse']] }).patch.markedTraits).toEqual(['agility', 'finesse'])
  })

  it('Competenza vale due scelte e non esiste al rango 2', () => {
    const at4 = base({ level: 4 })
    expect(tiersFor(5)).toEqual([2, 3])
    expect(remaining([], [], 2, 'proficiency')).toBe(0)
    expect(levelUpProblems(at4, [{ tier: 3, id: 'proficiency' }], none)).toEqual([])
    expect(applyLevelUp(at4, [{ tier: 3, id: 'proficiency' }], none).patch.proficiency).toBe(3)
  })

  it('sottoclasse potenziata e multiclasse si escludono nello stesso rango; caselle esaurite', () => {
    const taken = [{ tier: 3 as const, id: 'subclass' as const, level: 6 }]
    expect(remaining(taken, [], 3, 'multiclass')).toBe(0)
    expect(remaining(taken, [], 4, 'multiclass')).toBe(1)
    const hp = [2, 3].map((level) => ({ tier: 2 as const, id: 'hp' as const, level }))
    expect(remaining(hp, [], 2, 'hp')).toBe(0)
  })

  it('Esperienze: +1 a due diverse, compresa quella nuova della tappa', () => {
    const pc = base({ level: 1 })
    const picks = [{ tier: 2 as const, id: 'experiences' as const }, { tier: 2 as const, id: 'stress' as const }]
    expect(levelUpProblems(pc, picks, { ...none, experiences: [0] })).toContain('Scegli due Esperienze diverse da migliorare.')
    const { patch } = applyLevelUp(pc, picks, { ...none, experiences: [0, 2] })
    expect(patch.experiences?.map((e) => e.bonus)).toEqual([3, 2, 3])
    expect(patch.stressMax).toBe(7)
  })
})

describe('stadio della sottoclasse', () => {
  const adv = (n: number) => Array.from({ length: n }, (_, i) => ({ tier: 3 as const, id: 'subclass' as const, level: 5 + i }))
  it('base, poi uno stadio per ogni carta potenziata, mai oltre la maestria', () => {
    expect(subclassStage({})).toBe('foundation')
    expect(subclassStage({ advancements: adv(1) })).toBe('specialization')
    expect(subclassStage({ advancements: adv(2) })).toBe('mastery')
    expect(subclassStage({ advancements: adv(3) })).toBe('mastery')
  })
  it('lo stadio scritto a mano vince; un valore estraneo da un file importato si scarta', () => {
    expect(subclassStage({ advancements: adv(0), subclassStage: 'mastery' })).toBe('mastery')
    const pc = sanitizePc({ ...newPc(), name: 'Aria', subclassStage: 'leggendario' }) as PC
    expect(pc.subclassStage).toBeUndefined()
    expect((sanitizePc({ ...newPc(), name: 'Aria', subclassStage: 'specialization' }) as PC).subclassStage).toBe('specialization')
  })
})
