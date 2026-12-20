import { describe, expect, it } from 'vitest'
import { officialSubclass, pregenToPc } from '../rules/pregen.ts'
import type { AdventurePregen } from '../types.ts'
import type { DocBlock } from './adventure/docBlocks.ts'
import { parseLooseEnvironment } from './adventure/looseStatBlock.ts'
import { gridCardLines, pdfLinesToBlocks, type PdfItem } from './adventure/pdf.ts'
import { structureAdventure } from './adventure/structure.ts'
import { detectPdf } from './detectFile.ts'
import { isOfficialSheet, officialSheetsInPages, parseOfficialSheet, type SheetItem } from './officialSheet.ts'

// Formati delle avventure e delle schede ufficiali: tutti i testi e i personaggi sono inventati

const h = (text: string, level: 1 | 2 | 3 = 3): DocBlock => ({ kind: 'heading', level, text })
const p = (text: string): DocBlock => ({ kind: 'para', text, style: 'body' })

const ADVENTURE: DocBlock[] = [
  h('THE LANTERN FAIR', 1),
  h('A tier 1 Daggerheart adventure for 3–5 players, in which the party chases a stolen lantern'),
  p('Designed by Nessuno Inventato'),
  h('Complexity Rating: ••', 2),
  h('PITCH'),
  p('A night market, a missing lantern, a chase across the rooftops.'),
  h('TONE & FEEL'),
  p('Cozy, Mysterious'),
  h('MAYOR ODELIA “ODIE” FENN'),
  p('Wanderborne Human (she/her)\nThe Host'),
  p('She smiles at everyone and trusts no one.'),
  h('CHARACTERS & LOCATIONS'),
  p('The following people and places matter.'),
  h('WICK THE LAMPLIGHTER'),
  p('Highborne Faun (he/him)\nKeeper of the Lanterns'),
  p('He knows every light in town.'),
  h('MILLHAVEN DOCKS'),
  p('Fog, ropes, and creaking boards.'),
  h('A FAIR OF LANTERNS'),
  h('ACT ONE'),
  h('THE MARKET'),
  p('The stalls open at dusk.'),
  h('ROOFTOP RUNNER'),
  p('Tier 1 Skulk'),
  p(
    'A quick thief in a patched cloak\nMotives & Tactics: Flee, hide, taunt\nDifficulty: 12 | Thresholds: 5/10 | HP: 4 | Stress: 3\nATK: +1 | Hook Knife: Melee | 1d6+2 phy\nExperience: Climber +2',
  ),
  p('FEATURES'),
  p('Slippery – Passive. The Runner can’t be Restrained.\nTaunt – Action. Mark a Stress to make a target within Close range\nVulnerable until they act.'),
  h('ROOFTOP CHASE'),
  p('Tier 1 Event'),
  p('Leaping between roofs\nImpulses: Split the party, raise the\nstakes\nDifficulty: 12\nAdversaries: Rooftop Runner,\nCity Guards'),
  p('FEATURES'),
  p('Loose Tiles – Passive. A failed roll means a fall to Very Close range below.'),
  h('CREDITS'),
  p('Lots of people.'),
]

describe('avventure ufficiali', () => {
  const draft = structureAdventure(ADVENTURE, { fileName: 'lantern.pdf', kind: 'pdf', now: 0 })
  const a = draft.adventure

  it('sottotitolo con rango e giocatori, presentazione con le sue sottosezioni', () => {
    expect(a.title).toBe('The Lantern Fair')
    expect(a.meta).toMatchObject({ partySize: '3–5', tier: 1 })
    expect(a.premise).toContain('**Complexity Rating: ••**')
    expect(a.premise).toContain('**Pitch**')
    expect(a.premise).toContain('**Tone & Feel**\n\nCozy, Mysterious')
    expect(a.appendix.map((e) => e.name)).not.toContain('Pitch')
    expect(JSON.stringify(a)).not.toContain('Lots of people')
  })

  it('PNG dalla riga dei pronomi, luoghi senza, titolo di pagina sopra l’atto', () => {
    expect(a.cast.map((c) => [c.name, c.tag])).toEqual([
      ['Mayor Odelia “Odie” Fenn', 'Wanderborne Human (she/her) · The Host'],
      ['Wick the Lamplighter', 'Highborne Faun (he/him) · Keeper of the Lanterns'],
    ])
    expect(a.cast[0].text).toContain('trusts no one')
    expect(a.locations.map((l) => l.name)).toEqual(['Millhaven Docks'])
    expect(a.parts.map((x) => x.title)).toEqual(['Act One — A Fair of Lanterns'])
    expect(a.parts[0].scenes.map((s) => s.title)).toEqual(['The Market'])
  })

  it('schede con il rango nel paragrafo sotto il nome, privilegi «Nome – Passive.»', () => {
    expect(draft.adversaries).toHaveLength(1)
    const [runner] = draft.adversaries
    expect(runner.confidence).toBe('high')
    expect(runner.template).toMatchObject({ name: 'Rooftop Runner', type: 'Skulk', difficulty: 12, major: 5, severe: 10, hp: 4, stress: 3, atk: 1, attackName: 'Hook Knife', damage: '1d6+2' })
    expect(runner.template.features.map((f) => [f.name, f.kind])).toEqual([
      ['Slippery', 'Passive'],
      ['Taunt', 'Action'],
    ])
    expect(runner.template.features[1].text).toBe('Mark a Stress to make a target within Close range Vulnerable until they act.')
    const [chase] = draft.environments
    expect(chase.template).toMatchObject({ name: 'Rooftop Chase', type: 'Event', difficulty: 12, impulses: 'Split the party, raise the stakes', potentialAdversaries: 'Rooftop Runner, City Guards' })
    expect(chase.template.features.map((f) => f.name)).toEqual(['Loose Tiles'])
  })

  it('i campi su una riga sola restano come prima', () => {
    const env = parseLooseEnvironment({ id: 'e', name: 'Bosco', header: 'Tier 1 Exploration', body: 'Impulses: Hide the path\nDifficulty: 11\nOld Roots - Passive: The ground is uneven.' })
    expect(env.template.impulses).toBe('Hide the path')
    expect(env.template.features.map((f) => f.name)).toEqual(['Old Roots'])
  })
})

/** Il modulo della scheda: etichette stampate e valori scritti sopra, alle posizioni del modulo ufficiale */
function sheet(values: Partial<Record<string, string>> = {}): SheetItem[] {
  const t = (x: number, y: number, size: number, text: string): SheetItem => ({ x, y, size, text })
  const v = { name: 'Mira Thornwell', pronouns: 'She/Her', heritage: 'Wildborne Elf', subclass: 'Wordsmith', class: 'BARD', domains: 'GRACE & CODEX', armor: 'Leather Armor', ...values }
  return [
    // modulo
    t(216, 42, 5, 'name'), t(396, 42, 5, 'pronouns'), t(207, 61, 5, 'heritage'), t(368, 61, 5, 'Subclass'), t(540, 80, 7, 'level'),
    t(208, 100, 6, 'agility'), t(271, 100, 6, 'strength'), t(333, 100, 6, 'FINESSE'), t(395, 100, 6, 'Instinct'), t(459, 100, 6, 'presence'), t(520, 100, 6, 'knowledge'),
    t(41, 145, 7, 'evasion'), t(105, 145, 7, 'armor'), t(98, 185, 9, 'DAMAGE & HEALTH'), t(385, 185, 9, 'active weapons'),
    t(56, 212, 7, 'MINOR'), t(136, 212, 7, 'major'), t(217, 212, 7, 'severe'), t(291, 209, 8, 'PRIMARY'), t(298, 234, 6, 'NAME'),
    t(133, 289, 9, 'hope'), t(291, 295, 8, 'secondary'), t(79, 303, 7, 'Spend a Hope to Utilize an Experience or Help an Ally.'),
    t(115, 376, 9, 'experience'), t(393, 384, 9, 'active armor'), t(405, 485, 8, 'INVENTORY'), t(134, 505, 8, 'gold'), t(106, 553, 9, 'class feature'),
    t(291, 600, 8, 'inventory weapon'), t(495, 599, 6, 'PRIMARY'), t(36, 760, 7, 'Daggerheart © Nessuno 2099'),
    // valori
    t(36, 56, 18, v.class!), t(35, 70, 10, v.domains!), t(238, 48, 9, v.name!), t(435, 49, 10, v.pronouns!), t(240, 67, 9, v.heritage!), t(404, 67, 9, v.subclass!), t(548, 66, 21, '1'),
    t(225, 124, 19, '+1'), t(287, 124, 19, '0'), t(349, 124, 19, '-1'), t(412, 124, 19, '0'), t(471, 124, 19, '+2'), t(536, 124, 19, '+1'),
    t(51, 132, 21, '10'), t(113, 132, 21, '3'), t(102, 220, 15, '7'), t(182, 220, 15, '14'),
    t(298, 222, 9, 'Longbow'), t(414, 222, 9, 'Agility / Far'), t(500, 222, 9, 'd8+3 phy'), t(297, 247, 9, 'Cumbersome:'), t(350, 247, 9, '−1 to Finesse'),
    t(30, 341, 9, 'Bright Idea:'), t(92, 341, 9, 'Spend 3 Hope to light up'), t(30, 352, 9, 'the room.'),
    t(41, 395, 9, 'Songsmith'), t(235, 395, 14, '+2'), t(41, 413, 9, 'Lost Heir'), t(235, 413, 14, '+2'),
    t(298, 406, 9, v.armor!), t(446, 406, 9, '6 / 13'), t(522, 406, 9, '3'),
    t(298, 497, 9, 'Torch'), t(298, 516, 9, 'Flute'),
    t(35, 581, 9, 'Encore:'), t(60, 581, 9, 'Once per scene, repeat'), t(35, 592, 9, 'a song.'),
  ]
}

describe('schede ufficiali compilate', () => {
  it('legge i valori dalla posizione rispetto alle etichette del modulo', () => {
    const items = sheet()
    expect(isOfficialSheet(items)).toBe(true)
    const pc = parseOfficialSheet(items, 'x')!
    expect(pc).toMatchObject({
      name: 'Mira Thornwell',
      pronouns: 'She/Her',
      classId: 'bard',
      subclass: 'Oratore',
      ancestry: 'Elfo',
      community: 'Forestale',
      level: 1,
      proficiency: 1,
      traits: { agility: 1, strength: 0, finesse: -1, instinct: 0, presence: 2, knowledge: 1 },
      evasion: 10,
      armorScore: 3,
      thresholds: { major: 7, severe: 14 },
      domains: ['Grace', 'Codex'],
      experiences: [
        { name: 'Songsmith', bonus: 2 },
        { name: 'Lost Heir', bonus: 2 },
      ],
      weapons: [{ slot: 'primary', name: 'Longbow', trait: 'Agility', range: 'Far', damage: 'd8+3', damageType: 'phy', feature: 'Cumbersome: −1 to Finesse' }],
      armor: { name: 'Leather Armor', baseMajor: 6, baseSevere: 13, baseScore: 3 },
      inventory: ['Torch', 'Flute'],
    })
    expect(pc.features).toEqual([
      { name: 'Bright Idea', tag: 'Speranza', text: 'Spend 3 Hope to light up the room.' },
      { name: 'Encore', tag: '', text: 'Once per scene, repeat a song.' },
    ])
    expect(parseOfficialSheet(sheet({ armor: 'None' }), 'y')!.armor?.name).toBe('Senza armatura')
  })

  it('salta le pagine che non sono il modulo, riconosce il PDF', () => {
    expect(officialSheetsInPages([[{ x: 10, y: 10, size: 17, text: 'CHARACTER SHEET' }], sheet()]).map((s) => s.id)).toEqual(['sheet-2'])
    expect(detectPdf({ fileName: 'party.pdf', outline: [], sample: 'DAMAGE & HEALTH active weapons class feature' })).toEqual({ kind: 'pcs', sure: true })
  })

  it('legge il modulo italiano Base e Hope & Fear senza importare le istruzioni stampate', () => {
    const labels: Record<string, string> = {
      name: 'nome', pronouns: 'pronomi', heritage: 'retaggio', subclass: 'classe e Sottoclasse', level: 'livello',
      agility: 'agilità', strength: 'forza', finesse: 'astuzia', instinct: 'istinto', presence: 'presenza', knowledge: 'conoscenza',
      evasion: 'evasione', armor: 'armatura', 'damage & health': 'DANNO E SALUTE', 'active weapons': 'ARMI EQUIPAGGIATE',
      minor: 'Minore', major: 'MAGGIORE', severe: 'GRAVE', primary: 'PRIMAria', secondary: 'secondarIA', hope: 'SPERANZA',
      experience: 'ESPERIENZE', 'active armor': 'ARMATURA INDOSSATA', inventory: 'INVENTARIO', gold: 'oro',
      'class feature': 'PRIVILEGI DI CLASSE', 'inventory weapon': 'ARMA IN INVENTARIO',
      'spend a hope to utilize an experience or help an ally.': 'Spendete una Speranza per usare un’Esperienza o Aiutare un Alleato',
    }
    const items = sheet({ class: 'ASSASSINO', domains: 'Lame e Mezzanotte', heritage: 'Elfo Forestale', subclass: 'Gilda dei Carnefici' })
      .map((item) => ({ ...item, text: labels[item.text.toLowerCase()] ?? item.text }))
    items.find((item) => item.text === 'Longbow')!.text = 'Arco Lungo'
    items.find((item) => item.text === 'Agility / Far')!.text = 'Agilità / Lontana'
    items.push({ x: 220, y: 150, size: 6, text: 'Usare uno Strumento' })
    items.push({ x: 35, y: 605, size: 9, text: 'PRIVILEGIO DI PROVA' }, { x: 35, y: 616, size: 9, text: 'Una descrizione conservata.' })
    expect(isOfficialSheet(items)).toBe(true)
    const parsed = parseOfficialSheet(items, 'it')!
    expect(parsed).toMatchObject({ name: 'Mira Thornwell', classId: 'assassin', subclass: 'Gilda dei Carnefici', domains: ['Blade', 'Midnight'],
      traits: { agility: 1, strength: 0, finesse: -1, instinct: 0, presence: 2, knowledge: 1 },
      evasion: 10, armorScore: 3, thresholds: { major: 7, severe: 14 }, inventory: ['Torch', 'Flute'] })
    expect(parsed.features).toContainEqual({ name: 'PRIVILEGIO DI PROVA', tag: '', text: 'Una descrizione conservata.' })
    expect(JSON.stringify(parsed)).not.toContain('Spendete una Speranza')
    const converted = pregenToPc(parsed, 'manual', { domainCards: [], armors: [], weapons: [{ id: 'longbow', name: 'Longbow', category: 'primary', tier: 1, trait: 'Agility', range: 'Far', damage: 'd8+3', damageType: 'phy', burden: 2, feature: 'Caratteristica del compendio.', source: 'import' }] }, 'gruppo.pdf')
    expect(converted.fromManual).toContain('arma Longbow')
    expect(converted.pc.primaryWeapon).toMatchObject({ name: 'Longbow', burden: 2, trait: 'Agility', feature: 'Caratteristica del compendio.' })
    const blank = items.filter((item) => item.text !== 'Mira Thornwell')
    expect(isOfficialSheet(blank)).toBe(true)
    expect(parseOfficialSheet(blank, 'empty')).toBeNull()
  })

  it('una sottoclasse col nome giusto non diventa quella con una parola in comune', () => {
    const base = { classId: 'druid', cards: [] } as unknown as AdventurePregen
    expect(officialSubclass({ ...base, subclass: 'Custode del Rinnovamento' })).toBe('Custode del Rinnovamento')
    expect(officialSubclass({ ...base, subclass: 'custode del rinnovamento' })).toBe('Custode del Rinnovamento')
  })
})

describe('carte da ritagliare in griglia', () => {
  // coordinate del PDF: y cresce verso l'alto
  const it_ = (x: number, top: number, size: number, text: string): PdfItem => ({ x, y: 792 - top, size, text, eol: false })
  const NOBLES = [
    ['LADY ASH', 'A tall woman in grey', 'The queen’s cousin'],
    ['LORD BRAMBLE', 'Wears a crown of thorns and a broad-', 'Owes money to everyone'],
    ['SIR PIP', 'Tiny, loud, armoured', 'Captain of nothing'],
  ]
  const page: PdfItem[] = [it_(60, 60, 11, 'NOBLE CARDS (NPCS)'), it_(60, 80, 9, 'Cut out the cards below.')]
  ;[60, 228, 396].forEach((x, c) => {
    ;[110, 210, 310].forEach((top, r) => {
      const card = r < 2 ? NOBLES[(r * 3 + c) % 3] : ['NAME:', '', '']
      page.push(it_(x, top, 8, card[0]), it_(x, top + 19, 9, 'Description:'), it_(x + 50, top + 19, 9, card[1]))
      if (card[1].endsWith('-')) page.push(it_(x, top + 30, 9, 'shouldered'))
      page.push(it_(x, top + 60, 9, 'Connection:'), it_(x + 50, top + 60, 9, card[2]))
    })
  })
  page.push(it_(64, 700, 9, 'Note: blank cards are for your own NPCs.'), it_(300, 765, 10, '7'))

  it('ogni carta diventa una riga, in ordine di lettura; il resto della pagina resta com’è', () => {
    const lines = gridCardLines(page)!
    expect(lines.map((l) => l.text.split('\n')[0])).toEqual(['NOBLE CARDS (NPCS)', 'Cut out the cards below.', 'LADY ASH', 'LORD BRAMBLE', 'SIR PIP', 'LADY ASH', 'LORD BRAMBLE', 'SIR PIP', 'NAME:', 'NAME:', 'NAME:', 'Note: blank cards are for your own NPCs.', '7'])
    expect(lines[3].text).toBe('LORD BRAMBLE\nDescription: Wears a crown of thorns and a broad-shouldered\nConnection: Owes money to everyone')
    // una pagina normale non è una griglia
    expect(gridCardLines(page.filter((i) => !/Description|Connection|NAME/.test(i.text)))).toBeNull()
  })

  it('le carte dei PNG nella sezione dei PNG; le vuote no', () => {
    const blocks = pdfLinesToBlocks([gridCardLines(page)!])
    const { adventure } = structureAdventure([h('NOBLE PARTY', 1), ...blocks], { fileName: 'nobles.pdf', kind: 'pdf', now: 0 })
    expect(adventure.cast.map((c) => c.name)).toEqual(['Lady Ash', 'Lord Bramble', 'Sir Pip', 'Lady Ash', 'Lord Bramble', 'Sir Pip'])
    expect(adventure.cast[0].text).toBe('A tall woman in grey\n\nConnection: The queen’s cousin')
    expect(adventure.appendix.map((e) => e.text)).toContain('Note: blank cards are for your own NPCs.')
  })

  it('lettere spaziate di una carta ("T H I S") tornano parole', () => {
    const gifts: PdfItem[] = []
    ;[141, 393].forEach((x) => [105, 267, 431].forEach((top, r) => gifts.push(it_(x, top, 10, 'T H I S'), it_(x + 34, top, 10, 'G I F T'), it_(x - 20, top + 21, 19, `Shiny ${r}`), it_(x + 16, top + 39, 10, 'What is it?'))))
    const lines = gridCardLines(gifts)!
    expect(lines[0]).toMatchObject({ text: 'THIS GIFT\nShiny 0\nWhat is it?', size: 10 })
  })
})
