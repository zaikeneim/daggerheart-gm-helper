import { describe, expect, it } from 'vitest'
import { parseDomainCards, parseEquipment, splitLootName } from './parseCompendium.ts'
import { normalizeItalianPage } from './vocab.ts'

// Testo inventato con la stessa impaginazione dell'estrazione dal PDF.
const CARDS = `APPENDIX
Domain Card reference
EMBER DOMAIN
SPARK STEP
Level 1 Ember Spell
Recall Cost: 1
Mark a Stress to blink to a point
within Close range.
On arrival, gain a Hope.
BOOK OF COALS
Level 2 Ember Grimoire
Recall Cost: 2
Warm Hands: Clear a Stress.
Heat Haze: Become Hidden.
DOUBLE-EDGED
OATH
Level 3 Ember Ability
Recall Cost: 0
• First bullet
• Second bullet
400 Appendix: Domain Card Reference`

const EQUIPMENT = `primary weapon tables
TIER 1 (LEVEL 1)
Physical Weapons
Name Trait Range Damage Burden Feature
Clay Club Strength Melee d8+1 phy One-Handed Crumbly: −1 to Evasion; the
club breaks on a roll of 1.
Hammer of
Tides Instinct Close d10 mag Two-Handed —
Split Lance Finesse Very Close d10+3
phy or mag Two-Handed —CLAY CLUBHAMMER
Name Tier Trait Range Damage Burden Feature
Rolling
Chair 2 Agility Melee d8+3 phy One-Handed —
Secondary weapon tables
TIER 1 (LEVEL 1)
Name Trait Range Damage Burden Feature
Pot Lid Strength Melee d4 phy One-Handed Protective: +1 to Armor Score
armor tables
TIER 2 (LEVELS 2–4)
Name
Base
Thresholds
Base
Score Feature
Quilted Coat 7 / 15 4 Padded: +1 to Evasion
Iron Barrel 10 / 22 5 Stiff: −1 to Agility; you
can’t swim.
Loot
ITEMS
ROLL Loot description
01 Lucky
Button Once per session, reroll a die.
02 Box of Echoes This box repeats the last thing said near it.
CONSUMABLES
ROLL LOOT description
01 Tiny Tonic Clear 1d4 HP.
02
Jar of
Fog
You can open this jar to fill the room
with fog for 24
hours.`

describe('parseDomainCards', () => {
  const cards = parseDomainCards([{ page: 400, text: CARDS }])

  it('legge nome, livello, dominio, tipo e costo di richiamo', () => {
    expect(cards.map((c) => [c.name, c.level, c.domain, c.type, c.recallCost])).toEqual([
      ['Spark Step', 1, 'Ember', 'Spell', 1],
      ['Book of Coals', 2, 'Ember', 'Grimoire', 2],
      ['Double-Edged Oath', 3, 'Ember', 'Ability', 0],
    ])
  })

  it('ricompone il testo con paragrafi ed elenchi', () => {
    expect(cards[0].text).toBe('Mark a Stress to blink to a point within Close range.\nOn arrival, gain a Hope.')
    expect(cards[1].text).toBe('Warm Hands: Clear a Stress.\nHeat Haze: Become Hidden.')
    expect(cards[2].text).toBe('• First bullet\n• Second bullet')
  })
})

describe('parseEquipment', () => {
  const r = parseEquipment([{ page: 116, text: EQUIPMENT }])

  it('armi primarie: nomi su più righe, righe spezzate, colonna Tier', () => {
    expect(r.weapons.map((w) => [w.name, w.category, w.tier, w.trait, w.range, w.damage, w.damageType, w.burden])).toEqual([
      ['Clay Club', 'primary', 1, 'Strength', 'Melee', 'd8+1', 'phy', 1],
      ['Hammer of Tides', 'primary', 1, 'Instinct', 'Close', 'd10', 'mag', 2],
      ['Split Lance', 'primary', 1, 'Finesse', 'Very Close', 'd10+3', 'phy/mag', 2],
      ['Rolling Chair', 'primary', 2, 'Agility', 'Melee', 'd8+3', 'phy', 1],
      ['Pot Lid', 'secondary', 1, 'Strength', 'Melee', 'd4', 'phy', 1],
    ])
    expect(r.weapons[0].feature).toBe('Crumbly: −1 to Evasion; the club breaks on a roll of 1.')
    expect(r.weapons[1].feature).toBe('')
  })

  it('armature', () => {
    expect(r.armors).toMatchObject([
      { name: 'Quilted Coat', tier: 2, baseMajor: 7, baseSevere: 15, baseScore: 4, feature: 'Padded: +1 to Evasion' },
      { name: 'Iron Barrel', tier: 2, baseMajor: 10, baseSevere: 22, baseScore: 5, feature: 'Stiff: −1 to Agility; you can’t swim.' },
    ])
  })

  it('bottino: oggetti e consumabili numerati in sequenza', () => {
    expect(r.loot.map((l) => [l.kind, l.roll, l.name, l.text])).toEqual([
      ['item', 1, 'Lucky Button', 'Once per session, reroll a die.'],
      ['item', 2, 'Box of Echoes', 'This box repeats the last thing said near it.'],
      ['consumable', 1, 'Tiny Tonic', 'Clear 1d4 HP.'],
      ['consumable', 2, 'Jar of Fog', 'You can open this jar to fill the room with fog for 24 hours.'],
    ])
  })
})

describe('splitLootName', () => {
  it('separa il nome dalla descrizione', () => {
    expect(splitLootName('Minor Health Potion Clear 1d4 HP.')).toEqual({ name: 'Minor Health Potion', text: 'Clear 1d4 HP.' })
    expect(splitLootName('Arcane Cloak A creature with a Spellcast trait')).toEqual({ name: 'Arcane Cloak', text: 'A creature with a Spellcast trait' })
    expect(splitLootName('Ring of Silence Spend a Hope')).toEqual({ name: 'Ring of Silence', text: 'Spend a Hope' })
  })
})

// Edizione italiana (testo inventato). Le tabulazioni segnano il cambio di font del PDF.
const CARTE = `APPENDICE
Carte Dominio
DOMINIO DELLE LAME
PASSO DI BRACE
Abilità delle Lame di Livello 1
Costo di Richiamo: 1
Marcate uno Stress per balzare in un
punto entro distanza Ravvicinata.
DOMINIO VEGETALE
Incantesimo della
Saggezza di Livello 4
Costo di Richiamo: 0
Una volta per riposo lungo, fate crescere un albero.
LIBRO DEI
CARBONI
Grimorio del Codice di
Livello 2
Costo di Richiamo: 2
Mani Calde: Rimuovete uno Stress.
340 Appendice: Carte Dominio`

const EQUIPAGGIAMENTO = `TABELLE DELLE ARMI PRIMARIE
RANGO 1 (LIVELLO 1)
Armi Fisiche
NOME TRATTO PORTATA DANNO IMPUGNATURA CARATTERISTICA
Clava d’Argilla Forza Mischia d8+1 fis A una mano Friabile: −1 all’Evasione; la
clava si spezza con un 1.
Martello
delle Maree Istinto Ravvicinata d10 mag A due mani —
Lancia Divisa Astuzia Prossima d10+3 fis o
mag A due mani Audace: +2 alla soglia di danno
Grave
Sedia
Leggera 2 Tratto da
Incantatore Lontana d6 mag A una mano —
Tabelle delle Armature
RANGO 2 (LIVELLI 2–4)
NOME SOGLIE
BASE
PUNTEGGIO
BASE CARATTERISTICA
Giaco Imbottito 7 / 15 4 Morbido: +1 all’Evasione
Il Bottino
OGGETTI
TIRO BOTTINO DESCRIZIONE
01\tSacco a pelo di prova\tDurante gli interludi, rimuovete uno Stress.
02\tScatola degli
Echi\tQuesta scatola ripete l’ultima cosa detta.
LE SCORTE
TIRO BOTTINO DESCRIZIONE
\t01\tTonico
Minuscolo
\tRecuperate 1d4 PF.
USARE UNA SCORTA`

describe('compendio (edizione italiana)', () => {
  it("carte: dominio e tipo dall'intestazione, anche spezzata su due righe", () => {
    const cards = parseDomainCards([{ page: 340, text: CARTE }], 'it')
    expect(cards.map((c) => [c.name, c.domain, c.level, c.type, c.recallCost])).toEqual([
      ['Passo di Brace', 'Blade', 1, 'Ability', 1],
      ['Dominio Vegetale', 'Sage', 4, 'Spell', 0],
      ['Libro dei Carboni', 'Codex', 2, 'Grimoire', 2],
    ])
    expect(cards[0].text).toBe('Marcate uno Stress per balzare in un punto entro distanza Ravvicinata.')
  })

  it('un numero di pagina isolato prima della carta non entra nel nome', () => {
    const text = ['Testo finale della carta precedente.', '338', 'TOMO INVENTATO', 'Grimorio del Codice di Livello 4', 'Costo di Richiamo: 2', 'Effetto inventato.'].join('\n')
    const cards = parseDomainCards([{ page: 338, text }], 'it')
    expect(cards.map((c) => c.name)).toEqual(['Tomo Inventato'])
  })

  it('armi, armature e bottino', () => {
    const r = parseEquipment([{ page: 119, text: EQUIPAGGIAMENTO }], 'it')
    expect(r.weapons.map((w) => [w.name, w.tier, w.trait, w.range, w.damage, w.damageType, w.burden])).toEqual([
      ['Clava d’Argilla', 1, 'Strength', 'Melee', 'd8+1', 'phy', 1],
      ['Martello delle Maree', 1, 'Instinct', 'Close', 'd10', 'mag', 2],
      ['Lancia Divisa', 1, 'Finesse', 'Very Close', 'd10+3', 'phy/mag', 2],
      ['Sedia Leggera', 2, 'Spellcast', 'Far', 'd6', 'mag', 1],
    ])
    expect(r.weapons[0].feature).toBe('Friabile: −1 all’Evasione; la clava si spezza con un 1.')
    expect(r.weapons[2].feature).toBe('Audace: +2 alla soglia di danno Grave')
    expect(r.armors).toMatchObject([{ name: 'Giaco Imbottito', tier: 2, baseMajor: 7, baseSevere: 15, baseScore: 4, feature: 'Morbido: +1 all’Evasione' }])
    expect(r.loot.map((l) => [l.kind, l.roll, l.name, l.text])).toEqual([
      ['item', 1, 'Sacco a pelo di prova', 'Durante gli interludi, rimuovete uno Stress.'],
      ['item', 2, 'Scatola degli Echi', 'Questa scatola ripete l’ultima cosa detta.'],
      ['consumable', 1, 'Tonico Minuscolo', 'Recuperate 1d4 PF.'],
    ])
  })

  it('pulizia del testo: sillabazione a fine riga e legature', () => {
    expect(normalizeItalianPage('i gioca-\ntori le carte\nEff razione')).toBe('i giocatori\nle carte\nEffrazione')
    expect(normalizeItalianPage('Arci-\nArcanista')).toBe('Arci-\nArcanista')
  })
})

describe('equipaggiamento italiano con colonne e nomi spezzati', () => {
  // Fixture originale: riproduce soltanto il layout, non le descrizioni del manuale.
  const wrapped = `Tabelle delle Armi Primarie
RANGO 2 (LIVELLI 2–4)
\tGuanti di
Nebbia \tConoscenza Mischia d8+5 mag A due mani —
\tLama di Vetro
Nuova \tPresenza Mischia d6+2 fis/
mag A una mano \tMutevole: \tTipo selezionabile.
\tArco di Rame Agilità Lontana d6+4 fis / mag A due mani —
Tabelle delle Armi Secondarie
RANGO 3 (LIVELLI 5–7)
\tScudo di Cera Forza Mischia d4+3 fis A una mano \tVicino: \tUn bonus contro bersagli
di Mischia
\tFilo
Verde \tPresenza Prossima d6+2 mag A una mano \tSottile: \tUn altro effetto.
Tabelle delle Armature
RANGO 4 (LIVELLI 8–10)
\tGiaco di Cenere 12 / 30 6 \tPrimo: \tEffetto precedente.
\tCorazza delle
Stelle \t14 / 37 7 \tSecondo: \tAltro effetto.
\tArmatura dei
Venti \t11 / 29 5
\tTerzo: \tEffetto su riga successiva.
\tImbragatura di Rame \t16 / 42 8
\tQuarto: \tUna caratteristica distinta.`

  it('conserva ogni arma e il tipo misto, anche quando la barra termina una riga', () => {
    const r = parseEquipment([{ page: 1, text: wrapped }], 'it')
    expect(r.weapons.map((w) => [w.name, w.tier, w.damage, w.damageType])).toEqual([
      ['Guanti di Nebbia', 2, 'd8+5', 'mag'],
      ['Lama di Vetro Nuova', 2, 'd6+2', 'phy/mag'],
      ['Arco di Rame', 2, 'd6+4', 'phy/mag'],
      ['Scudo di Cera', 3, 'd4+3', 'phy'],
      ['Filo Verde', 3, 'd6+2', 'mag'],
    ])
    expect(r.weapons[0].feature).toBe('')
    expect(r.weapons[1].feature).toBe('Mutevole: Tipo selezionabile.')
    expect(r.weapons[3].feature).toBe('Vicino: Un bonus contro bersagli di Mischia')
    expect(r.weapons[4].feature).toBe('Sottile: Un altro effetto.')
  })

  it('ricompone i nomi delle armature e separa le caratteristiche sotto le statistiche', () => {
    const r = parseEquipment([{ page: 1, text: wrapped }], 'it')
    expect(r.armors.map((a) => [a.name, a.tier, a.baseMajor, a.baseSevere, a.baseScore, a.feature])).toEqual([
      ['Giaco di Cenere', 4, 12, 30, 6, 'Primo: Effetto precedente.'],
      ['Corazza delle Stelle', 4, 14, 37, 7, 'Secondo: Altro effetto.'],
      ['Armatura dei Venti', 4, 11, 29, 5, 'Terzo: Effetto su riga successiva.'],
      ['Imbragatura di Rame', 4, 16, 42, 8, 'Quarto: Una caratteristica distinta.'],
    ])
  })
})
