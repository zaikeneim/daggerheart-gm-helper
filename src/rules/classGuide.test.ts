import { describe, expect, it } from 'vitest'
import { CLASS_GUIDES } from '../data/classGuides.ts'
import { newPc, starterArmor } from '../store/useStore.ts'
import type { Armor, LootEntry, PC, Weapon } from '../types.ts'
import { classGuide, guideDefaults, planClassGuide, STARTER_ARMOR_NAME, type GuideChoices, type GuideLibrary } from './classGuide.ts'
import { CLASS_IDS, STARTING_TRAIT_ARRAY } from './constants.ts'
import { pcStats } from './equipment.ts'

const ids = () => {
  let n = 0
  return (p: string) => `${p}-${++n}`
}
const ALL: GuideChoices = { traits: true, equipment: true, inventory: true, potion: 0, classItem: 0 }
const EMPTY: GuideLibrary = { weapons: [], armors: [], loot: [] }
const apply = (pc: PC, lib = EMPTY, choices = ALL) => {
  const plan = planClassGuide(pc, lib, choices, ids())
  return { plan, pc: { ...pc, ...plan.patch } }
}
// voci di compendio inventate: nomi veri, testo di prova
const weapon = (over: Partial<Weapon>): Weapon => ({ id: 'w', name: 'Arma', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8', damageType: 'phy', burden: 1, feature: '', source: 'import', ...over })
const armor = (over: Partial<Armor>): Armor => ({ id: 'a', name: 'Armatura', tier: 1, baseMajor: 5, baseSevere: 11, baseScore: 3, feature: '', source: 'import', ...over })

describe('guida di classe', () => {
  it('ogni classe ufficiale ha la guida e usa la distribuzione standard dei tratti', () => {
    const standard = [...STARTING_TRAIT_ARRAY].sort().join()
    for (const id of CLASS_IDS) {
      const guide = classGuide(id)
      expect(guide, id).not.toBeNull()
      expect(Object.values(guide!.traits).sort().join(), id).toBe(standard)
      expect(guide!.classItems[0]).not.toBe(guide!.classItems[1])
    }
    expect(Object.keys(CLASS_GUIDES).sort()).toEqual([...CLASS_IDS].sort())
    expect(CLASS_GUIDES.witch.note).toBeTruthy()
    expect(classGuide('custom-prova' as PC['classId'])).toBeNull()
    expect(STARTER_ARMOR_NAME).toBe(starterArmor().name)
  })

  it('la Strega segue Agilità 0 della guida inglese ufficiale, senza cambiare automaticamente la scheda', () => {
    const pc = { ...newPc(), classId: 'witch' as const, traits: { agility: 1, strength: -1, finesse: 0, instinct: 2, presence: 1, knowledge: 1 } }
    expect(apply(pc).pc.traits).toEqual({ agility: 0, strength: -1, finesse: 0, instinct: 2, presence: 1, knowledge: 1 })
    expect(pc.traits.agility).toBe(1)
  })

  it('senza manuale: numeri della guida, armatura segnaposto sostituita, inventario iniziale', () => {
    const { plan, pc } = apply(newPc())
    expect(plan.problem).toBeUndefined()
    expect(pc.traits).toEqual({ agility: 2, strength: 1, finesse: 0, instinct: 1, presence: -1, knowledge: 0 })
    expect(pc.primaryWeapon).toMatchObject({ name: 'Spada Lunga', damage: 'd10+3', burden: 2, source: 'custom' })
    expect(pc.armor).toMatchObject({ name: 'Cotta di Maglia', baseMajor: 7, baseSevere: 15, baseScore: 4 })
    expect(pc.storedArmors ?? []).toEqual([])
    // «Pesante» resta un modificatore letto dalle statistiche
    expect(pcStats(pc).evasion).toBe(pcStats({ ...pc, armor: { ...pc.armor!, feature: '' } }).evasion - 1)
    expect(pc.items.map((i) => [i.kind, i.name])).toEqual([
      ['item', 'Torcia'],
      ['item', 'Corda (16 metri)'],
      ['item', 'Provviste di base'],
      ['consumable', 'Pozione di Guarigione Minore'],
      ['item', 'Ritratto di una persona amata'],
    ])
    expect(pc.gold.handfuls).toBe(1)
    expect(plan.steps.every((s) => s.source === 'guide')).toBe(true)
  })

  it('con il manuale importato: voce per nome con il suo testo, oppure per statistiche se il nome è in un’altra lingua', () => {
    const lib: GuideLibrary = {
      weapons: [
        weapon({ id: 'frame', name: 'Spada Lunga', frame: 'Modello inventato', damage: 'd12' }),
        weapon({ id: 'en', name: 'Longsword', damage: 'd10+3', burden: 2, feature: 'Testo inventato.' }),
        weapon({ id: 'stiletto', name: 'Stiletto', category: 'secondary', trait: 'Finesse', feature: 'Accoppiato: testo inventato.' }),
        weapon({ id: 'stocco', name: 'Stocco', trait: 'Presence', feature: 'Rapido: testo inventato.' }),
      ],
      armors: [armor({ id: 'en', name: 'Chainmail Armor', baseMajor: 7, baseSevere: 15, baseScore: 4, feature: 'Heavy: −1 to Evasion' }), armor({ id: 'gamb', name: 'Gambesone', feature: 'Flessibile: +1 all’Evasione' })],
      loot: [{ id: 'l', kind: 'consumable', roll: 8, name: 'Pozione di Recupero Minore', text: 'Testo inventato della pozione.', source: 'import' } satisfies LootEntry],
    }
    const warrior = apply(newPc(), lib, { ...ALL, potion: 1, classItem: 1 })
    expect(warrior.pc.primaryWeapon).toMatchObject({ name: 'Longsword', feature: 'Testo inventato.', source: 'import' })
    expect(warrior.pc.primaryWeapon!.id).not.toBe('en')
    expect(warrior.pc.armor).toMatchObject({ name: 'Chainmail Armor' })
    expect(warrior.pc.items.at(-2)).toMatchObject({ name: 'Pozione di Recupero Minore', text: 'Testo inventato della pozione.' })
    expect(warrior.pc.items.at(-1)!.name).toBe('Cote per affilare')
    // riaprendo la guida le scelte partono da ciò che la scheda ha già
    expect(guideDefaults(warrior.pc)).toEqual({ ...ALL, potion: 1, classItem: 1 })
    expect(planClassGuide(warrior.pc, lib, guideDefaults(warrior.pc), ids()).patch).toEqual({})
    expect(guideDefaults(newPc())).toEqual(ALL)
    expect(warrior.plan.steps.filter((s) => s.source === 'manual').map((s) => s.label)).toEqual(['Arma primaria: Longsword', 'Armatura: Chainmail Armor', 'Pozione di Recupero Minore'])

    const bard = apply({ ...newPc(), classId: 'bard' }, lib)
    expect([bard.pc.primaryWeapon?.name, bard.pc.secondaryWeapon?.name, bard.pc.armor?.name]).toEqual(['Stocco', 'Stiletto', 'Gambesone'])
    expect(bard.pc.secondaryWeapon!.feature).toBe('Accoppiato: testo inventato.')
  })

  it('non perde nulla: l’arma impugnata va nello zaino, l’armatura vera in deposito; due volte non cambia più niente', () => {
    const start: PC = { ...newPc(), primaryWeapon: weapon({ id: 'old', name: 'Mazza inventata' }), armor: armor({ id: 'worn', name: 'Giaco inventato' }), armorMarked: 2 }
    const first = apply(start)
    expect(first.pc.inventoryWeapons.map((w) => w.name)).toEqual(['Mazza inventata'])
    expect(first.pc.storedArmors).toEqual([{ armor: start.armor, marked: 2 }])
    expect(first.pc.armorMarked).toBe(0)
    const second = planClassGuide(first.pc, EMPTY, ALL, ids())
    expect(second.patch).toEqual({})
    expect(second.steps.every((s) => s.source === 'kept')).toBe(true)
  })

  it('solo le parti scelte; zaino pieno e classi della casa danno il motivo senza modifiche', () => {
    const only = apply(newPc(), EMPTY, { ...ALL, equipment: false, inventory: false })
    expect(Object.keys(only.plan.patch)).toEqual(['traits'])
    const brawler = apply({ ...newPc(), classId: 'brawler' })
    expect(brawler.pc.primaryWeapon).toBeNull()
    expect(brawler.pc.armor!.name).toBe('Brigantina')
    const full: PC = { ...newPc(), primaryWeapon: weapon({ id: 'p' }), inventoryWeapons: [weapon({ id: 'i1' }), weapon({ id: 'i2' })] }
    const blocked = planClassGuide(full, EMPTY, ALL, ids())
    expect(blocked.problem).toContain('Zaino pieno')
    expect(blocked.patch).toEqual({})
    expect(planClassGuide({ ...newPc(), classId: 'custom-prova' as PC['classId'] }, EMPTY, ALL, ids()).problem).toContain('guida')
    // senza oro la guida dà la manciata iniziale
    expect(apply({ ...newPc(), gold: { handfuls: 0, bags: 0, chests: 0 } }).pc.gold.handfuls).toBe(1)
  })
})
