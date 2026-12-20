import { describe, expect, it } from 'vitest'
import { newPc } from '../store/useStore.ts'
import type { Armor, DomainCard, PC, Weapon } from '../types.ts'
import {
  addGold,
  availableCards,
  handsUsed,
  parseConsumableEffects,
  parseFeatureModifiers,
  parseItemModifiers,
  pcStats,
  refreshesOn,
  rollLoot,
  weaponAttack,
} from './equipment.ts'

const weapon = (over: Partial<Weapon>): Weapon => ({
  id: 'w',
  name: 'Arma',
  category: 'primary',
  tier: 1,
  trait: 'Agility',
  range: 'Melee',
  damage: 'd8+3',
  damageType: 'phy',
  burden: 1,
  feature: '',
  source: 'custom',
  ...over,
})

const armor = (over: Partial<Armor>): Armor => ({
  id: 'a',
  name: 'Armatura',
  tier: 1,
  baseMajor: 7,
  baseSevere: 15,
  baseScore: 4,
  feature: '',
  source: 'custom',
  ...over,
})

const pc = (over: Partial<PC>): PC => ({ ...newPc(), classId: 'guardian', level: 1, evasionBonus: 0, ...over })

describe('modificatori delle caratteristiche', () => {
  it('legge i modificatori numerici', () => {
    expect(parseFeatureModifiers('Heavy: −1 to Evasion').evasion).toBe(-1)
    const tower = parseFeatureModifiers('Barrier: +2 to Armor Score; −1 to Evasion')
    expect([tower.armorScore, tower.evasion]).toEqual([2, -1])
    expect(parseFeatureModifiers('Very Heavy: −2 to Evasion; −1 to Agility').traits.agility).toBe(-1)
    const difficult = parseFeatureModifiers('Difficult: −1 to all character traits and Evasion')
    expect([difficult.traits.presence, difficult.evasion]).toEqual([-1, -1])
    expect(parseFeatureModifiers('Reliable: +1 to attack rolls').attack).toBe(1)
    expect(parseFeatureModifiers('Brave: −1 to Evasion; +3 to Severe damage threshold').severe).toBe(3)
  })

  it('capisce le caratteristiche personalizzate in italiano', () => {
    const m = parseFeatureModifiers("Pesante: −1 all'Evasione; +2 all'Armatura, +1 a Presenza")
    expect([m.evasion, m.armorScore, m.traits.presence]).toEqual([-1, 2, 1])
  })

  it('capisce le formule del manuale italiano', () => {
    const tower = parseFeatureModifiers('Barriera: +2 al Punteggio di Armatura; −1 all’Evasione')
    expect([tower.armorScore, tower.evasion]).toEqual([2, -1])
    expect(parseFeatureModifiers('Ingombrante: −1 all’Astuzia').traits.finesse).toBe(-1)
    expect(parseFeatureModifiers('Affidabile: +1 ai tiri attacco').attack).toBe(1)
    expect(parseFeatureModifiers('Affidabile: +1 al tiro attacco').attack).toBe(1)
    expect(parseFeatureModifiers('Canalizzante: +1 ai Tiri Incantesimo').spellcast).toBe(1)
    expect(parseFeatureModifiers('Audace: −1 all’Evasione; +3 alla soglia di danno Grave').severe).toBe(3)
    const all = parseFeatureModifiers('Scomoda: −1 a tutti i tratti del personaggio e all’Evasione')
    expect([all.traits.knowledge, all.traits.agility, all.evasion]).toEqual([-1, -1, -1])
    expect(parseFeatureModifiers('Doppia: +2 al danno dell’arma primaria contro bersagli in Mischia').attack).toBe(0)
  })

  it('ignora bonus condizionali o descrittivi', () => {
    const quiet = parseFeatureModifiers('Quiet: You gain a +2 bonus to rolls you make to move silently.')
    expect(quiet.evasion + quiet.armorScore + quiet.attack).toBe(0)
    expect(parseFeatureModifiers('Paired: +2 to primary weapon damage to targets within Melee range').attack).toBe(0)
  })

  it('reliquie sì, pozioni no', () => {
    expect(parseItemModifiers('You gain a +1 bonus to your Agility. You can only carry one relic.').traits.agility).toBe(1)
    expect(parseItemModifiers('You gain a +1 bonus to your next Agility Roll.').traits.agility).toBe(0)
    expect(parseItemModifiers('Ottenete bonus +1 all’Agilità. Potete indossare una sola reliquia.').traits.agility).toBe(1)
    expect(parseItemModifiers('Ottenete bonus +1 alla Forza fino al prossimo riposo.').traits.strength).toBe(0)
    expect(parseItemModifiers('Ottenete bonus +1 al prossimo Tiro Istinto.').traits.instinct).toBe(0)
  })
})

describe('statistiche effettive', () => {
  it('armatura + livello, feature di armatura e scudo', () => {
    const s = pcStats(
      pc({
        level: 2,
        armor: armor({ feature: 'Heavy: −1 to Evasion' }),
        secondaryWeapon: weapon({ category: 'secondary', feature: 'Protective: +1 to Armor Score' }),
      }),
    )
    expect(s.major).toBe(9)
    expect(s.severe).toBe(17)
    expect(s.evasion).toBe(9 - 1)
    expect(s.armorScore).toBe(5)
    expect(s.sources.map((x) => x.source)).toEqual(['Armatura', 'Arma'])
  })

  it('senza armatura: soglie livello / 2 × livello e punteggio 0', () => {
    const s = pcStats(pc({ level: 3, armor: null }))
    expect([s.major, s.severe, s.armorScore]).toEqual([3, 6, 0])
  })

  it('attacco con arma: tratto effettivo, bonus Reliable, Competenza', () => {
    const p = pc({
      proficiency: 2,
      traits: { agility: 2, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 },
      armor: armor({ feature: 'Very Heavy: −2 to Evasion; −1 to Agility' }),
    })
    const a = weaponAttack(p, weapon({ feature: 'Reliable: +1 to attack rolls' }))
    expect(a.trait).toBe('agility')
    expect(a.modifier).toBe(2 - 1 + 1)
    expect(a.damage).toBe('2d8+3')
  })

  it('armi "Spellcast" usano il tratto da incantatore', () => {
    const a = weaponAttack(pc({ spellcastTrait: 'knowledge' }), weapon({ trait: 'Spellcast', damageType: 'mag' }))
    expect(a.trait).toBe('knowledge')
    expect(weaponAttack(pc({ spellcastTrait: '' }), weapon({ damageType: 'mag' })).warnings.length).toBeGreaterThan(0)
  })

  it('mani occupate', () => {
    expect(handsUsed({ primaryWeapon: weapon({ burden: 2 }), secondaryWeapon: null })).toBe(2)
  })
})

describe('oro, consumabili, bottino, carte', () => {
  it('oro: 10 manciate = 1 borsa, 10 borse = 1 forziere', () => {
    expect(addGold({ handfuls: 9, bags: 9, chests: 0 }, 1)).toEqual({ handfuls: 0, bags: 0, chests: 1 })
    expect(addGold({ handfuls: 0, bags: 1, chests: 0 }, -3)).toEqual({ handfuls: 7, bags: 0, chests: 0 })
  })

  it('effetti dei consumabili', () => {
    expect(parseConsumableEffects('Clear 1d4+1 HP.')).toEqual([{ track: 'hp', sign: -1, amount: '1d4+1' }])
    expect(parseConsumableEffects('Mark a Stress and clear a HP.')).toEqual([
      { track: 'stress', sign: 1, amount: '1' },
      { track: 'hp', sign: -1, amount: '1' },
    ])
    expect(parseConsumableEffects('You can eat these leaves to immediately gain 2 Hope.')).toEqual([{ track: 'hope', sign: 1, amount: '2' }])
    expect(parseConsumableEffects('You can eat this meal to clear all HP and Stress.')).toHaveLength(2)
  })

  it('effetti dei consumabili nel manuale italiano', () => {
    expect(parseConsumableEffects('Recuperate 1d4+1 PF.')).toEqual([{ track: 'hp', sign: -1, amount: '1d4+1' }])
    expect(parseConsumableEffects('Marcate uno Stress e recuperate un PF.')).toEqual([
      { track: 'hp', sign: -1, amount: '1' },
      { track: 'stress', sign: 1, amount: '1' },
    ])
    expect(parseConsumableEffects('Potete mangiarle per ottenere immediatamente 2 Speranze.')).toEqual([{ track: 'hope', sign: 1, amount: '2' }])
    expect(parseConsumableEffects('Al risveglio, rimuovete tutto lo Stress.')).toEqual([])
  })

  it.each([
    'Lanciate un d8: con 2 recuperate 3 PF; altrimenti rimuovete 4 Stress.',
    'Scegliete se recuperare 2 PF oppure rimuovere 3 Stress.',
    'Recuperate 2 PF o rimuovete 3 Stress.',
    'Dormite nella tenda. Al mattino recuperate 2 PF.',
    'Dopo otto ore, rimuovete 2 Stress.',
    'Bevete la tisana per recuperare 2 PF al prossimo riposo.',
    'Se il ponte è intatto, recuperate un PF.',
    'Quando entrate nel cerchio, rimuovete 2 Stress.',
    'Durante un riposo, recuperate un PF.',
    'Rimuovete 2 Stress, se il ponte è intatto.',
    'In caso di pioggia, recuperate 2 PF.',
    'Clear 2 HP or clear 3 Stress.',
    'Roll a d8. On a 2, clear 3 HP. Otherwise, clear 4 Stress.',
    'After a full night, clear all Stress.',
    'When you reach the blue tower, gain 2 Hope.',
    'Clear 2 HP after you finish a rest.',
    'Clear 2 HP if your armor is damaged.',
    'Clear 2 HP at your next rest.',
    'On a success, clear 2 HP.',
  ])('non applica recuperi con scelta, condizione o momento da risolvere: %s', (text) => {
    expect(parseConsumableEffects(text)).toEqual([])
  })

  it('conserva recuperi immediati congiunti multipli, senza interpretarli come alternative', () => {
    expect(parseConsumableEffects('Recuperate 2 PF, rimuovete 3 Stress e guadagnate una Speranza.')).toEqual([
      { track: 'hp', sign: -1, amount: '2' },
      { track: 'stress', sign: -1, amount: '3' },
      { track: 'hope', sign: 1, amount: '1' },
    ])
    expect(parseConsumableEffects('Clear all HP and Stress, and gain 2 Hope.')).toEqual([
      { track: 'hp', sign: -1, amount: 'all' },
      { track: 'stress', sign: -1, amount: 'all' },
      { track: 'hope', sign: 1, amount: '2' },
    ])
  })

  it('tiro sul bottino: somma dei d12', () => {
    const entries = [{ id: 'x', kind: 'item' as const, roll: 7, name: 'Sette', text: '', source: 'custom' as const }]
    const r = rollLoot(entries, 'item', 2, () => 0.25)
    expect(r.total).toBe(8)
    expect(rollLoot(entries, 'item', 1, () => 0.5).entry?.name).toBe('Sette')
  })

  it('refresh delle carte ai riposi', () => {
    expect(refreshesOn('Once per long rest, do it.', 'short')).toBe(false)
    expect(refreshesOn('Once per long rest, do it.', 'long')).toBe(true)
    expect(refreshesOn('Once per rest, do it.', 'short')).toBe(true)
    expect(refreshesOn('Once per session, do it.', 'long')).toBe(false)
    expect(refreshesOn('Una volta per riposo lungo, fatelo.', 'short')).toBe(false)
    expect(refreshesOn('Una volta per ogni riposo, fatelo.', 'short')).toBe(true)
    expect(refreshesOn('Una volta per sessione, fatelo.', 'long')).toBe(false)
  })

  it('carte disponibili: domini della classe e multiclasse a metà livello', () => {
    const card = (id: string, domain: string, level: number): DomainCard => ({ id, name: id, domain, level, type: 'Spell', recallCost: 0, text: '', source: 'custom' })
    const lib = [card('v1', 'Valor', 1), card('v3', 'Valor', 3), card('b2', 'Blade', 2), card('s2', 'Sage', 2), card('s3', 'Sage', 3), card('a1', 'Arcana', 1)]
    const me = pc({ classId: 'guardian', level: 5, multiclassDomain: 'Sage' })
    const other = pc({ id: 'o', name: 'Altro', domainCards: [{ id: 'x', card: lib[0], inLoadout: true, exhausted: false, tokens: 0 }] })
    const opts = availableCards(me, lib, [me, other])
    expect(opts.map((o) => o.card.id).sort()).toEqual(['b2', 's2', 's3', 'v1', 'v3'])
    expect(opts.find((o) => o.card.id === 'v1')?.takenBy).toEqual(['Altro'])
  })
})
