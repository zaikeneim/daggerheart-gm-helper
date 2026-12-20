import { describe, expect, it, vi } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { lineOfSightAvailable, prepareLineOfSight } from './lineOfSight.ts'

const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'imp-frame-il-colosso-delle-terre-aride', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Tiratore inventato', hope: 4, hpMax: 6, hpMarked: 1, primaryWeapon: { id: 'w', name: 'Arma inventata', category: 'primary', tier: 1, trait: 'Agility', range: 'Far', damage: 'd6', damageType: 'phy', burden: 2, feature: '', source: 'custom' }, ...patch })

describe('Linea di Tiro del Fucile', () => {
  it('prepara due Speranze e una fonte di vantaggio senza pagare, tirare o mutare gli ingressi', () => {
    const pc = hero(), state = campaign(), before = structuredClone([pc, state]), rng = vi.spyOn(Math, 'random')
    try {
      expect(prepareLineOfSight(pc, state, 'w', true)).toEqual({ hopeCost: 2, advantage: 1 })
      expect([pc, state]).toEqual(before); expect(rng).not.toHaveBeenCalled()
    } finally { rng.mockRestore() }
  })
  it('senza scelta esplicita conserva il flusso ordinario anche con un altro modello o dati estranei', () => {
    expect(prepareLineOfSight(hero({ hope: NaN, dead: true, primaryWeapon: null }), emptyCampaign(), '', false)).toEqual({ hopeCost: 0, advantage: 0 })
  })
  it('non deduce la caratteristica dal nome o dal testo dell’arma', () => {
    const pc = hero(); pc.primaryWeapon = { ...pc.primaryWeapon!, name: 'Fucile', feature: 'Linea di Tiro: testo inventato' }
    expect(prepareLineOfSight(pc, campaign(), 'w', false)).toEqual({ hopeCost: 0, advantage: 0 })
    expect(prepareLineOfSight(hero(), campaign(), 'w', true)).toEqual({ hopeCost: 2, advantage: 1 })
  })
  it('riconosce il modello canonico e gli alias importati, senza inferire dal solo nome visualizzato', () => {
    const state = campaign()
    for (const id of ['colossus-of-the-drylands', 'imp-frame-il-colosso-delle-terre-aride', 'imp~core~frame-colossus-of-the-drylands']) expect(lineOfSightAvailable({ ...state, frame: { ...state.frame!, id } })).toBe(true)
    expect(lineOfSightAvailable(emptyCampaign())).toBe(false)
    expect(prepareLineOfSight(hero(), { ...state, frame: { ...state.frame!, id: 'other' } }, 'w', true).problem).toBeDefined()
  })
  it('due Speranze esatte bastano e restano intatte durante la preparazione', () => {
    const pc = hero({ hope: 2 })
    expect(prepareLineOfSight(pc, campaign(), 'w', true)).toEqual({ hopeCost: 2, advantage: 1 }); expect(pc.hope).toBe(2)
  })
  it('Speranza insufficiente o malformata non produce un costo o un vantaggio applicabile', () => {
    for (const hope of [0, 1, -1, 1.5, NaN, Infinity]) expect(prepareLineOfSight(hero({ hope }), campaign(), 'w', true)).toMatchObject({ hopeCost: 0, advantage: 0, problem: expect.any(String) })
  })
  it('richiede la primaria a due mani effettivamente equipaggiata e un identificatore unico', () => {
    const pc = hero(), weapon = pc.primaryWeapon!
    for (const patch of [{ primaryWeapon: null }, { primaryWeapon: { ...weapon, category: 'secondary' as const } }, { primaryWeapon: { ...weapon, burden: 1 as const } }, { secondaryWeapon: { ...weapon, category: 'secondary' as const } }, { inventoryWeapons: [weapon] }]) expect(prepareLineOfSight(hero(patch), campaign(), 'w', true).problem).toBeDefined()
    for (const id of ['', ' ', 'missing']) expect(prepareLineOfSight(pc, campaign(), id, true).problem).toBeDefined()
  })
  it('identificatori importati uguali a proprietà del prototipo non usano lookup ereditati', () => {
    const pc = hero()
    for (const id of ['constructor', '__proto__']) expect(prepareLineOfSight({ ...pc, primaryWeapon: { ...pc.primaryWeapon!, id } }, campaign(), id, true)).toEqual({ hopeCost: 2, advantage: 1 })
  })
  it('morte, incoscienza, ultimo PF e tracce PF incoerenti bloccano senza effetti', () => {
    for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMarked: -1 }, { hpMarked: 0.5 }, { hpMarked: NaN }, { hpMax: 0 }, { hpMax: Infinity }]) expect(prepareLineOfSight(hero(patch), campaign(), 'w', true).problem).toBeDefined()
  })
  it('la Forma Bestiale impedisce l’uso dell’arma, lasciando disponibile il tiro ordinario senza la scelta', () => {
    const pc = hero({ beastform: { name: 'Forma inventata', formIds: ['f'], tier: 1, kind: 'standard', traitBonuses: {}, evasion: 0, thresholds: 0, damageBonus: 0, attack: null, advantages: [], features: [], fragile: false, since: 1 } })
    expect(prepareLineOfSight(pc, campaign(), 'w', true).problem).toContain('Forma Bestiale')
    expect(prepareLineOfSight(pc, campaign(), 'w', false)).toEqual({ hopeCost: 0, advantage: 0 })
  })
  it('una conferma runtime non booleana non abilita la capacità', () => {
    for (const confirmed of ['yes', 1, null, undefined]) expect(prepareLineOfSight(hero(), campaign(), 'w', confirmed as unknown as boolean)).toMatchObject({ hopeCost: 0, advantage: 0, problem: expect.any(String) })
  })
})
