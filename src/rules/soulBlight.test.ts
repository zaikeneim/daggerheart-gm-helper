import { describe, expect, it } from 'vitest'
import type { Combat } from '../types.ts'
import { makeInstance, newPc } from '../store/core.ts'
import { blankAdversary } from '../store/factories.ts'
import { emptyCampaign } from './campaign.ts'
import { resolveSoulBlight, soulBlightAvailable, soulBlightTemplates, type SoulBlightRequest } from './soulBlight.ts'

const templates = () => ['Zombi Traballante', 'Zombi Corpulento'].map((name, i) => ({ ...blankAdversary(), id: `t${i}`, name, hp: 5, stress: 3, difficulty: 12, damage: '1d6' }))
const state = () => ({
  campaign: { ...emptyCampaign(), frame: { id: 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' as const } },
  pcs: [{ ...newPc(), id: 'p', name: 'Vittima inventata', dead: true }],
  combat: { id: 'c', name: 'Scena inventata', startedAt: 10, environment: null, adversaries: [makeInstance(templates()[0], 'Preesistente')], gmActivations: 2, spotlightOwnerId: 'old' } as Combat | null,
  fear: 4, adversaries: templates(),
})
const request = (patch: Partial<SoulBlightRequest> = {}): SoulBlightRequest => ({ source: { kind: 'pc', id: 'p' }, form: 'shambling', templateId: 't0', confirmed: true, ...patch })

describe('Piaga dell’Anima', () => {
  it('spende una Paura e aggiunge il Traballante senza modificare vittima o scontro preesistente', () => {
    const s = state(), before = structuredClone(s), result = resolveSoulBlight(s, request())
    expect(result.fear).toBe(3); expect(result.combat?.adversaries).toHaveLength(2)
    expect(result.combat?.adversaries[0]).toBe(s.combat!.adversaries[0])
    expect({ ...result.combat, adversaries: s.combat!.adversaries }).toEqual(s.combat)
    expect(result.combat?.adversaries[1]).toMatchObject({ label: 'Vittima inventata · Zombi Traballante', template: s.adversaries[0], hpMarked: 0, stressMarked: 0, defeated: false, acted: false, tokens: 0 })
    expect(s).toEqual(before); expect(result.note).toContain('spese 1 Paure')
  })
  it('PNG umanoide: Corpulento costa due Paure e usa esattamente il profilo scelto', () => {
    const s = state(), result = resolveSoulBlight(s, request({ source: { kind: 'npc', name: '  PNG inventato  ' }, form: 'hulking', templateId: 't1' }))
    expect(result.fear).toBe(2); expect(result.combat?.adversaries[1].template).toBe(s.adversaries[1])
    expect(result.combat?.adversaries[1].label).toBe('PNG inventato · Zombi Corpulento')
  })
  it('Paura insufficiente o malformata blocca prima della creazione', () => {
    for (const fear of [0, 1, -1, 1.5, NaN, 13]) expect(resolveSoulBlight({ ...state(), fear }, request({ form: 'hulking', templateId: 't1' })).combat).toBeUndefined()
    expect(resolveSoulBlight({ ...state(), fear: 2 }, request({ form: 'hulking', templateId: 't1' })).fear).toBe(0)
  })
  it('richiede morte effettiva del PG, ID unico e nome PNG', () => {
    const s = state()
    expect(resolveSoulBlight({ ...s, pcs: [{ ...s.pcs[0], dead: false, unconscious: true, hpMarked: 6 }] }, request()).combat).toBeUndefined()
    expect(resolveSoulBlight({ ...s, pcs: [s.pcs[0], s.pcs[0]] }, request()).combat).toBeUndefined()
    expect(resolveSoulBlight(s, request({ source: { kind: 'pc', id: 'missing' } })).combat).toBeUndefined()
    expect(resolveSoulBlight(s, request({ source: { kind: 'npc', name: ' ' } })).combat).toBeUndefined()
  })
  it('modello, scontro e conferma sono obbligatori', () => {
    const s = state()
    expect(resolveSoulBlight({ ...s, campaign: emptyCampaign() }, request()).combat).toBeUndefined()
    expect(resolveSoulBlight({ ...s, combat: null }, request()).combat).toBeUndefined()
    expect(resolveSoulBlight(s, request({ confirmed: false })).combat).toBeUndefined()
    for (const id of ['the-age-of-umbra', 'imp-frame-l-era-di-umbra', 'imp~core~frame-the-age-of-umbra']) expect(soulBlightAvailable({ ...s.campaign, frame: { ...s.campaign.frame, id } })).toBe(true)
  })
  it('profili mancanti, ambigui per ID o della forma errata non spendono Paura', () => {
    const s = state()
    expect(resolveSoulBlight({ ...s, adversaries: [] }, request()).combat).toBeUndefined()
    expect(resolveSoulBlight({ ...s, adversaries: [s.adversaries[0], s.adversaries[0]] }, request()).combat).toBeUndefined()
    expect(resolveSoulBlight(s, request({ templateId: 't1' })).combat).toBeUndefined()
  })
  it('cerca nomi precisi, senza selezionare arbitrariamente uno dei duplicati', () => {
    const t = templates()[0], library = [t, { ...t, id: 'other' }, { ...t, name: 'Shambling Zombie', id: 'english' }, { ...t, name: 'Zombi Traballante Potenziato', id: 'variant' }]
    expect(soulBlightTemplates(library, 'shambling').map((x) => x.id)).toEqual(['t0', 'other', 'english'])
    expect(soulBlightTemplates(library, 'hulking')).toEqual([])
  })
  it('due morti distinte creano istanze distinte senza aprire attivazioni o cambiare i profili', () => {
    const s = state(), first = resolveSoulBlight(s, request()), second = resolveSoulBlight({ ...s, combat: first.combat!, fear: first.fear! }, request({ source: { kind: 'npc', name: 'Seconda vittima' } }))
    expect(second.combat?.adversaries).toHaveLength(3)
    expect(second.combat?.adversaries[1].id).not.toBe(second.combat?.adversaries[2].id)
    expect(second.combat?.adversaries[2].activationOpen).toBeUndefined(); expect(second.fear).toBe(2)
  })
})
