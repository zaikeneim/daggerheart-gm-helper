import { describe, expect, it, vi } from 'vitest'
import type { Armor, PC, PcDomainCard, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { applyPcEvent } from './effects.ts'
import { rollDamage } from './dice.ts'
import { applyHfArmor, checkHfWeaponReload, hfArmorProperty, hfArmorUseAvailable, hfWeaponProperty, hfWeaponReloadStatus, prepareHfWeaponAttack, reloadHfWeapon, resolveHfParry } from './hfEquipment.ts'

const weapon = (feature = '', id = 'w'): Weapon => ({ id, name: 'Arma inventata', tier: 1, category: 'primary', trait: 'Agility', range: 'Far', damage: 'd8+3', damageType: 'phy', burden: 1, feature, source: 'custom' })
const armor = (feature = '', id = 'a'): Armor => ({ id, name: 'Armatura inventata', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 3, feature, source: 'custom' })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'Personaggio inventato', coreRules: 'manual', hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, primaryWeapon: weapon(), resources: [], ...patch })
const request = { eventId: 'event', confirmed: true }
const weaponRequest = { ...request, weaponId: 'w' }
const card = (patch: Partial<PcDomainCard> = {}): PcDomainCard => ({ id: 'card', inLoadout: false, exhausted: false, tokens: 0, card: { id: 'library', name: 'Carta inventata', domain: 'Grace', type: 'Ability', level: 1, recallCost: 2, text: 'Testo inventato.', source: 'custom' }, ...patch })

describe('identità delle proprietà Hope & Fear', () => {
  it.each([['Ricarica', 'Reloading', 'reloading'], ['Mirare', 'Aimed', 'aimed'], ['Parata', 'Parry', 'parry']])('%s / %s', (italian, english, kind) => {
    expect(hfWeaponProperty(weapon(`${italian}: Testo sintetico`))).toBe(kind)
    expect(hfWeaponProperty(weapon(`  ${english.toUpperCase()} : Testo sintetico`))).toBe(kind)
  })
  it.each([['Foderata', 'Lined', 'lined'], ['Mnemoniche', 'Mnemonic', 'mnemonic'], ['Rimarginante', 'Self-Healing', 'mending'], ['Risplendente', 'Resplendent', 'shining'], ['Divina', 'Divine', 'divine']])('%s / %s', (italian, english, kind) => {
    expect(hfArmorProperty(armor(`${italian}: Testo sintetico`))).toBe(kind)
    expect(hfArmorProperty(armor(english))).toBe(kind)
  })
  it('non deduce identità da nomi, parole sparse o chiavi ereditate', () => {
    expect(hfWeaponProperty({ feature: 'Altro: Mirare' })).toBeUndefined()
    expect(hfArmorProperty({ feature: 'toString' })).toBeUndefined()
    expect(hfArmorProperty({ feature: 'constructor' })).toBeUndefined()
    expect(hfWeaponProperty(null)).toBeUndefined()
    expect(hfArmorProperty({ feature: 3 } as never)).toBeUndefined()
  })
})

describe('Mirare prima dell’attacco', () => {
  const aimed = (patch: Partial<PC> = {}) => hero({ primaryWeapon: weapon('Mirare'), ...patch })
  it('aggiunge una sola fonte di svantaggio per bersaglio vicino o alleato in Mischia', () => {
    for (const [targetVeryClose, allyInMelee] of [[true, false], [false, true], [true, true]]) {
      const result = prepareHfWeaponAttack(aimed(), { ...weaponRequest, targetVeryClose, allyInMelee, ignoreAimed: false })
      expect(result.disadvantage).toBe(1)
      expect(result.pc!.stressMarked).toBe(0)
    }
    expect(prepareHfWeaponAttack(aimed(), { ...weaponRequest, targetVeryClose: false, allyInMelee: false, ignoreAimed: false }).disadvantage).toBe(0)
  })
  it('paga uno Stress solo se serve ignorare lo svantaggio; il replay non paga di nuovo', () => {
    const pc = aimed(), before = structuredClone(pc), req = { ...weaponRequest, targetVeryClose: true, allyInMelee: false, ignoreAimed: true }
    const result = prepareHfWeaponAttack(pc, req)
    expect(result.pc!.stressMarked).toBe(1)
    expect(result.disadvantage).toBe(0)
    expect(pc).toEqual(before)
    expect(prepareHfWeaponAttack(result.pc!, req).pc).toBeUndefined()
    expect(prepareHfWeaponAttack(aimed({ stressMarked: 6 }), req).pc).toBeUndefined()
    expect(prepareHfWeaponAttack(aimed(), { ...req, targetVeryClose: false }).pc!.stressMarked).toBe(0)
  })
  it('richiede presupposti espliciti e un’arma attualmente disponibile', () => {
    expect(prepareHfWeaponAttack(aimed(), weaponRequest).pc).toBeUndefined()
    expect(prepareHfWeaponAttack(aimed(), { ...weaponRequest, weaponId: 'stowed' }).pc).toBeUndefined()
    expect(prepareHfWeaponAttack(hero({ beastform: { id: 'form' } as never }), weaponRequest).pc).toBeUndefined()
    expect(prepareHfWeaponAttack(hero(), weaponRequest).pc).toBeTruthy()
  })
})

describe('Ricarica persistente', () => {
  const pistol = (patch: Partial<PC> = {}) => hero({ primaryWeapon: weapon('Ricarica'), ...patch })
  const blocked = () => checkHfWeaponReload(pistol(), { ...weaponRequest, value: 1 }).pc!
  it('con 1 blocca l’arma fino alla ricarica; i riposi e il cambio arma non la riempiono', () => {
    const loaded = blocked()
    expect(hfWeaponReloadStatus(loaded, 'w').needed).toBe(true)
    expect(prepareHfWeaponAttack(loaded, { ...weaponRequest, eventId: 'next' }).pc).toBeUndefined()
    expect(hfWeaponReloadStatus(applyPcEvent(loaded, 'longRest'), 'w').needed).toBe(true)
    const swapped = { ...loaded, primaryWeapon: weapon('Reloading', 'other') }
    expect(hfWeaponReloadStatus(swapped, 'other').needed).toBe(false)
    expect(hfWeaponReloadStatus({ ...swapped, primaryWeapon: weapon('Ricarica') }, 'w').needed).toBe(true)
    const reloaded = reloadHfWeapon(loaded, { ...weaponRequest, eventId: 'reload' })
    expect(reloaded.pc!.stressMarked).toBe(1)
    expect(hfWeaponReloadStatus(reloaded.pc!, 'w').needed).toBe(false)
    expect(reloadHfWeapon(reloaded.pc!, { ...weaponRequest, eventId: 'again' }).pc).toBeUndefined()
  })
  it('i risultati 2–6 lasciano pronta l’arma e ogni evento è risolto una sola volta', () => {
    const first = checkHfWeaponReload(pistol(), { ...weaponRequest, value: 6 }).pc!
    const second = checkHfWeaponReload(first, { ...weaponRequest, eventId: 'second', value: 4 }).pc!
    const rng = vi.fn(() => 0)
    expect(checkHfWeaponReload(second, weaponRequest, rng).problem).toContain('già risolta')
    expect(rng).not.toHaveBeenCalled()
    expect(hfWeaponReloadStatus(second, 'w').needed).toBe(false)
  })
  it('Guanti dell’Alacrità evitano soltanto il costo della ricarica', () => {
    const pc = { ...blocked(), stressMarked: 6, items: [{ id: 'gloves', kind: 'item' as const, name: 'Gloves of Alacrity', text: 'Testo inventato', quantity: 1 }] }
    const result = reloadHfWeapon(pc, { ...weaponRequest, eventId: 'reload' })
    expect(result.pc!.stressMarked).toBe(6)
    expect(hfWeaponReloadStatus(result.pc!, 'w').needed).toBe(false)
    expect(reloadHfWeapon({ ...pc, items: [] }, { ...weaponRequest, eventId: 'reload' }).pc).toBeUndefined()
    expect(reloadHfWeapon({ ...pc, items: pc.items.map((item) => ({ ...item, kind: 'consumable' as const })) }, { ...weaponRequest, eventId: 'reload' }).pc).toBeUndefined()
  })
  it('rifiuta dadi e risorse non validi prima di qualsiasi mutazione', () => {
    const rng = vi.fn(() => 0), pc = pistol(), before = structuredClone(pc)
    for (const value of [0, 7, NaN, Infinity, 1.5]) expect(checkHfWeaponReload(pc, { ...weaponRequest, value }, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    expect(checkHfWeaponReload(pc, weaponRequest, () => NaN).pc).toBeUndefined()
    expect(checkHfWeaponReload(pc, weaponRequest, () => { throw new Error('Dado inventato non disponibile') }).pc).toBeUndefined()
    expect(pc).toEqual(before)
    const malformed = blocked(); malformed.resources![0].current = 2
    expect(hfWeaponReloadStatus(malformed, 'w').problem).toBeTruthy()
  })
  it('non tira prima di verificare lo spazio di salvataggio e conserva id codificati', () => {
    const rng = vi.fn(() => 0)
    const full = pistol({ resources: Array.from({ length: 100 }, (_, i) => ({ id: `other:${i}`, name: 'Risorsa inventata', source: 'Manuale', max: 1, current: 1, refresh: 'manual' as const })) })
    expect(checkHfWeaponReload(full, weaponRequest, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    const weaponId = 'è'.repeat(100)
    const result = checkHfWeaponReload(pistol({ primaryWeapon: weapon('Ricarica', weaponId) }), { ...weaponRequest, weaponId, value: 1 })
    expect(result.pc).toBeTruthy()
    expect(hfWeaponReloadStatus(result.pc!, weaponId).needed).toBe(true)
  })
})

describe('Parata confronta i singoli dadi', () => {
  const defender = () => hero({ primaryWeapon: weapon('Parata'), proficiency: 2 })
  const damage = () => ({ expr: '3d8+3', rolls: [2, 2, 8], modifier: 3, bonusFromCrit: 0, total: 15 })
  it('scarta tutte le coincidenze, conserva modificatori e non applica danni automaticamente', () => {
    const pc = defender(), incoming = damage(), before = structuredClone(incoming)
    const result = resolveHfParry(pc, { ...weaponRequest, damage: incoming, values: [2, 7] })
    expect(result.damage!.rolls).toEqual([8])
    expect(result.discardedIndices).toEqual([0, 1])
    expect(result.damage!.total).toBe(11)
    expect(result.pc!.hpMarked).toBe(pc.hpMarked)
    expect(incoming).toEqual(before)
    expect(resolveHfParry(result.pc!, { ...weaponRequest, damage: incoming, values: [8, 8] }).pc).toBeUndefined()
  })
  it('conserva il bonus critico e può scartare tutti i dadi lanciati', () => {
    const critical = { ...damage(), bonusFromCrit: 24, total: 39 }
    const result = resolveHfParry(defender(), { ...weaponRequest, damage: critical, values: [2, 8] })
    expect(result.damage).toMatchObject({ rolls: [], bonusFromCrit: 24, modifier: 3, total: 27 })
    expect(rollDamage(result.damage!.expr, false, () => 0)?.modifier).toBe(3)
  })
  it('dadi fisici e RNG seguono Competenza e tipo di dado dell’arma equipaggiata', () => {
    const result = resolveHfParry(defender(), { ...weaponRequest, damage: damage() }, () => 0.125)
    expect(result.parryRolls).toEqual([2, 2])
    expect(resolveHfParry(defender(), { ...weaponRequest, damage: damage(), values: [2] }).pc).toBeUndefined()
    expect(resolveHfParry(defender(), { ...weaponRequest, damage: damage(), values: [2, 9] }).pc).toBeUndefined()
    expect(resolveHfParry(defender(), { ...weaponRequest, damage: { ...damage(), total: 999 }, values: [2, 2] }).pc).toBeUndefined()
    expect(resolveHfParry(defender(), { ...weaponRequest, damage: { ...damage(), rolls: [2, 0, 8] }, values: [2, 2] }).pc).toBeUndefined()
    expect(resolveHfParry(defender(), { ...weaponRequest, damage: damage() }, () => 2).pc).toBeUndefined()
  })
})

describe('proprietà contestuali delle armature', () => {
  it('Foderata paga uno Stress e annulla solo danno Minore', () => {
    const pc = hero({ armor: armor('Foderata'), armorMarked: 2 }), before = structuredClone(pc)
    const result = applyHfArmor(pc, { ...request, kind: 'lined', damageSeverity: 'minor' })
    expect(result.cancelDamage).toBe(true)
    expect(result.pc).toMatchObject({ stressMarked: 1, hpMarked: 0, armorMarked: 2 })
    expect(pc).toEqual(before)
    expect(applyHfArmor(pc, { ...request, kind: 'lined', damageSeverity: 'major' }).pc).toBeUndefined()
    expect(applyHfArmor({ ...pc, stressMarked: 6 }, { ...request, kind: 'lined', damageSeverity: 'minor' }).pc).toBeUndefined()
  })
  it('Mnemoniche condivide l’uso per scena fra copie dell’armatura e non sposta una carta da sola', () => {
    const pc = hero({ armor: armor('Mnemoniche'), domainCards: [card()] })
    const result = applyHfArmor(pc, { ...request, kind: 'mnemonic', cardId: 'card' })
    expect(result.freeRecall).toBe(true)
    expect(result.pc!.domainCards).toBe(pc.domainCards)
    expect(result.pc!.stressMarked).toBe(0)
    expect(hfArmorUseAvailable(result.pc!, 'mnemonic')).toBe(false)
    const swapped = { ...result.pc!, armor: armor('Mnemonic', 'second') }
    expect(applyHfArmor(swapped, { ...request, eventId: 'second', kind: 'mnemonic', cardId: 'card' }).pc).toBeUndefined()
    expect(hfArmorUseAvailable(applyPcEvent(swapped, 'longRest'), 'mnemonic')).toBe(false)
    const refreshed = applyPcEvent(swapped, 'scene')
    expect(hfArmorUseAvailable(refreshed, 'mnemonic')).toBe(true)
    expect(applyHfArmor(refreshed, { ...request, kind: 'mnemonic', cardId: 'card' }).pc).toBeUndefined()
    expect(applyHfArmor(refreshed, { ...request, eventId: 'new-scene', kind: 'mnemonic', cardId: 'card' }).pc).toBeTruthy()
  })
  it('Mnemoniche rifiuta carte in dotazione, ritirate, mancanti o duplicate', () => {
    for (const domainCards of [[card({ inLoadout: true })], [card({ permanentVault: true })], [], [card(), card()]]) expect(applyHfArmor(hero({ armor: armor('Mnemoniche'), domainCards }), { ...request, kind: 'mnemonic', cardId: 'card' }).pc).toBeUndefined()
  })
  it('Rimarginante ripara una casella anche senza azioni disponibili, solo a riposo completato', () => {
    const pc = hero({ armor: armor('Rimarginante'), armorMarked: 3, unconscious: true })
    expect(applyHfArmor(pc, { ...request, kind: 'mending' }).pc).toBeUndefined()
    const result = applyHfArmor(pc, { ...request, kind: 'mending', completedRest: true })
    expect(result.pc!.armorMarked).toBe(2)
    expect(applyHfArmor(result.pc!, { ...request, kind: 'mending', completedRest: true }).pc).toBeUndefined()
    expect(applyHfArmor({ ...pc, armorMarked: 0 }, { ...request, kind: 'mending', completedRest: true }).pc!.armorMarked).toBe(0)
  })
  it('Risplendente ripara una casella dopo Speranza già spesa, una volta per scena', () => {
    const pc = hero({ armor: armor('Risplendente'), armorMarked: 2, hope: 0 })
    const result = applyHfArmor(pc, { ...request, kind: 'shining', hopeSpent: 3 })
    expect(result.pc).toMatchObject({ armorMarked: 1, hope: 0 })
    expect(hfArmorUseAvailable(result.pc!, 'shining')).toBe(false)
    expect(applyHfArmor({ ...result.pc!, armor: armor('Resplendent', 'second') }, { ...request, eventId: 'second', kind: 'shining', hopeSpent: 1 }).pc).toBeUndefined()
    expect(applyHfArmor(pc, { ...request, kind: 'shining', hopeSpent: 0 }).pc).toBeUndefined()
  })
  it('Divina assegna Speranza per casella effettiva entro il limite delle cicatrici', () => {
    const pc = hero({ armor: armor('Divina'), armorMarked: 2, hope: 3, scars: 2 })
    const result = applyHfArmor(pc, { ...request, kind: 'divine', armorSlotsMarked: 2 })
    expect(result.pc!.hope).toBe(4)
    expect(applyHfArmor(result.pc!, { ...request, kind: 'divine', armorSlotsMarked: 2 }).pc).toBeUndefined()
    expect(applyHfArmor(pc, { ...request, kind: 'divine', armorSlotsMarked: 3 }).pc).toBeUndefined()
    expect(applyHfArmor(pc, { ...request, kind: 'divine', armorSlotsMarked: 0 }).pc).toBeUndefined()
    expect(applyHfArmor({ ...pc, hope: 6 }, { ...request, kind: 'divine', armorSlotsMarked: 1 }).pc).toBeUndefined()
  })
})

describe('ricevute e confini dei dati', () => {
  it('rifiuta stato malformato e conferme mancanti senza tirare dadi', () => {
    const rng = vi.fn(() => 0)
    const malformed = [
      hero({ equipmentEventIds: null as never }), hero({ equipmentEventIds: ['x', 'x'] }),
      hero({ resources: null as never }), hero({ resources: [null] as never }),
      hero({ hpMarked: NaN }), hero({ dead: true }), hero({ unconscious: true }),
      hero({ hf: { curse: 'petrified' } as never }),
    ]
    for (const pc of malformed) expect(checkHfWeaponReload({ ...pc, primaryWeapon: weapon('Ricarica') }, weaponRequest, rng).pc).toBeUndefined()
    expect(checkHfWeaponReload(hero({ primaryWeapon: weapon('Ricarica') }), { ...weaponRequest, confirmed: false }, rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
    expect(prepareHfWeaponAttack(null as never, weaponRequest).pc).toBeUndefined()
    expect(applyHfArmor(hero(), null as never).pc).toBeUndefined()
  })
  it('conserva ricevute nel round trip JSON e mantiene il limite di 200', () => {
    const pc = hero({ equipmentEventIds: Array.from({ length: 200 }, (_, i) => `old:${i}`) })
    const result = prepareHfWeaponAttack(pc, weaponRequest).pc!
    expect(result.equipmentEventIds).toHaveLength(200)
    expect(result.equipmentEventIds![0]).toBe('old:1')
    const restored = JSON.parse(JSON.stringify(result)) as PC
    expect(prepareHfWeaponAttack(restored, weaponRequest).pc).toBeUndefined()
  })
})
