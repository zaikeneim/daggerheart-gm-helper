import { describe, expect, it, vi } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { resolveHfQuick } from './hopeFearQuick.ts'
import { combinedDamage } from './cooperation.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-l-era-di-umbra', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const wolf = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Lupo inventato', coreRules: 'manual', classId: 'assassin', subclass: 'Gilda degli Avvelenatori', scars: 3, stressMarked: 5, stressMax: 6, hf: { transformation: 'werewolf', wolfForm: true }, ...patch })

describe('ultimi percorsi di danno Umbra', () => {
  it('Composti Tossici include il bonus della Furia dopo il dado della capacità', () => {
    const rng = vi.fn(() => 0), result = resolveHfQuick(wolf(), { kind: 'toxins', confirmed: true }, rng, () => 'id', campaign())
    expect(result.note).toContain('Furia Ululante: 4 danni fisici')
    expect(result.note).toContain('+3 dalle Cicatrici incluso'); expect(rng).toHaveBeenCalledTimes(2)
  })
  it('Cicatrici non valide bloccano anche il dado della capacità che precede la Furia', () => {
    const rng = vi.fn(() => 0)
    expect(resolveHfQuick(wolf({ scars: 7 }), { kind: 'toxins', confirmed: true }, rng, () => 'id', campaign()).problem).toContain('Cicatrici')
    expect(rng).not.toHaveBeenCalled()
  })
  it('Combinato critico: un bonus per partecipante, fuori dai massimi critici', () => {
    const result = combinedDamage(['d6', 'd8'], true, 'phy', () => 0, [wolf(), wolf({ id: 'q', scars: 2 })], campaign())
    expect(result?.total).toBe(21)
    expect(result?.rolls.map((r) => r?.bonusFromCrit)).toEqual([6, 8])
  })
})
