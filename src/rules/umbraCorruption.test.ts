import { describe, expect, it } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { umbraCorruptionOutcome } from './umbraCorruption.ts'

const campaign = (id = 'imp-frame-l-era-di-umbra'): Campaign => ({ ...emptyCampaign(), frame: { id, name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const pc = (): PC => ({ ...newPc(), scars: 6, hope: 0, dead: false })

describe('ultima casella Speranza nell’Era di Umbra', () => {
  it('distingue la corruzione dalla morte senza mutare la scheda o creare avversari', () => {
    const p = pc(), c = campaign(), before = structuredClone([p, c])
    expect(umbraCorruptionOutcome(p, c)).toContain('cede all’Umbra')
    expect([p, c]).toEqual(before)
    expect(p.dead).toBe(false)
  })
  it('riconosce anche il modello canonico, non soltanto quello importato', () => {
    expect(umbraCorruptionOutcome(pc(), campaign('the-age-of-umbra'))).toContain('lascia per sempre il gruppo')
  })
  it('Speranza spesa a zero e cicatrici parziali non costituiscono corruzione', () => {
    for (const scars of [0, 4, 5]) expect(umbraCorruptionOutcome({ ...pc(), scars }, campaign())).toBeNull()
  })
  it('non inventa corruzione in altri modelli, per un morto o con dati non validi', () => {
    expect(umbraCorruptionOutcome(pc(), campaign('other'))).toBeNull()
    expect(umbraCorruptionOutcome({ ...pc(), dead: true }, campaign())).toBeNull()
    for (const scars of [-1, 5.5, 7, NaN]) expect(umbraCorruptionOutcome({ ...pc(), scars }, campaign())).toBeNull()
  })
  it('rispetta una casella aggiuntiva di Luce nell’Oscurità ancora disponibile', () => {
    const p: PC = { ...pc(), classId: 'ranger', subclass: 'Ferale', companion: { name: 'Compagno inventato', species: 'Creatura', experiences: [], attack: 'Attacco', damageType: 'phy', stressMarked: 0, upgrades: ['light'], viciousDie: 0, away: false } }
    expect(umbraCorruptionOutcome(p, campaign())).toBeNull()
  })
})
