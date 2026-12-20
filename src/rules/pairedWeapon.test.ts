import { describe, expect, it } from 'vitest'
import type { PC, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { pairedWeaponAvailable, preparePairedWeapon } from './pairedWeapon.ts'

const fixed = (n: number, head = 'Accoppiato') => `${head}: +${n} al danno dell'arma primaria contro bersagli entro distanza di Mischia.`
const formula = "Accoppiato: Ottenete un bonus pari a 1 + il vostro rango al danno dell'arma primaria contro i bersagli entro distanza di Mischia."
const weapon = (patch: Partial<Weapon> = {}): Weapon => ({ id: 'primary', name: 'Arma inventata', category: 'primary', source: 'custom', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8+3', damageType: 'phy', burden: 1, feature: '', ...patch })
const secondary = (patch: Partial<Weapon> = {}) => weapon({ id: 'secondary', category: 'secondary', feature: fixed(2), ...patch })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'pc', classId: 'guardian', level: 1, hpMax: 6, hpMarked: 0, dead: false, unconscious: false, primaryWeapon: weapon(), secondaryWeapon: secondary(), inventoryWeapons: [], ...patch })

describe('Accoppiata e Accoppiato: danno primario in Mischia', () => {
  it.each([2, 3, 4, 5])('usa il bonus esplicito +%s senza dedurlo dal rango dell’arma', (bonus) => {
    for (const head of ['Accoppiata', 'Accoppiato']) {
      const pc = hero({ secondaryWeapon: secondary({ feature: fixed(bonus, head), tier: 1 }) }), before = structuredClone(pc)
      expect(pairedWeaponAvailable(pc)).toBe(true)
      expect(preparePairedWeapon(pc, 'primary', true)).toEqual({ bonus })
      expect(pc).toEqual(before)
    }
  })

  it.each(['custom', 'import'] as const)('riconosce la proprietà dalla fonte %s senza usare nomi o ID di catalogo', (source) => {
    const pc = hero({ primaryWeapon: weapon({ source }), secondaryWeapon: secondary({ source, name: 'Sorgente inventata' }) })
    expect(preparePairedWeapon(pc, 'primary', true)).toEqual({ bonus: 2 })
    expect(preparePairedWeapon(hero({ secondaryWeapon: secondary({ name: 'Accoppiato', feature: '' }) }), 'primary', true).problem).toBeTruthy()
    expect(preparePairedWeapon(hero({ secondaryWeapon: secondary({ feature: 'Paired: +4 to primary weapon damage to targets within Melee range.' }) }), 'primary', true)).toEqual({ bonus: 4 })
  })

  it.each([[1, 2], [2, 3], [4, 3], [5, 4], [7, 4], [8, 5], [10, 5]])('formula: livello PG%s dà bonus%s indipendente dal rango della secondaria', (level, bonus) => {
    expect(preparePairedWeapon(hero({ level, secondaryWeapon: secondary({ tier: 4, feature: formula }) }), 'primary', true)).toEqual({ bonus })
  })

  it('non applica il bonus senza conferma della Mischia né a un attacco della secondaria o del compagno', () => {
    const pc = hero()
    expect(preparePairedWeapon(pc, 'primary', false)).toEqual({ bonus: 0 })
    expect(preparePairedWeapon(pc, 'secondary', true).problem).toBeTruthy()
    expect(preparePairedWeapon(pc, 'companion', true).problem).toBeTruthy()
    expect(preparePairedWeapon(pc, 'missing', true).problem).toBeTruthy()
  })

  it('richiede armi attive distinte e impugnabili, rispettando il Guerriero anche multiclasse', () => {
    expect(preparePairedWeapon(hero({ primaryWeapon: weapon({ burden: 2 }) }), 'primary', true).problem).toBeTruthy()
    expect(preparePairedWeapon(hero({ classId: 'warrior', primaryWeapon: weapon({ burden: 2 }) }), 'primary', true)).toEqual({ bonus: 2 })
    expect(preparePairedWeapon(hero({ level: 5, multiclass: { classId: 'warrior', subclass: '', spellcastTrait: '' }, primaryWeapon: weapon({ burden: 2 }) }), 'primary', true)).toEqual({ bonus: 2 })
    for (const patch of [{ primaryWeapon: null }, { secondaryWeapon: null }, { secondaryWeapon: secondary({ id: 'primary' }) }, { inventoryWeapons: [weapon()] }, { inventoryWeapons: [secondary()] }, { secondaryWeapon: secondary({ category: 'primary' }) }, { secondaryWeapon: secondary({ burden: 2 }) }]) expect(preparePairedWeapon(hero(patch), 'primary', true).problem).toBeTruthy()
  })

  it('non prende la proprietà da armi in riserva, primaria o oggetti e non duplica pcStats', () => {
    const inactive = hero({ primaryWeapon: weapon({ feature: fixed(5) }), secondaryWeapon: secondary({ feature: '' }), inventoryWeapons: [secondary({ id: 'stowed', feature: fixed(4) })] })
    expect(pairedWeaponAvailable(inactive)).toBe(false)
    expect(preparePairedWeapon(inactive, 'primary', true).problem).toBeTruthy()
    const pc = hero({ primaryWeapon: weapon({ feature: fixed(5) }) })
    expect(preparePairedWeapon(pc, 'primary', true)).toEqual({ bonus: 2 })
    expect(pcStats(pc).damageBonus).toBe(0)
    expect(weaponAttack(pc, pc.primaryWeapon!).damage).toBe('1d8+3')
  })

  it.each(['', fixed(1), fixed(6), 'Accoppiato: bonus variabile in Mischia.', `${fixed(2)} Altro: +3 danni.`, 'Accoppiato: +2 al danno della secondaria contro bersagli entro distanza di Mischia.', fixed(2).replace('Mischia', 'Lontana')])('rifiuta proprietà assente, ambigua o non verificata: %s', (feature) => {
    const pc = hero({ secondaryWeapon: secondary({ feature }) })
    expect(pairedWeaponAvailable(pc)).toBe(false)
    expect(preparePairedWeapon(pc, 'primary', true)).toMatchObject({ bonus: 0, problem: expect.any(String) })
  })

  it('rifiuta PG incapace, maledetto o in Forma Bestiale e dati malformati', () => {
    const patches: Partial<PC>[] = [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMax: NaN }, { level: 0 }, { level: 11 }, { level: 1.5 }, { hf: { curse: 'petrified' } }, { hf: { curse: 'weredrake' } }, { beastform: {} as NonNullable<PC['beastform']> }, { inventoryWeapons: null as unknown as Weapon[] }, { hf: null as unknown as PC['hf'] }, { secondaryWeapon: secondary({ feature: null as unknown as string }) }]
    for (const patch of patches) {
      const pc = hero(patch)
      expect(pairedWeaponAvailable(pc)).toBe(false)
      expect(preparePairedWeapon(pc, 'primary', true).problem).toBeTruthy()
    }
    expect(preparePairedWeapon(hero(), 'primary', null as unknown as boolean).problem).toBeTruthy()
    expect(preparePairedWeapon(null as unknown as PC, 'primary', true).problem).toBeTruthy()
  })
})
