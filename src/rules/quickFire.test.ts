import { describe, expect, it, vi } from 'vitest'
import type { Campaign, PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { spendPcCosts } from './effects.ts'
import { prepareQuickFire, quickFireAvailable } from './quickFire.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const weapon = (id: string, category: Weapon['category']): Weapon => ({ id, category, name: `Arma inventata ${id}`, tier: 1, trait: 'Finesse', range: 'Far', damage: 'd6+1', damageType: 'phy', burden: 1, feature: '', source: 'custom' })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Inventato', classId: 'wizard', hope: 4, hpMax: 6, hpMarked: 1, primaryWeapon: weapon('primary', 'primary'), secondaryWeapon: weapon('secondary', 'secondary'), ...patch })

describe('Tiro Rapido', () => {
  it('rispetta la deroga di impugnatura del Guerriero, anche multiclasse', () => {
    for (const pc of [hero({ classId: 'warrior' }), hero({ multiclass: { classId: 'warrior', subclass: '', spellcastTrait: '' } })]) {
      pc.primaryWeapon = { ...pc.primaryWeapon!, burden: 2 }
      expect(prepareQuickFire(pc, campaign(), 'secondary', 'primary', true)).toMatchObject({ hopeCost: 2, damageBonus: 4 })
      expect(pc.primaryWeapon.burden).toBe(2)
    }
  })
  it('prepara costo2 e bonus4 legati a due armi distinte senza spesa, mutazioni o dadi', () => {
    const pc = hero(), state = campaign(), before = structuredClone([pc, state]), rng = vi.spyOn(Math, 'random')
    try {
      expect(prepareQuickFire(pc, state, 'secondary', 'primary', true)).toEqual({ hopeCost: 2, damageBonus: 4, sourceId: 'secondary', targetId: 'primary' })
      expect([pc, state]).toEqual(before)
      expect(rng).not.toHaveBeenCalled()
    } finally { rng.mockRestore() }
  })

  it('la scelta è esplicita anche con nomi e testo corrispondenti; disattivata non concede un bonus', () => {
    const pc = hero({ secondaryWeapon: { ...weapon('secondary', 'secondary'), name: 'Pistola di Piccolo Calibro', feature: 'Tiro Rapido: 2 Speranze' } })
    expect(prepareQuickFire(pc, campaign(), 'secondary', 'primary', false)).toEqual({ hopeCost: 0, damageBonus: 0 })
    expect(prepareQuickFire(hero({ dead: true, primaryWeapon: null, hope: NaN }), emptyCampaign(), '', '', false)).toEqual({ hopeCost: 0, damageBonus: 0 })
  })

  it('riconosce gli alias canonici del modello e non il nome libero', () => {
    const state = campaign()
    for (const id of ['colossus-of-the-drylands', 'imp-frame-il-colosso-delle-terre-aride', 'imp~core~frame-colossus-of-the-drylands']) expect(quickFireAvailable({ ...state, frame: { ...state.frame!, id } })).toBe(true)
    expect(prepareQuickFire(hero(), emptyCampaign(), 'secondary', 'primary', true).problem).toContain('Colosso')
    expect(quickFireAvailable({ ...state, frame: { ...state.frame!, id: 'other', name: 'Il Colosso delle Terre Aride' } })).toBe(false)
  })

  it('richiede la coppia equipaggiata e due mani complessive, mai un’arma riposta o una sorgente duplicata', () => {
    for (const patch of [
      { primaryWeapon: null }, { secondaryWeapon: null },
      { primaryWeapon: { ...weapon('primary', 'primary'), burden: 2 as const } },
      { secondaryWeapon: { ...weapon('secondary', 'secondary'), burden: 2 as const } },
      { primaryWeapon: weapon('primary', 'secondary') }, { secondaryWeapon: weapon('secondary', 'primary') },
      { secondaryWeapon: weapon('primary', 'secondary') }, { inventoryWeapons: [weapon('primary', 'primary')] },
      { inventoryWeapons: [weapon('secondary', 'secondary')] },
    ]) expect(prepareQuickFire(hero(patch), campaign(), 'secondary', 'primary', true).problem).toBeDefined()
    for (const [secondary, primary] of [['missing', 'primary'], ['secondary', 'missing'], ['', 'primary'], ['secondary', ' ']]) expect(prepareQuickFire(hero(), campaign(), secondary, primary, true).problem).toBeDefined()
  })

  it('non riduce il costo per classi che modificano esclusivamente il Tiro Combinato', () => {
    const pc = hero({ classId: 'warrior', subclass: 'Chiamata del Coraggio', subclassStage: 'mastery', hope: 2, proficiency: 6 })
    expect(prepareQuickFire(pc, campaign(), 'secondary', 'primary', true)).toMatchObject({ hopeCost: 2, damageBonus: 4 })
  })

  it('mantiene il bonus fisso e il danno originale della primaria, anche magica', () => {
    const pc = hero({ primaryWeapon: { ...weapon('primary', 'primary'), damage: 'd10+7', damageType: 'mag' }, proficiency: 5 }), before = structuredClone(pc)
    expect(prepareQuickFire(pc, campaign(), 'secondary', 'primary', true).damageBonus).toBe(4)
    expect(pc).toEqual(before)
  })

  it('Speranza insufficiente o non intera impedisce costo e bonus', () => {
    for (const hope of [0, 1, -1, 1.5, NaN, Infinity]) expect(prepareQuickFire(hero({ hope }), campaign(), 'secondary', 'primary', true)).toMatchObject({ hopeCost: 0, damageBonus: 0, problem: expect.any(String) })
  })

  it('il costo si somma alle Esperienze senza usare il futuro premio di Speranza', () => {
    const pc = hero({ hope: 2 }), prepared = prepareQuickFire(pc, campaign(), 'secondary', 'primary', true)
    expect(spendPcCosts(pc, { hope: prepared.hopeCost + 1 }, 0).problem).toContain('Speranza')
    expect(pc.hope).toBe(2)
  })

  it('morte, incoscienza, ultimo PF, tracce incoerenti e Forma Bestiale impediscono l’uso', () => {
    const form: PC['beastform'] = { name: 'Forma inventata', formIds: ['f'], tier: 1, kind: 'standard', traitBonuses: {}, evasion: 0, thresholds: 0, damageBonus: 0, attack: null, advantages: [], features: [], fragile: false, since: 1 }
    for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMarked: -1 }, { hpMax: 0 }, { hpMarked: NaN }, { beastform: form }]) expect(prepareQuickFire(hero(patch), campaign(), 'secondary', 'primary', true).problem).toBeDefined()
  })

  it('una conferma non booleana non applica Tiro Rapido', () => {
    for (const value of [1, 'yes', null, undefined]) expect(prepareQuickFire(hero(), campaign(), 'secondary', 'primary', value as unknown as boolean)).toMatchObject({ hopeCost: 0, damageBonus: 0, problem: expect.any(String) })
  })
})
