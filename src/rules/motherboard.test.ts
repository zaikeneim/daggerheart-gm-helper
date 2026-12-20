import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import {
  adjustCorruption,
  applySalvage,
  craftUpgrade,
  dismantleUpgrade,
  emptyMotherboard,
  grantStartingUpgrade,
  parseCost,
  pcOf,
  quantumToGold,
  SALVAGE_GUIDE,
  scrapFromRoll,
  sellRelic,
  setInstalled,
  tradeScrap,
  upgradeSlots,
  type MotherboardState,
} from './motherboard.ts'

const pc = (over: Partial<PC> = {}): PC => ({ ...newPc(), id: 'pg-1', name: 'Tecnomante inventata', level: 1, ...over })
const on = (over: Partial<MotherboardState> = {}): MotherboardState => ({ ...emptyMotherboard(), enabled: true, ...over })
const design = { id: 'd-1', name: 'Lama ronzante inventata', tier: 1 as const, cost: { coil: 2, silver: 1 }, relics: 1, note: 'nota del tavolo' }

describe('rottami', () => {
  it('il risultato prende la soglia più alta che non lo supera', () => {
    expect(scrapFromRoll('fragments', 2)?.name).toBe('Bobina')
    expect(scrapFromRoll('metals', 2)?.name).toBe('Alluminio')
    expect(scrapFromRoll('metals', 4)?.name).toBe('Rame')
    expect(scrapFromRoll('metals', 8)?.name).toBe('Oro')
    expect(scrapFromRoll('components', 7)?.name).toBe('Disco')
    expect(scrapFromRoll('components', 9)?.name).toBe('Condensatore')
    expect(scrapFromRoll('fragments', 7)).toBeNull()
    expect(scrapFromRoll('metals', 0)).toBeNull()
  })

  it('tabella guida: più residui e scontri più duri danno più dadi', () => {
    expect(SALVAGE_GUIDE.some.easy).toEqual({ fragments: 2, metals: 0, components: 0 })
    expect(SALVAGE_GUIDE.only.veryHard).toEqual({ fragments: 4, metals: 3, components: 3 })
  })

  it('un pezzo per dado; un risultato fuori scala non cambia nulla', () => {
    const r = applySalvage(on(), 'pg-1', { fragments: [3, 3], metals: [6], components: [] })
    expect(r.gained?.map((g) => g.name)).toEqual(['Cavo', 'Cavo', 'Argento'])
    expect(pcOf(r.state!, 'pg-1').scrap).toEqual({ cable: 2, silver: 1 })
    expect(pcOf(r.state!, 'pg-1').quantum).toBe(5)
    expect(applySalvage(on(), 'pg-1', { fragments: [9], metals: [], components: [] }).state).toBeUndefined()
    expect(applySalvage(emptyMotherboard(), 'pg-1', { fragments: [1], metals: [], components: [] }).state).toBeUndefined()
  })
})

describe('baracca e quantum', () => {
  it('vende al valore della tabella e compra solo dalle scorte del giorno', () => {
    let s = on({ pcs: { 'pg-1': { quantum: 0, scrap: { fuse: 3, crystal: 1 }, relics: [{ id: 'r1', name: 'Corno di prova' }], upgrades: [] } } })
    s = tradeScrap(s, 'pg-1', 'fuse', -3).state!
    s = tradeScrap(s, 'pg-1', 'crystal', -1).state!
    expect(pcOf(s, 'pg-1').quantum).toBe(9)
    s = sellRelic(s, 'pg-1', 'r1').state!
    expect(pcOf(s, 'pg-1').quantum).toBe(29)
    expect(tradeScrap(s, 'pg-1', 'gold', 1).problem).toMatch(/scorte/)
    s = { ...s, shop: { gold: 2 } }
    expect(tradeScrap(s, 'pg-1', 'gold', 3).problem).toMatch(/solo 2/)
    s = tradeScrap(s, 'pg-1', 'gold', 2).state!
    expect(pcOf(s, 'pg-1').quantum).toBe(13)
    expect(s.shop?.gold).toBe(0)
    expect(tradeScrap(s, 'pg-1', 'fuse', -1).problem).toMatch(/abbastanza/)
  })

  it('conversione verso i prezzi in oro', () => {
    expect(quantumToGold(30)).toBe('3 manciate')
    expect(quantumToGold(250)).toBe('2,5 sacchi')
    expect(quantumToGold(1000)).toBe('1 forzieri')
  })
})

describe('Ikonis e potenziamenti', () => {
  it('caselle: due al rango 1, una in più per rango', () => {
    expect([1, 2, 5, 8].map(upgradeSlots)).toEqual([2, 3, 4, 5])
  })

  it('costo scritto dal GM con i nomi delle tabelle', () => {
    expect(parseCost('Bobina 2, argento 1, Reliquia 1')).toEqual({ cost: { coil: 2, silver: 1 }, relics: 1 })
    expect(parseCost('rele 1; Bobina x2')).toEqual({ cost: { relay: 1, coil: 2 }, relics: 0 })
    expect(parseCost('Vite 2').problem).toMatch(/non è un rottame/)
    expect(parseCost('').problem).toBeTruthy()
  })

  it('creare spende materiali e reliquie, smontare li restituisce', () => {
    let s = on({ designs: [design], pcs: { 'pg-1': { quantum: 5, scrap: { coil: 3, silver: 1 }, relics: [{ id: 'r1', name: 'Lente di prova' }], upgrades: [] } } })
    const made = craftUpgrade(s, pc(), 'd-1', 'u-1')
    s = made.state!
    expect(pcOf(s, 'pg-1').scrap).toEqual({ coil: 1, silver: 0 })
    expect(pcOf(s, 'pg-1').relics).toEqual([])
    expect(pcOf(s, 'pg-1').upgrades[0]).toMatchObject({ name: 'Lama ronzante inventata', installed: false })
    expect(craftUpgrade(s, pc(), 'd-1', 'u-2').problem).toMatch(/Mancano: Bobina 1, Argento 1/)
    s = dismantleUpgrade(s, 'pg-1', 'u-1').state!
    expect(pcOf(s, 'pg-1').scrap).toEqual({ coil: 3, silver: 1 })
    expect(pcOf(s, 'pg-1').relics.map((r) => r.name)).toEqual(['Lente di prova'])
    expect(craftUpgrade({ ...s, designs: [{ ...design, tier: 2 }] }, pc(), 'd-1', 'u-3').problem).toMatch(/rango 2/)
  })

  it('si installano solo quanti le caselle del rango', () => {
    const upgrade = (id: string, installed: boolean) => ({ id, designId: null, name: id, note: '', installed, spent: { scrap: {}, relics: [] } })
    let s = on({ pcs: { 'pg-1': { quantum: 5, scrap: {}, relics: [], upgrades: [upgrade('a', true), upgrade('b', true), upgrade('c', false)] } } })
    expect(setInstalled(s, pc(), 'c', true).problem).toMatch(/interludio/)
    expect(setInstalled(s, pc(), 'c', true, true).problem).toMatch(/2 caselle/)
    s = setInstalled(s, pc({ level: 2 }), 'c', true, true).state!
    expect(pcOf(s, 'pg-1').upgrades.filter((u) => u.installed)).toHaveLength(3)
  })

  it('Addestramento Ikonis: solo il Guerriero, una volta, già installato e gratuito', () => {
    const s = on({ designs: [design] })
    expect(grantStartingUpgrade(s, pc({ classId: 'wizard' }), 'd-1', 'u-1').problem).toMatch(/Guerriero/)
    const granted = grantStartingUpgrade(s, pc({ classId: 'warrior' }), 'd-1', 'u-1').state!
    expect(pcOf(granted, 'pg-1').upgrades[0]).toMatchObject({ installed: true, spent: { scrap: {}, relics: [] } })
    expect(grantStartingUpgrade(granted, pc({ classId: 'warrior' }), 'd-1', 'u-2').problem).toMatch(/già/)
  })
})

describe('compagno residuo', () => {
  it('Corruzione: segna con 1 sul Dado Paura, ripara entro il minimo, all’ultima casella il residuo è perso', () => {
    const t = { id: 't', name: 'Corruzione del compagno', perPc: true, value: 0, pcValues: { 'pg-1': 3 }, min: 0, max: 4, sessionReset: 'none' as const, note: '' }
    const marked = adjustCorruption(t, 'pg-1', 1)
    expect(marked).toMatchObject({ value: 4, lost: true })
    expect(adjustCorruption(marked.tracker, 'pg-1', -3)).toMatchObject({ value: 1, lost: false })
    expect(adjustCorruption(t, 'pg-2', -4).value).toBe(0)
  })
})

