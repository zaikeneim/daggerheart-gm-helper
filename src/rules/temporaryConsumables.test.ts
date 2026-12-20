import { describe, expect, it } from 'vitest'
import type { InventoryItem, PC, PcEffect, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { pcStats } from './equipment.ts'
import { applyPcEvent, safeEffects } from './effects.ts'
import { expireTemporaryConsumables, temporaryConsumable, temporaryConsumableRollBonus, temporaryConsumableWeaponBonus, applyTemporaryConsumable } from './temporaryConsumables.ts'

const item = (name: string, patch: Partial<InventoryItem> = {}): InventoryItem => ({ id: 'supply', kind: 'consumable', name, text: 'Testo di prova inventato: non viene eseguito.', quantity: 2, ...patch })
const weapon = (id = 'weapon'): Weapon => ({ id, name: 'Arma inventata', category: 'primary', tier: 1, trait: 'Agility', range: 'Melee', damage: 'd8+1', damageType: 'phy', burden: 1, feature: '', source: 'custom' })
const hero = (name = 'Pozione del Viaggiatore', patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Personaggio inventato', coreRules: 'manual', primaryWeapon: weapon(), items: [item(name)], effects: [], ...patch })
const request = { itemId: 'supply', confirmed: true }
const consume = (pc: PC) => {
  const result = applyTemporaryConsumable(pc, request)
  expect(result.problem).toBeUndefined()
  return result.pc!
}

describe('identità finite delle scorte temporanee', () => {
  it.each([
    ['Pozione del Viaggiatore', 'Stride Potion', 'traveler'],
    ['Bevanda del Demiurgo', 'Demiurge’s Draught', 'demiurge'],
    ['Olio di Melma Verde', 'Green Ooze Oil', 'green-ooze'],
    ['Pozione di Circospezione', 'Potion of Vigilance', 'vigilance'],
    ['Intruglio del Berserker', 'Berserker’s Brew', 'berserker'],
  ])('%s / %s', (italian, english, expected) => {
    expect(temporaryConsumable(item(italian))).toBe(expected)
    expect(temporaryConsumable(item(`  ${english.toUpperCase()}  `))).toBe(expected)
  })

  it('non interpreta descrizioni, oggetti permanenti, omonimi parziali o proprietà ereditate', () => {
    for (const name of ['Pozione del Viaggiatore Maggiore', 'Major Stride Potion', 'Falsa Stride Potion', 'toString', '__proto__', 'Altra pozione']) expect(temporaryConsumable(item(name))).toBeUndefined()
    expect(temporaryConsumable(item('Stride Potion', { kind: 'item' }))).toBeUndefined()
    expect(temporaryConsumable(null)).toBeUndefined()
    expect(temporaryConsumable({ name: 4, kind: 'consumable' } as never)).toBeUndefined()
  })
})

describe('consumo atomico e confini dei dati', () => {
  it('consuma una unità, rimuove l’ultima e conserva dati permanenti e altre fonti', () => {
    const other: PcEffect = { id: 'other', name: 'Altro', source: 'Manuale', expires: 'manual', conditions: ['hidden'] }
    const pc = hero(undefined, { effects: [other] }), before = structuredClone(pc), next = consume(pc)
    expect(pc).toEqual(before)
    expect(next.items[0].quantity).toBe(1)
    expect(next.effects![0]).toBe(other)
    expect(next.traits).toBe(pc.traits)
    expect(next.proficiency).toBe(pc.proficiency)
    expect(next.evasionBonus).toBe(pc.evasionBonus)
    expect(next.effects).toHaveLength(2)
    expect(consume(hero(undefined, { items: [item('Stride Potion', { quantity: 1 })] })).items).toEqual([])
  })

  it.each([0, -1, 1.5, 6, NaN, Infinity, Number.MAX_SAFE_INTEGER, '2'])('rifiuta quantità %s senza alcun consumo', (quantity) => {
    const pc = hero(undefined, { items: [item('Stride Potion', { quantity: quantity as number })] })
    const before = structuredClone(pc), result = applyTemporaryConsumable(pc, request)
    expect(result.pc).toBeUndefined()
    expect(result.problem).toBeTruthy()
    expect(pc).toEqual(before)
  })

  it('rifiuta conferme, inventario, attore, identificatori ed effetti non validi', () => {
    const malformed = [
      hero(undefined, { items: [] }), hero(undefined, { items: [item('Stride Potion'), item('Stride Potion')] }),
      hero(undefined, { items: null as never }), hero(undefined, { items: [null] as never }),
      hero(undefined, { dead: true }), hero(undefined, { unconscious: true }),
      hero(undefined, { hpMarked: 6, hpMax: 6 }), hero(undefined, { hpMarked: NaN }),
      hero(undefined, { permanentDeparture: 'Inventato' as never }), hero(undefined, { hf: { curse: 'petrified' } as never }),
      hero(undefined, { effects: null as never }), hero(undefined, { effects: [null] as never }),
      hero(undefined, { effects: [{ id: 'broken', name: 'Non valido', source: 'Manuale', expires: 'manual', conditions: [], modifiers: { evasion: NaN } }] }),
    ]
    for (const pc of malformed) expect(applyTemporaryConsumable(pc, request).pc).toBeUndefined()
    expect(applyTemporaryConsumable(hero(), { ...request, confirmed: false }).pc).toBeUndefined()
    expect(applyTemporaryConsumable(hero(), { ...request, itemId: 'other' }).pc).toBeUndefined()
    expect(applyTemporaryConsumable(hero(), { ...request, weaponId: 'weapon' }).pc).toBeUndefined()
    expect(applyTemporaryConsumable(null as never, request).pc).toBeUndefined()
    expect(applyTemporaryConsumable(hero(), null as never).pc).toBeUndefined()
  })

  it('non accumula copie della stessa scorta, nemmeno da righe di inventario differenti', () => {
    const active = consume(hero()), before = structuredClone(active)
    expect(applyTemporaryConsumable(active, request).problem).toContain('già attivo')
    expect(active).toEqual(before)
    const duplicate = { ...active, items: [item('Stride Potion', { id: 'other' })] }
    expect(applyTemporaryConsumable(duplicate, { ...request, itemId: 'other' }).pc).toBeUndefined()
  })
})

describe('benefici e scadenze specifiche', () => {
  it('Viaggiatore vale solo sul prossimo tiro Agilità e non altera il tratto permanente', () => {
    const active = consume(hero())
    expect(temporaryConsumableRollBonus(active, 'agility')).toBe(1)
    expect(temporaryConsumableRollBonus(active, 'strength')).toBe(0)
    expect(pcStats(active).traits.agility).toBe(pcStats(hero()).traits.agility)
    expect(expireTemporaryConsumables(active, { kind: 'rest' })).toBe(active)
    expect(applyPcEvent(active, 'action').effects).toEqual(active.effects)
    expect(temporaryConsumableRollBonus(expireTemporaryConsumables(active, { kind: 'agilityRoll' }), 'agility')).toBe(0)
  })

  it('Demiurgo mantiene la Competenza fino all’attacco riuscito, anche attraverso un riposo', () => {
    const base = hero('Bevanda del Demiurgo'), active = consume(base)
    expect(pcStats(active).proficiency).toBe(pcStats(base).proficiency + 1)
    expect(expireTemporaryConsumables(active, { kind: 'rest' })).toBe(active)
    expect(applyPcEvent(active, 'shortRest').effects).toEqual(active.effects)
    expect(applyPcEvent(active, 'attack').effects).toEqual(active.effects)
    expect(pcStats(expireTemporaryConsumables(active, { kind: 'successfulAttack' })).proficiency).toBe(pcStats(base).proficiency)
  })

  it('Circospezione non scade per attacchi mancati, riposi o danni senza PF', () => {
    const base = hero('Pozione di Circospezione'), active = consume(base)
    expect(pcStats(active).evasion).toBe(pcStats(base).evasion + 1)
    for (const amount of [0, -1, NaN, 1.5]) expect(expireTemporaryConsumables(active, { kind: 'hpMarked', amount })).toBe(active)
    expect(expireTemporaryConsumables(active, { kind: 'rest' })).toBe(active)
    expect(expireTemporaryConsumables(active, { kind: 'successfulAttack' })).toBe(active)
    expect(pcStats(expireTemporaryConsumables(active, { kind: 'hpMarked', amount: 1 })).evasion).toBe(pcStats(base).evasion)
  })

  it('Berserker usa l’Istinto effettivo, conserva altre fonti e termina per mossa finale o riposo', () => {
    const bonus: PcEffect = { id: 'instinct', name: 'Fonte inventata', source: 'Manuale', expires: 'manual', conditions: [], modifiers: { traits: { instinct: 2 } } }
    const pc = hero('Intruglio del Berserker', { traits: { agility: 0, strength: 0, finesse: 1, instinct: 1, presence: 0, knowledge: 2 }, effects: [bonus] })
    const active = consume(pc), before = pcStats(pc), after = pcStats(active)
    expect(after.traits).toMatchObject({ strength: before.traits.strength + 3, finesse: before.traits.finesse - 3, knowledge: before.traits.knowledge - 3, instinct: 3 })
    expect(active.traits).toBe(pc.traits)
    expect(expireTemporaryConsumables(active, { kind: 'deathMove' }).effects).toEqual([bonus])
    expect(expireTemporaryConsumables(active, { kind: 'rest' }).effects).toEqual([bonus])
    expect(applyPcEvent(active, 'longRest').effects).toEqual([bonus])
    expect(consume(hero('Berserker’s Brew', { traits: { ...pc.traits, instinct: -2 } })).effects![0].modifiers!.traits!.strength).toBe(1)
    expect(applyTemporaryConsumable(hero('Berserker’s Brew', { traits: { ...pc.traits, instinct: NaN } }), request).pc).toBeUndefined()
  })

  it('conserva l’identità degli effetti attraverso JSON e sanificazione', () => {
    const active = consume(hero('Potion of Vigilance'))
    const restored = { ...active, effects: safeEffects(JSON.parse(JSON.stringify(active.effects))) }
    expect(pcStats(restored).evasion).toBe(pcStats(active).evasion)
    expect(expireTemporaryConsumables(restored, { kind: 'hpMarked', amount: 1 }).effects).toEqual([])
  })
})

describe('Melma Verde legata all’arma realmente equipaggiata', () => {
  const useOil = (pc: PC, weaponId = 'weapon') => applyTemporaryConsumable(pc, { ...request, weaponId })

  it('prepara danni magici separati e penalità del bersaglio, senza modificare i danni dell’arma', () => {
    const pc = hero('Olio di Melma Verde'), result = useOil(pc), active = result.pc!
    expect(result.problem).toBeUndefined()
    expect(active.primaryWeapon).toBe(pc.primaryWeapon)
    expect(active.effects![0].modifiers).toBeUndefined()
    expect(temporaryConsumableWeaponBonus(active, 'weapon')).toMatchObject({ weaponId: 'weapon', damageDice: '1d8', damageType: 'mag', condition: 'Corroso', thresholdPenalty: 2 })
    expect(temporaryConsumableWeaponBonus(active, 'other')).toBeUndefined()
    expect(expireTemporaryConsumables(active, { kind: 'successfulAttack', weaponId: 'other' })).toBe(active)
    expect(expireTemporaryConsumables(active, { kind: 'successfulAttack' })).toBe(active)
    expect(expireTemporaryConsumables(active, { kind: 'rest' })).toBe(active)
    expect(temporaryConsumableWeaponBonus(expireTemporaryConsumables(active, { kind: 'successfulAttack', weaponId: 'weapon' }), 'weapon')).toBeUndefined()
  })

  it('richiede arma disponibile, id univoco e scelta esplicita prima di consumare', () => {
    for (const pc of [hero('Green Ooze Oil', { primaryWeapon: null }), hero('Green Ooze Oil', { secondaryWeapon: weapon() }), hero('Green Ooze Oil', { beastform: { id: 'form' } as never })]) expect(useOil(pc).pc).toBeUndefined()
    expect(applyTemporaryConsumable(hero('Green Ooze Oil'), request).pc).toBeUndefined()
    expect(useOil(hero('Green Ooze Oil'), 'stowed').pc).toBeUndefined()
  })

  it('lega separatamente le due armi e rifiuta il doppio rivestimento della stessa', () => {
    const first = useOil(hero('Green Ooze Oil', { secondaryWeapon: weapon('second') })).pc!
    expect(useOil(first).pc).toBeUndefined()
    const second = useOil(first, 'second').pc!
    expect(second.items).toEqual([])
    expect(second.effects).toHaveLength(2)
    const spent = expireTemporaryConsumables(second, { kind: 'successfulAttack', weaponId: 'weapon' })
    expect(temporaryConsumableWeaponBonus(spent, 'weapon')).toBeUndefined()
    expect(temporaryConsumableWeaponBonus(spent, 'second')).toBeTruthy()
  })
})
