import { describe, expect, it } from 'vitest'
import { homebrewPackageFromPdf, parseHomebrewPages, type PdfPageText } from './homebrewPdf.ts'
import { mergeHomebrewPackage, readHomebrewPackage } from './homebrewPackage.ts'
import { EMPTY_HOMEBREW } from '../rules/homebrew.ts'
import type { TextBit } from './printedCards.ts'

/** Testo posizionato come lo dà pdf.js (y dal basso), con la geometria dei PDF ufficiali. Contenuti inventati. */
const bit = (str: string, x: number, y: number, size: number, w = str.length * size * 0.45): TextBit => ({ str, x, y, size, w })
const FOOTER = 'Invented Press 2026-01-02 | Prova inventata'
const page = (n: number, bits: TextBit[]): PdfPageText => ({ page: n, width: 612, height: 792, bits: [...bits, bit(FOOTER, 27, 21.8, 7)] })

const sheet = page(1, [
  bit('TIDE WARDEN', 38, 737.4, 17.7),
  bit('Tide & Bone', 37.3, 723.3, 10.2),
  bit('evasion', 40.5, 649.2, 7.2),
  bit('Start at 9', 44.2, 635.1, 6.5),
  bit('hope', 133.1, 504.9, 9.3, 29.1),
  bit('Spend a Hope to use an experience or help an ally.', 78.5, 491, 6.5, 139.5),
  bit('Undertow Call.', 38.6, 455.2, 7.4, 48),
  bit('Spend 3 Hope to pull an invented wave', 89.6, 455.2, 7.4, 150),
  bit('toward you.', 38.6, 446.3, 7.4, 40),
  bit('experience', 115, 418.5, 9.3, 65.3),
  bit('class feature', 105.8, 248.3, 9.3, 83.6),
  bit('SALT WARD', 38.4, 226.1, 9.3, 55),
  bit('Mark a Stress to raise an invented ward', 38.4, 214.6, 7.4, 190),
  bit('of salt until your next rest.', 38.4, 205.8, 7.4, 100),
  // etichette del tracciato e la colonna dell'inventario: non fanno parte del privilegio
  bit('First Circle', 38.4, 107.3, 7.4, 35.4),
  bit('Second Circle', 84.4, 106.9, 7.4, 44.3),
  bit('inventory weapon', 291.2, 194.3, 8.5, 101.3),
  bit('NAME', 294.9, 168.6, 5.9, 17.1),
])

const guide = page(2, [
  bit('TIDE WARDEN', 38, 737.4, 17.7),
  bit('Character Guide', 37.3, 723.3, 10.2),
  bit('As a tide warden, you guard invented shores.', 261.1, 744.1, 9.3, 200),
  bit('Suggested Traits', 38.2, 697.1, 8.4, 92.6),
  bit('+2 Instinct, +1 Presence', 38.2, 686.5, 7.4, 90),
  bit('inventory', 241.7, 697.1, 8.4, 55.3),
  bit('a shell horn', 241.7, 684.2, 7.4, 45),
  bit('background questions', 94.5, 552, 8.4, 123.6),
  bit('connections', 417.3, 552, 8.4, 69.5),
  bit('Answer any of the following background questions.', 80.8, 537, 7.4, 150.8),
  bit('Which invented tide first spoke', 38.9, 514.1, 7.4, 120),
  bit('your name?', 38.9, 505.5, 7.4, 40),
  bit('Who taught you the salt ward?', 38.5, 462, 7.4, 110),
  bit('What did I promise you at low tide?', 330, 514.1, 7.4, 130),
  bit('Tier 2:', 66.7, 331.7, 9.3, 35.1),
])

const subclasses = page(3, [
  bit('[Artist]', 53.9, 530.7, 4),
  bit('Shell Keeper', 68.6, 647.9, 8, 60),
  bit('Foundation', 109.6, 637.9, 7, 33.4),
  bit('SPELLCAST TRAIT: INSTINCT', 81.1, 627, 7, 90.4),
  bit('Brine Sense.', 47.6, 616.9, 6.8, 40),
  bit('You smell invented storms.', 89, 616.9, 6.8, 100),
  bit('Shell Keeper', 247.8, 647.9, 8, 60),
  bit('Specialization', 284.6, 637.9, 7, 41.7),
  bit('Deep Echo.', 227.1, 627, 6.8, 33),
  bit('Your invented echo returns.', 262, 627, 6.8, 100),
  bit('TIDE WARDEN SUBCLASSES', 580.5, 769.7, 10, 165),
])

const cards = page(4, [
  // prima colonna, prima riga: livello 1, richiamo 2
  bit('1', 56.6, 751.3, 16, 6.3),
  bit('2', 189.5, 749, 10, 6.2),
  bit('Spell', 115.1, 649.5, 6, 22.4),
  bit('Salt LINE', 94.5, 634.4, 8, 50),
  bit('Draw an invented line of salt.', 47.6, 624.5, 6.8, 150),
  bit('Foes hesitate.', 47.6, 616.5, 6.8, 50),
  // seconda colonna: un'abilità con richiamo 0
  bit('3', 236.1, 751.3, 16, 6.3),
  bit('0', 369, 749, 10, 6.2),
  bit('ability', 291.4, 649.5, 6, 29.3),
  bit('Tidal step', 260, 634.4, 8, 60),
  bit('Move with an invented wave.', 227.1, 624.5, 6.8, 120),
  // prima colonna, seconda riga: un grimorio con l'etichetta più in alto (testo lungo)
  bit('5', 54.6, 499.3, 16, 10.4),
  bit('1', 189.5, 497, 10, 6.2),
  bit('Grimoire', 110, 407.5, 6, 32),
  bit('Book of Brine', 68.2, 392.4, 8, 80),
  bit('Read an invented page.', 47.6, 382.5, 6.8, 90),
  bit('TIDE DOMAIN', 580.5, 769.7, 10, 60),
])

const options = { fileName: 'tide-warden.pdf', hp: 7, origin: 'Invented Press 2026-01-02', playtest: true, cardDomain: '', library: EMPTY_HOMEBREW }

describe('PDF homebrew con l’impaginazione ufficiale', () => {
  const content = parseHomebrewPages([sheet, guide, subclasses, cards])

  it('legge la scheda: nome, domini, Evasione, Speranza e privilegi senza etichette del modulo', () => {
    expect(content).toMatchObject({ className: 'Tide Warden', domains: ['Tide', 'Bone'], evasion: 9, source: 'Invented Press 2026-01-02', lang: 'en' })
    expect(content.hopeFeature).toEqual({ name: 'Undertow Call', text: 'Spend 3 Hope to pull an invented wave toward you.' })
    expect(content.features).toEqual([{ name: 'Salt Ward', text: 'Mark a Stress to raise an invented ward of salt until your next rest.' }])
  })

  it('legge la guida: domande ricomposte, legami a parte, consigli per colonna', () => {
    expect(content.backgroundQuestions).toEqual(['Which invented tide first spoke your name?', 'Who taught you the salt ward?'])
    expect(content.connections).toEqual(['What did I promise you at low tide?'])
    expect(content.guide).toContain('As a tide warden, you guard invented shores.')
    expect(content.guide).toContain('Suggested Traits\n+2 Instinct, +1 Presence')
    expect(content.guide).toContain('Inventory\na shell horn')
  })

  it('riunisce gli stadi di una sottoclasse con il tratto da incantatore', () => {
    expect(content.subclasses).toEqual([
      {
        name: 'Shell Keeper',
        spellcast: 'instinct',
        text: '',
        stages: { foundation: [{ name: 'Brine Sense', text: 'You smell invented storms.' }], specialization: [{ name: 'Deep Echo', text: 'Your invented echo returns.' }] },
      },
    ])
  })

  it('carte dominio nella griglia della pagina, col dominio dall’etichetta laterale', () => {
    expect(content.cards.map(({ name, level, recallCost, type, domain, text }) => ({ name, level, recallCost, type, domain, text }))).toEqual([
      { name: 'Salt Line', level: 1, recallCost: 2, type: 'Spell', domain: 'Tide', text: 'Draw an invented line of salt. Foes hesitate.' },
      { name: 'Tidal Step', level: 3, recallCost: 0, type: 'Ability', domain: 'Tide', text: 'Move with an invented wave.' },
      { name: 'Book of Brine', level: 5, recallCost: 1, type: 'Grimoire', domain: 'Tide', text: 'Read an invented page.' },
    ])
    expect(content.cards[0].rect).toEqual({ x: 36, y: 18, w: 180, h: 252 })
    expect(content.cards[1].rect).toEqual({ x: 216, y: 18, w: 180, h: 252 })
    expect(content.cards[2].rect).toEqual({ x: 36, y: 270, w: 180, h: 252 })
  })

  it('diventa un pacchetto homebrew valido: dominio nuovo, dominio del manuale, immagini fuori dal pacchetto', () => {
    const { pack, imageKeys } = homebrewPackageFromPdf(content, options)
    expect(pack).toMatchObject({ id: 'pdf-tide-warden', version: '2026.1.2', playtest: true, domains: [{ id: 'custom-domain-tide', name: 'Tide' }] })
    expect(pack.classes[0]).toMatchObject({ id: 'custom-pdf-tide-warden', name: 'Tide Warden', domains: ['Tide', 'Bone'], evasion: 9, hp: 7, origin: 'Invented Press 2026-01-02' })
    expect(pack.classes[0].notes).toContain('Legami\n• What did I promise you at low tide?')
    expect(pack.cards.map((c) => c.id)).toEqual(['custom-card-tide-salt-line', 'custom-card-tide-tidal-step', 'custom-card-tide-book-of-brine'])
    expect(imageKeys[0]).toBe('homebrew-card:custom-card-tide-salt-line')
    expect(pack.cards[0].image).toBe(imageKeys[0])
    const checked = readHomebrewPackage(JSON.stringify(pack))
    expect(checked.problem).toBeUndefined()
    expect(checked.pack!.cards.every((c) => c.image === undefined)).toBe(true)
  })

  it('riusa un dominio della casa con lo stesso nome e reimportando non duplica nulla', () => {
    const library = { domains: [{ id: 'custom-domain-mio', name: 'tide', description: '' }], packages: [] }
    const { pack } = homebrewPackageFromPdf(content, { ...options, library })
    expect(pack.domains).toEqual([])
    expect(pack.cards[0].domain).toBe('tide')
    const state = { homebrew: library, customClasses: [], domainCards: [] }
    const once = mergeHomebrewPackage(state, pack)
    const twice = mergeHomebrewPackage({ ...state, ...once }, pack)
    expect(twice.domainCards).toHaveLength(3)
    expect(twice.customClasses).toHaveLength(1)
    expect(twice.homebrew.packages.map((p) => p.id)).toEqual(['pdf-tide-warden'])
  })

  it('carte senza etichetta: dominio scelto nell’anteprima; etichette italiane riconosciute', () => {
    const italian = page(1, [
      bit('2', 56.6, 751.3, 16, 6.3),
      bit('1', 189.5, 749, 10, 6.2),
      bit('Incantesimo', 104, 649.5, 6, 44),
      bit('Velo di nebbia', 90, 634.4, 8, 60),
      bit('Un effetto inventato.', 47.6, 624.5, 6.8, 90),
    ])
    const parsed = parseHomebrewPages([italian])
    expect(parsed.lang).toBe('it')
    expect(parsed.cards[0]).toMatchObject({ name: 'Velo di Nebbia', level: 2, recallCost: 1, type: 'Spell', domain: '' })
    const { pack } = homebrewPackageFromPdf(parsed, { ...options, cardDomain: 'Ossa' })
    expect(pack.cards[0].domain).toBe('Bone')
    expect(pack.classes).toEqual([])
    const labelled = parseHomebrewPages([{ ...italian, bits: [...italian.bits, bit('DOMINIO DELLE MAREE', 580.5, 769.7, 10, 90)] }])
    expect(labelled.cards[0].domain).toBe('Maree')
  })

  it('un PDF senza l’impaginazione ufficiale non produce nulla', () => {
    const parsed = parseHomebrewPages([page(1, [bit('Un racconto inventato senza carte.', 40, 700, 10, 200)])])
    expect(parsed.cards).toEqual([])
    expect(parsed.className).toBe('')
    expect(homebrewPackageFromPdf(parsed, options).pack.classes).toEqual([])
  })
})
