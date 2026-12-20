import { describe, expect, it } from 'vitest'
import type { AdversaryTemplate } from '../types.ts'
import { decodeGlyphs, detectSrd, findRanges, glyphText, type OutlineEntry } from './book.ts'
import { CORE_BOOK, withoutOtherBookDuplicates } from './bookSource.ts'
import { parseDomainCards, parseEquipment } from './parseCompendium.ts'
import { parseFrames, splitQuestions } from './parseFrames.ts'
import { parseTieredEquipment } from './parseTieredEquipment.ts'

// SRD 2.0: segnalibri e impaginazione diversi dal manuale; tutti i testi qui sono inventati
const entry = (title: string, page: number, depth = 0): OutlineEntry => ({ title, page, depth, children: [] })
const OUTLINE: OutlineEntry[] = [
  entry('Core Materials', 7),
  entry('Equipment', 55, 1),
  entry('Running An Adventure', 85),
  entry('Adversaries and Environments', 93, 1),
  entry('Tier 1 Adversaries', 97, 3),
  entry('Tier 4 Environments', 178, 3),
  entry('Additional GM Guidance', 183, 1),
  entry('The Saltmarsh Campaign Frame', 184, 1),
  entry('Supplemental Campaign Mechanics', 190),
  entry('Appendix', 206),
]

describe('SRD: sezioni e riconoscimento', () => {
  it('trova le sezioni dai segnalibri dell’SRD', () => {
    expect(findRanges(OUTLINE, 224)).toEqual({ statBlocks: [97, 182], equipment: [55, 84], domainCards: [206, 224], frames: [184, 189], beastforms: null })
    expect(detectSrd(OUTLINE)).toBe(true)
    expect(detectSrd([entry('Chapter 1: Introduction', 3)], 'Daggerheart SRD 12')).toBe(true)
    expect(detectSrd([entry('Chapter 1: Introduction', 3)], 'Core Rulebook')).toBe(false)
  })

  it('ricostruisce cifre e punteggiatura dai nomi dei glifi', () => {
    expect(glyphText('three.tnum')).toBe('3')
    expect(glyphText('comma.tab')).toBe(',')
    expect(glyphText('f_f_i')).toBe('ffi')
    expect(glyphText('uni00E4')).toBe('ä')
    expect(glyphText('g42')).toBeNull()
    const differences: string[] = []
    differences[0x1d] = 'one.tnum'
    differences[0x1c] = 'two.tnum'
    differences[0x1f] = 'comma.tab'
    expect(decodeGlyphs('Difficulty: \u001d\u001c | Run\u001f hide', differences)).toBe('Difficulty: 12 | Run, hide')
    expect(decodeGlyphs('senza font \u001d', undefined)).toBe('senza font ')
  })
})

describe('SRD: modello di campagna', () => {
  const FRAME = [
    // nell'SRD il titolo della sezione è molte righe sopra il primo frame
    '\tCAMPAIGN FRAMES',
    '\tA campaign frame gives you tools for a kind of story.',
    'Each campaign frame includes the following sections.',
    '• A \tpitch \tto present to players',
    '• Suggestions on \ttone and themes',
    '• An overview of the \tbackground',
    '• \tPrinciples \tfor players and GMs',
    '• Unique setting \tdistinctions',
    '• An \tinciting incident',
    '• \tSpecial mechanics',
    '• \tQuestions to consider \tduring session zero',
    'You can find the maps elsewhere.',
    '\tThe Saltmarsh',
    '\tWhen the tides stop, the marsh begins',
    'to remember what it swallowed.',
    'Designed by Nessuno Inventato',
    '\tCOMPLEXITY RATING: \t••',
    '\tTHE PITCH',
    '\tRead this section to your players to introduce them to the campaign.',
    'The water is gone and the drowned towns are waking.',
    '\tSESSION ZERO QUESTIONS',
    '\tAsk any of these questions to your players, or make your own.',
    'What did your village leave in the marsh',
    'when the water was still high?',
    'Who taught you the songs that keep the reeds quiet?',
    'Your character found a bell in the mud. Where is it now and',
    'why does it ring at night?',
    '\t189Daggerheart SRD',
  ].join('\n')

  it('titolo non in maiuscolo, complessità maiuscola, domande senza punti elenco, piè di pagina dell’SRD', () => {
    const [frame] = parseFrames([{ page: 189, text: FRAME }], 'en')
    expect(frame).toMatchObject({ name: 'The Saltmarsh', complexity: 2, designers: 'Nessuno Inventato' })
    expect(frame.sessionZeroQuestions).toEqual([
      'What did your village leave in the marsh when the water was still high?',
      'Who taught you the songs that keep the reeds quiet?',
      'Your character found a bell in the mud. Where is it now and why does it ring at night?',
    ])
    expect(JSON.stringify(frame)).not.toContain('Daggerheart SRD')
  })

  it('le domande con i punti elenco restano come prima', () => {
    expect(splitQuestions(['• Who are you?', '• Where do you', 'come from?', 'Example: not a question']).questions).toEqual(['Who are you?', 'Where do you come from?'])
  })
})

describe('SRD: equipaggiamento e carte', () => {
  it('tabelle per rango nelle meccaniche supplementari', () => {
    const page = [
      'SALT CAMPAIGNS',
      '\tYou can use the following mechanics in a salty campaign.',
      '\tPrimary Weapons',
      '\tName Trait Range Damage Burden Feature',
      '\tHarpoon \tFinesse Far Tier 1: d8+1 phy',
      'Tier 2: d8+4 phy',
      'Tier 3: d8+7 phy',
      'Tier 4: d8+10 phy',
      'One-Handed \tTethered: \tPull the target closer.',
      '\tArmor',
      '\tName',
      'Base',
      'Thresholds',
      'Base',
      'Score Feature',
      '\tKelp Coat \tTier 1: 4/10',
      'Tier 2: 6/15',
      'Tier 3: 8/22',
      'Tier 4: 10/31',
      'Tier 1: 3',
      'Tier 2: 4',
      'Tier 3: 5',
      'Tier 4: 6',
      '\tSlick: \tGain advantage to escape a grapple.',
      'LOOT',
    ].join('\n')
    const { weapons, armors } = parseTieredEquipment([{ page: 197, text: page }])
    expect(weapons.map((w) => [w.name, w.tier, w.damage, w.frame])).toEqual([
      ['Harpoon', 1, 'd8+1', 'Salt Campaigns'],
      ['Harpoon', 2, 'd8+4', 'Salt Campaigns'],
      ['Harpoon', 3, 'd8+7', 'Salt Campaigns'],
      ['Harpoon', 4, 'd8+10', 'Salt Campaigns'],
    ])
    expect(armors.map((a) => [a.name, a.tier, a.baseMajor, a.baseSevere, a.baseScore])).toEqual([
      ['Kelp Coat', 1, 4, 10, 3],
      ['Kelp Coat', 2, 6, 15, 4],
      ['Kelp Coat', 3, 8, 22, 5],
      ['Kelp Coat', 4, 10, 31, 6],
    ])
    // senza il titolo "… CAMPAIGNS" (pagine dei manuali) la tabella non si legge in questo modo
    expect(parseTieredEquipment([{ page: 197, text: page.replace('SALT CAMPAIGNS', 'SALT') }]).weapons).toEqual([])
  })

  it('nome d’arma su due righe con lettere accentate; trattini davanti al nome di una carta', () => {
    const equipment = ['TIER 4 (LEVELS 8–10)', 'Magic Weapons', '\tEthereal', 'Zweihänder', '\tInstinct Very Close d10+9 mag Two-Handed \tEthereal: \tIt lasts until the end of the scene.'].join('\n')
    expect(parseEquipment([{ page: 65, text: `PRIMARY WEAPON TABLES\n${equipment}` }], 'en').weapons.map((w) => w.name)).toEqual(['Ethereal Zweihänder'])
    const cards = ['SAGE DOMAIN', '\t--MOSS LANTERN', 'Level 8 Sage Spell', 'Recall Cost: 2', 'Light the way for your allies.'].join('\n')
    expect(parseDomainCards([{ page: 220, text: cards }], 'en').map((c) => c.name)).toEqual(['Moss Lantern'])
  })
})

describe('doppioni tra libri', () => {
  const adv = (id: string, name: string, tier = 1) => ({ id, name, tier, source: 'import' }) as unknown as AdversaryTemplate
  it('salta ciò che un altro libro ha già, non ciò che sta per essere sostituito', () => {
    const existing = [adv('imp~hope-fear~adv-1-fogwing', 'Fogwing'), adv('imp-adv-1-old', 'Old Core')]
    const incoming = [adv('imp-adv-1-fogwing', 'Fogwing'), adv('imp-adv-2-fogwing', 'Fogwing', 2), adv('imp-adv-1-old', 'Old Core')]
    const { kept, skipped } = withoutOtherBookDuplicates(incoming, existing, CORE_BOOK)
    expect(skipped.map((x) => x.id)).toEqual(['imp-adv-1-fogwing'])
    expect(kept.map((x) => x.id)).toEqual(['imp-adv-2-fogwing', 'imp-adv-1-old'])
  })
})
