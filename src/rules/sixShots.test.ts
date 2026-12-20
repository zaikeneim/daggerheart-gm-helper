import { describe, expect, it, vi } from 'vitest'
import type { Campaign, PC, PcResource, Weapon } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { applyPcEvent } from './effects.ts'
import { initializeSixShots, reloadSixShots, sixShotsAvailable, sixShotsResourceId, sixShotsStatus, spendSixShots } from './sixShots.ts'

const weapon = (patch: Partial<Weapon> = {}): Weapon => ({ id: 'w', name: 'Arma inventata', source: 'custom', category: 'primary', tier: 1, trait: 'Agility', range: 'Close', damage: 'd6', damageType: 'phy', burden: 1, feature: '', ...patch })
const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'p', name: 'PG inventato', level: 1, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 1, hope: 2, primaryWeapon: weapon(), secondaryWeapon: null, resources: [], ...patch })
const campaign = (): Campaign => ({ ...emptyCampaign(), frame: { id: 'colossus-of-the-drylands', name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' } })
const resource = (patch: Partial<PcResource> = {}): PcResource => ({ id: sixShotsResourceId('w'), name: 'Munizioni inventate', source: 'Sei Colpi', current: 4, max: 6, refresh: 'manual', ...patch })
const armed = (current = 4, patch: Partial<PC> = {}): PC => hero({ resources: [resource({ current })], ...patch })

describe('Sei Colpi: collegamento esplicito e consumo delle munizioni', () => {
  it('riconosce il modello canonico e gli alias importati, senza inferirlo dal nome', () => {
    const c = campaign()
    for (const id of ['colossus-of-the-drylands', 'il-colosso-delle-terre-aride', 'imp-frame-il-colosso-delle-terre-aride', 'imp~core~frame-colossus-of-the-drylands']) expect(sixShotsAvailable({ ...c, frame: { ...c.frame!, id } })).toBe(true)
    expect(sixShotsAvailable(emptyCampaign())).toBe(false)
    expect(sixShotsAvailable({ ...c, frame: { ...c.frame!, id: 'other', name: 'Il Colosso delle Terre Aride' } })).toBe(false)
  })
  it('crea una riserva da 0 a 6 solo su richiesta, conservando risorse e dati indipendenti', () => {
    const other = { id: 'other', name: 'Riserva inventata', source: 'Origine inventata', current: 2, max: 4, refresh: 'scene' as const }, p = hero({ resources: [other] }), before = structuredClone(p)
    const result = initializeSixShots(p, campaign(), 'w', 2)
    expect(result.pc?.resources).toEqual([other, { id: 'colossus:six-shots:w', name: 'Munizioni · Arma inventata', source: 'Sei Colpi', current: 2, max: 6, refresh: 'manual' }])
    expect({ ...result.pc, resources: p.resources }).toEqual(p); expect(p).toEqual(before)
    for (const current of [0, 6]) expect(initializeSixShots(hero(), campaign(), 'w', current).pc?.resources?.[0].current).toBe(current)
  })
  it('armi normali, secondarie o a due mani senza collegamento non producono errori né costi', () => {
    for (const p of [hero(), hero({ primaryWeapon: weapon({ burden: 2 }) }), hero({ primaryWeapon: null, secondaryWeapon: weapon({ category: 'secondary' }) })]) {
      expect(sixShotsStatus(p, campaign(), 'w')).toEqual({})
      expect(spendSixShots(p, campaign(), 'w')).toEqual({ pc: p, spent: 0 })
      expect(spendSixShots(p, campaign(), 'w').pc).toBe(p)
    }
  })
  it('setup rifiuta modello diverso, arma non equipaggiata, due mani, categoria errata o ID duplicato', () => {
    expect(initializeSixShots(hero(), emptyCampaign(), 'w', 6).pc).toBeUndefined()
    for (const p of [hero({ primaryWeapon: null }), hero({ primaryWeapon: weapon({ burden: 2 }) }), hero({ primaryWeapon: weapon({ category: 'secondary' }) }), hero({ secondaryWeapon: weapon({ category: 'secondary' }) })]) expect(initializeSixShots(p, campaign(), 'w', 6).pc).toBeUndefined()
    expect(initializeSixShots(hero(), campaign(), 'missing', 6).pc).toBeUndefined()
    expect(initializeSixShots(hero({ primaryWeapon: weapon({ id: '' }) }), campaign(), '', 6).pc).toBeUndefined()
  })
  it('setup rifiuta munizioni invalide, risorse non leggibili e reinizializzazione', () => {
    for (const current of [-1, 7, 0.5, NaN, Infinity]) expect(initializeSixShots(hero(), campaign(), 'w', current).pc).toBeUndefined()
    expect(initializeSixShots(hero({ resources: {} as unknown as PcResource[] }), campaign(), 'w', 6).pc).toBeUndefined()
    const p = armed(0), before = structuredClone(p)
    expect(initializeSixShots(p, campaign(), 'w', 6).pc).toBeUndefined(); expect(p).toEqual(before)
  })
  it('ogni attacco consuma una munizione fino al sesto; il settimo viene bloccato', () => {
    let p = armed(6)
    for (let current = 5; current >= 0; current--) {
      const before = structuredClone(p), result = spendSixShots(p, campaign(), 'w')
      expect(result.spent).toBe(1); expect(result.pc?.resources?.[0].current).toBe(current)
      expect({ ...result.pc, resources: p.resources }).toEqual(p); expect(p).toEqual(before)
      p = result.pc!
    }
    expect(spendSixShots(p, campaign(), 'w').pc).toBeUndefined()
  })
  it('una riserva presente con dati incoerenti o duplicati non permette setup, consumo o ricarica', () => {
    const bad = [resource({ current: -1 }), resource({ current: 7 }), resource({ current: 1.5 }), resource({ current: NaN }), resource({ max: 7 }), resource({ refresh: 'rest' }), resource({ source: 'Altro' })]
    for (const resources of [...bad.map((r) => [r]), [resource(), resource()]]) {
      const p = hero({ resources }), rng = vi.fn(() => 0.5)
      expect(sixShotsStatus(p, campaign(), 'w').problem).toBeTruthy()
      expect(initializeSixShots(p, campaign(), 'w', 6).pc).toBeUndefined()
      expect(spendSixShots(p, campaign(), 'w').pc).toBeUndefined()
      expect(reloadSixShots(p, campaign(), 'w', rng).pc).toBeUndefined(); expect(rng).not.toHaveBeenCalled()
    }
  })
  it('un collegamento non autorizza l’uso dopo cambio arma o con ID equipaggiati ambigui', () => {
    for (const p of [armed(4, { primaryWeapon: weapon({ id: 'other' }) }), armed(4, { primaryWeapon: weapon({ burden: 2 }) }), armed(4, { secondaryWeapon: weapon({ category: 'secondary' }) })]) {
      expect(sixShotsStatus(p, campaign(), 'w').problem).toBeTruthy(); expect(spendSixShots(p, campaign(), 'w').pc).toBeUndefined()
    }
  })
  it('uscire dal modello conserva la riserva e non impone il consumo', () => {
    const p = armed(0)
    expect(sixShotsStatus(p, emptyCampaign(), 'w')).toEqual({})
    expect(spendSixShots(p, emptyCampaign(), 'w')).toEqual({ pc: p, spent: 0 })
    expect(reloadSixShots(p, emptyCampaign(), 'w').pc).toBeUndefined()
  })
  it('Forma Bestiale blocca consumo e ricarica soltanto quando la riserva è collegata nel modello attivo', () => {
    const beastform = { name: 'Forma inventata', formIds: ['f'], tier: 1 as const, kind: 'standard' as const, traitBonuses: {}, evasion: 0, thresholds: 0, damageBonus: 0, advantages: [], features: [], attack: null, fragile: false, since: 1 }
    const p = armed(4, { beastform }), rng = vi.fn(), before = structuredClone(p)
    expect(spendSixShots(p, campaign(), 'w').problem).toContain('Forma Bestiale')
    expect(reloadSixShots(p, campaign(), 'w', rng).problem).toContain('Forma Bestiale')
    expect(p).toEqual(before); expect(rng).not.toHaveBeenCalled()
    const unbound = hero({ beastform })
    expect(spendSixShots(unbound, campaign(), 'w')).toEqual({ pc: unbound, spent: 0 })
    expect(spendSixShots(p, emptyCampaign(), 'w')).toEqual({ pc: p, spent: 0 })
    expect(initializeSixShots(unbound, campaign(), 'w', 4).pc?.resources?.[0].current).toBe(4)
  })
  it('identificatori importati come constructor e __proto__ non usano proprietà ereditate', () => {
    for (const id of ['constructor', '__proto__']) {
      const result = initializeSixShots(hero({ primaryWeapon: weapon({ id }) }), campaign(), id, 6)
      expect(spendSixShots(result.pc!, campaign(), id).pc?.resources?.[0].current).toBe(5)
    }
  })
})

describe('Sei Colpi: ricarica con Stress', () => {
  it('recupera tutte le munizioni spese al costo di un solo Stress, senza altri effetti o dadi', () => {
    const other = resource({ id: 'other', source: 'Altro', current: 2, max: 8, refresh: 'longRest' }), p = armed(1, { resources: [resource({ current: 1 }), other] }), before = structuredClone(p), rng = vi.fn()
    const result = reloadSixShots(p, campaign(), 'w', rng)
    expect(result.pc?.stressMarked).toBe(2); expect(result.pc?.resources).toEqual([resource({ current: 6 }), other])
    expect({ ...result.pc, stressMarked: p.stressMarked, resources: p.resources }).toEqual(p)
    expect(result.note).toContain('recuperate 5 munizioni'); expect(p).toEqual(before); expect(rng).not.toHaveBeenCalled()
  })
  it('non spende Stress a riserva piena, senza collegamento o su arma non idonea', () => {
    const rng = vi.fn()
    for (const p of [armed(6), hero(), armed(4, { primaryWeapon: weapon({ burden: 2 }) })]) expect(reloadSixShots(p, campaign(), 'w', rng).pc).toBeUndefined()
    expect(rng).not.toHaveBeenCalled()
  })
  it('morte, incoscienza, ultimo PF, tracce corrotte o Stress insufficiente bloccano prima dei dadi', () => {
    const rng = vi.fn()
    for (const patch of [{ dead: true }, { unconscious: true }, { hpMarked: 6 }, { hpMarked: -1 }, { hpMax: 0 }, { hpMarked: NaN }, { stressMarked: 6 }, { stressMarked: 7 }, { stressMarked: -1 }, { stressMarked: NaN }, { stressMax: NaN }]) {
      const p = armed(0, { ...patch, hf: { transformation: 'werewolf', wolfForm: true } })
      expect(reloadSixShots(p, campaign(), 'w', rng).pc).toBeUndefined()
    }
    expect(rng).not.toHaveBeenCalled()
  })
  it('l’ultima casella Stress in Forma di Lupo innesca una sola Furia e termina la forma', () => {
    const p = armed(0, { stressMarked: 5, hf: { transformation: 'werewolf', wolfForm: true }, scars: 2 }), rng = vi.fn(() => 0.99)
    const result = reloadSixShots(p, campaign(), 'w', rng)
    expect(result.pc).toMatchObject({ stressMarked: 6, hf: { transformation: 'werewolf', wolfForm: false } })
    expect(result.pc?.resources?.[0].current).toBe(6); expect(rng).toHaveBeenCalledTimes(1)
    expect(result.note).toContain('Furia Ululante: 20 danni fisici'); expect(result.note).not.toContain('Cicatrici')
    expect(p.hf?.wolfForm).toBe(true); expect(p.stressMarked).toBe(5)
  })
  it('senza saturare Stress il Lupo conserva la forma e non tira Furia', () => {
    const rng = vi.fn(), result = reloadSixShots(armed(3, { hf: { transformation: 'werewolf', wolfForm: true } }), campaign(), 'w', rng)
    expect(result.pc?.hf?.wolfForm).toBe(true); expect(result.pc?.stressMarked).toBe(2); expect(rng).not.toHaveBeenCalled()
  })
  it('riposi, nuova scena e nuova sessione non ricaricano le munizioni', () => {
    let p = armed(0)
    for (const event of ['shortRest', 'longRest', 'scene', 'session'] as const) {
      p = applyPcEvent(p, event)
      expect(p.resources?.[0].current).toBe(0)
    }
  })
})
