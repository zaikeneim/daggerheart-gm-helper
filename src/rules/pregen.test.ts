import { describe, expect, it } from 'vitest'
import type { AdventurePregen, Armor, DomainCard, Weapon } from '../types.ts'
import { encounterPlansFor } from './adventure.ts'
import { pcStats } from './equipment.ts'
import { officialSubclass, pregenToPc } from './pregen.ts'

// Personaggio e compendio inventati per i test.
const pregen: AdventurePregen = {
  id: 'p1',
  name: 'Tessa Brughiera',
  summary: 'Umana montanara, Guerriera — Chiamata del Coraggio',
  intro: 'Difende il ponte.',
  classId: 'warrior',
  subclass: 'Richiamo dell’Audace',
  ancestry: 'Umano',
  community: 'Montanara',
  pronouns: 'lei',
  level: 1,
  proficiency: 1,
  traits: { agility: 1, strength: 2, finesse: 0, instinct: 1, presence: -1, knowledge: 0 },
  evasion: 11,
  armorScore: 4,
  thresholds: { major: 9, severe: 17 },
  hp: null,
  stress: null,
  hope: 2,
  spellcastTrait: '',
  experiences: [{ name: 'Guardia del ponte', bonus: 2 }],
  weapons: [{ slot: 'primary', name: 'Spadone', trait: 'Strength', range: 'Very Close', damage: 'd10+3', damageType: 'phy', feature: 'a due mani' }],
  armor: { name: 'Cotta di maglia', baseScore: 4, baseMajor: 7, baseSevere: 15, feature: '' },
  inventory: ['Pozione di cura (cancella 1d4 PF)', 'corda'],
  gold: "una manciata d'oro",
  domains: ['Blade', 'Bone'],
  features: [{ name: 'Attacco di opportunità', tag: '', text: 'colpisci chi si allontana.' }],
  cards: [
    { kind: 'subclass', name: 'Richiamo dell’Audace', altName: 'Call of the Brave', level: null, recallCost: null, cardType: null, text: 'Coraggio.' },
    { kind: 'domain', name: 'Colpo preciso', altName: 'Precise Strike', level: 1, recallCost: 1, cardType: 'Ability', text: 'Testo del documento.' },
    { kind: 'domain', name: 'Carta inventata', altName: '', level: 1, recallCost: 0, cardType: 'Spell', text: 'Solo nel documento.' },
  ],
  question: 'Chi ti ha insegnato?',
  connections: '«Ti devo la vita».',
}

// compendio in inglese: nomi diversi, statistiche uguali
const library = {
  domainCards: [{ id: 'imp-card-blade-precise-strike', name: 'Precise Strike', domain: 'Blade', level: 1, type: 'Ability', recallCost: 1, text: 'Official text.', source: 'import' }] as DomainCard[],
  weapons: [
    { id: 'imp-wpn-greatsword', name: 'Greatsword', category: 'primary', tier: 1, trait: 'Strength', range: 'Very Close', damage: 'd10+3', damageType: 'phy', burden: 2, feature: 'Massive: −1 to Evasion; on a successful attack, roll an additional damage die and discard the lowest result.', source: 'import' },
  ] as Weapon[],
  armors: [{ id: 'imp-armor-chainmail', name: 'Chainmail Armor', tier: 1, baseMajor: 7, baseSevere: 15, baseScore: 4, feature: 'Heavy: −1 to Evasion', source: 'import' }] as Armor[],
}

describe('pregenerato → PG', () => {
  it('dal manuale: carte, armi e armature ufficiali trovate anche con nomi in un’altra lingua', () => {
    const { pc, fromManual, fromDocument } = pregenToPc(pregen, 'manual', library, 'Il Guado')
    expect(pc.primaryWeapon?.name).toBe('Greatsword')
    expect(pc.armor?.name).toBe('Chainmail Armor')
    expect(pc.domainCards.map((c) => c.card.name)).toEqual(['Precise Strike', 'Carta inventata'])
    expect(pc.domainCards[0].card.text).toBe('Official text.')
    expect(fromManual).toEqual(['armatura Chainmail Armor', 'arma Greatsword', 'carta Precise Strike'])
    expect(fromDocument).toEqual(['carta Carta inventata'])
    // la carta non trovata resta leggibile anche nelle note
    expect(pc.notes).toContain('Carta Carta inventata — dal documento')
    // sottoclasse ufficiale dal nome inglese
    expect(pc.subclass).toBe('Chiamata del Coraggio')
  })

  it('solo dal documento: oggetti e carte personalizzati', () => {
    const { pc, fromManual } = pregenToPc(pregen, 'document', library, 'Il Guado')
    expect(fromManual).toEqual([])
    expect(pc.primaryWeapon).toMatchObject({ name: 'Spadone', burden: 2, source: 'custom', damage: 'd10+3' })
    expect(pc.armor).toMatchObject({ name: 'Cotta di maglia', source: 'custom' })
    expect(pc.domainCards.map((c) => [c.card.name, c.card.text, c.card.domain])).toEqual([
      ['Colpo preciso', 'Testo del documento.', 'Blade'],
      ['Carta inventata', 'Solo nel documento.', ''],
    ])
    expect(pc.subclass).toBe('Richiamo dell’Audace')
  })

  it('le statistiche finali sono quelle della scheda', () => {
    for (const mode of ['manual', 'document'] as const) {
      const { pc } = pregenToPc(pregen, mode, library, 'Il Guado')
      const stats = pcStats(pc)
      expect(stats.evasion).toBe(11)
      expect([stats.major, stats.severe]).toEqual([9, 17])
      expect(pc).toMatchObject({ name: 'Tessa Brughiera', classId: 'warrior', hope: 2, hpMax: 6, stressMax: 6, gold: { handfuls: 1, bags: 0, chests: 0 } })
      expect(pc.items.map((i) => [i.kind, i.name])).toEqual([
        ['consumable', 'Pozione di cura'],
        ['item', 'corda'],
      ])
      expect(pc.hooks).toContain('Chi ti ha insegnato?')
    }
  })

  it('sottoclasse per parola in comune', () => {
    expect(officialSubclass({ ...pregen, classId: 'sorcerer', subclass: 'Origine primordiale', cards: [] })).toBe('Potere Primordiale')
  })
})

describe('piani di scontro', () => {
  it('uno per scena con scontro preparato, solo con le schede importate', () => {
    const adventure = {
      title: 'Il Guado',
      parts: [
        {
          id: 'p',
          title: 'Atto I',
          summary: '',
          scenes: [
            { id: 's1', title: 'Scena 1. La riva', readAloud: [], gmText: '', difficulties: [], adversaryIds: ['a1', 'a2'], environmentId: null, countdowns: [], encounter: { entries: [{ adversaryId: 'a1', count: 3 }, { adversaryId: 'a2', count: 1 }], environmentId: 'e1' } },
            { id: 's2', title: 'Scena 2', readAloud: [], gmText: '', difficulties: [], adversaryIds: [], environmentId: null, countdowns: [] },
          ],
        },
      ],
    }
    let n = 0
    const plans = encounterPlansFor(adventure as never, [{ id: 'a1' }] as never, { pcCount: 4, tier: 1, makeId: () => `enc-${++n}` })
    expect(plans).toEqual([
      {
        id: 'enc-1',
        name: 'La riva — Il Guado',
        pcCount: 4,
        partyTier: 1,
        adjustments: [],
        entries: [{ templateId: 'a1', count: 3 }],
        environmentId: 'e1',
        notes: 'Dall’avventura «Il Guado», Atto I: Scena 1. La riva.',
      },
    ])
  })
})
