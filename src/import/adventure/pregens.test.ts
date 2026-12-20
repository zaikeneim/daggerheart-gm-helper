import { describe, expect, it } from 'vitest'
import { markdownToBlocks } from './markdown.ts'
import { parseCard, parseWeaponLine } from './pregens.ts'
import { structureAdventure } from './structure.ts'

// Avventura inventata con pregenerati, schede in elenco e scontri: nessun testo pubblicato.
const MD = `# Il Guado delle Rane
3–4 personaggi di livello 1 (Tier 1) · Una sessione

## Personaggi pregenerati

## Tessa Brughiera

**Umana della comunità dei montanari (Ridgeborne), Guerriera — Chiamata del Coraggio.**

### Presentazione

Tessa difende il ponte da anni.

**Domanda sul passato:** chi ti ha insegnato a combattere? Risposta: ______

**Legami:** «Ti devo la vita».

### Scheda pregenerata

| Campo | Valore |
|---|---|
| Pronomi | lei |
| Livello / Competenza | 1 / 1 |
| Agilità / Forza / Astuzia | +1 / +2 / 0 |
| Istinto / Presenza / Conoscenza | +1 / −1 / 0 |
| Evasione / Punteggio Armatura | 11 / 4 |
| Soglie danno | 8 / 16 |
| Soglie base dell'armatura | 7 / 15 |
| Esperienze | Guardia del ponte +2; Sguardo d'acciaio +2 |
| Arma primaria | Spadone: Forza, Molto Ravvicinata, \`1d10+3\` fisico; a due mani |
| Armatura | Cotta di maglia, Punteggio base 4 |
| Inventario | Pozione di cura (cancella \`1d4\` PF); corda |
| Risorse iniziali | 2 Speranze; una manciata d'oro |
| Domini | Lama e Osso |

#### Privilegi di classe

**Attacco di opportunità:** quando un nemico si allontana, puoi colpirlo.

**Nessuna tregua — capacità di Speranza:** spendi 3 Speranze per ritirare i danni.

### Carte della Dotazione di livello 1

**Comunità — Ridgeborne:** gente di montagna. **Passo sicuro:** vantaggio sui terreni impervi.

**Sottoclasse — Chiamata del Coraggio (Call of the Brave), Fondamento.** **Coraggio:** quando fallisci con Paura guadagni Speranza.

**Dominio — Colpo preciso (Precise Strike):** abilità di livello 1, costo di recupero 1. Aggiungi +2 al danno.

**Promemoria della carta:** nota solo per il tavolo.

## Guida del GM

Testo riservato che non è un personaggio.

## Atto I — Il guado

### Scena 1. La riva — Da leggere

> L'acqua è bassa e fredda.

Tre Rane di fango emergono dal guado. Chiedi un tiro di **Istinto, Difficoltà 12**.

#### Scheda: Rana di fango (riferimento comune per tre creature)

- **Rango:** 1; **ruolo:** Picchiatore (Bruiser).
- **Attacco:** Lingua, Molto Ravvicinata, \`1d8+2\` danni fisici; **mod. attacco:** \`+1\`.
- **Difficoltà:** \`11\`; **soglie:** danno Maggiore \`6\`, Grave \`11\`; **PF:** \`4\` ciascuna; **Stress:** \`2\` ciascuna.
- **Balzo — Azione:** spendi una Paura per saltare su un PG.

Tracciamento: Rana n. 1 \`[ ][ ][ ][ ]\`; n. 2 \`[ ][ ][ ][ ]\`; n. 3 \`[ ][ ][ ][ ]\`.

#### Scheda ambiente: Guado limaccioso

- **Rango:** 1; **tipo:** Attraversamento.
- **Fango che risucchia — Passiva:** chi si muove nel guado marca uno Stress.

### Scena 2. Il rituale

Metti sul tavolo un d6 che mostri 6: è il conto alla rovescia del rituale. Due Rane di fango sorvegliano la riva.

## Fazioni

### I Pescatori del Guado

Vogliono il ponte libero.
`

let n = 0
const draft = () => structureAdventure(markdownToBlocks(MD), { fileName: 'guado.md', kind: 'markdown', makeId: (p) => `${p}-${++n}` })

describe('pregenerati da Markdown', () => {
  const { adventure } = draft()
  const [tessa] = adventure.pregens ?? []

  it('un solo personaggio: la guida del GM resta in appendice', () => {
    expect(adventure.pregens?.map((p) => p.name)).toEqual(['Tessa Brughiera'])
    expect(adventure.appendix.some((e) => e.name === 'Guida del GM' && e.text.includes('Testo riservato'))).toBe(true)
  })

  it('classe, sottoclasse, ascendenza e comunità', () => {
    expect(tessa).toMatchObject({ classId: 'warrior', subclass: 'Chiamata del Coraggio', ancestry: 'Umano', community: 'Montanara', pronouns: 'lei' })
  })

  it('scheda: tratti, Evasione, soglie, esperienze, risorse, domini', () => {
    expect(tessa.traits).toEqual({ agility: 1, strength: 2, finesse: 0, instinct: 1, presence: -1, knowledge: 0 })
    expect(tessa).toMatchObject({ level: 1, proficiency: 1, evasion: 11, armorScore: 4, thresholds: { major: 8, severe: 16 }, hope: 2, gold: "una manciata d'oro" })
    expect(tessa.experiences).toEqual([
      { name: 'Guardia del ponte', bonus: 2 },
      { name: "Sguardo d'acciaio", bonus: 2 },
    ])
    expect(tessa.domains).toEqual(['Blade', 'Bone'])
    expect(tessa.inventory).toEqual(['Pozione di cura (cancella 1d4 PF)', 'corda'])
  })

  it('arma e armatura', () => {
    expect(tessa.weapons).toEqual([{ slot: 'primary', name: 'Spadone', trait: 'Strength', range: 'Very Close', damage: 'd10+3', damageType: 'phy', feature: 'a due mani' }])
    expect(tessa.armor).toMatchObject({ name: 'Cotta di maglia', baseScore: 4, baseMajor: 7, baseSevere: 15 })
  })

  it('privilegi e carte (il promemoria no)', () => {
    expect(tessa.features.map((f) => [f.name, f.tag])).toEqual([
      ['Attacco di opportunità', ''],
      ['Nessuna tregua', 'capacità di Speranza'],
    ])
    expect(tessa.cards.map((c) => [c.kind, c.name, c.altName, c.level, c.recallCost, c.cardType])).toEqual([
      ['community', 'Ridgeborne', '', null, null, null],
      ['subclass', 'Chiamata del Coraggio', 'Call of the Brave', null, null, null],
      ['domain', 'Colpo preciso', 'Precise Strike', 1, 1, 'Ability'],
    ])
    expect(tessa.question).toBe('chi ti ha insegnato a combattere?')
    expect(tessa.connections).toBe('«Ti devo la vita».')
  })
})

describe('schede in elenco, scontri e fazioni', () => {
  const { adventure, adversaries, environments } = draft()
  const [riva, rituale] = adventure.parts[0].scenes

  it('scheda "Scheda:" con rango e ruolo tradotti', () => {
    expect(adversaries).toHaveLength(1)
    expect(adversaries[0].confidence).toBe('high')
    expect(adversaries[0].template).toMatchObject({
      name: 'Rana di fango',
      tier: 1,
      type: 'Bruiser',
      difficulty: 11,
      major: 6,
      severe: 11,
      hp: 4,
      stress: 2,
      atk: 1,
      attackName: 'Lingua',
      range: 'Very Close',
      damage: '1d8+2',
      damageType: 'phy',
    })
    expect(adversaries[0].template.features.map((f) => f.name)).toEqual(['Balzo'])
    expect(environments[0].template).toMatchObject({ name: 'Guado limaccioso', type: 'Traversal' })
  })

  it('titolo della scena senza "Da leggere", difficoltà con la virgola', () => {
    expect(riva.title).toBe('Scena 1. La riva')
    expect(riva.difficulties).toEqual([{ label: 'Instinct', value: 12 }])
  })

  it('scontro preparato con le creature del testo e l’ambiente della scheda', () => {
    expect(riva.encounter).toEqual({ entries: [{ adversaryId: adversaries[0].template.id, count: 3 }], environmentId: environments[0].template.id })
    // "Due Rane" nella scena successiva è un sottoinsieme dello stesso scontro
    expect(rituale.encounter).toBeUndefined()
  })

  it('conto alla rovescia con un dado', () => {
    expect(rituale.countdowns).toEqual([{ name: 'Il rituale', start: 6, kind: 'standard' }])
  })

  it('fazioni per titolo', () => {
    expect(adventure.factions).toEqual([{ id: expect.any(String), name: 'I Pescatori del Guado', tag: '', text: 'Vogliono il ponte libero.' }])
  })
})

describe('riconoscimento di singole righe', () => {
  it('armi in inglese e in italiano', () => {
    expect(parseWeaponLine('Dualstaff: Instinct, Far, d6+3 mag', 'primary')).toMatchObject({ name: 'Dualstaff', trait: 'Instinct', range: 'Far', damage: 'd6+3', damageType: 'mag' })
    expect(parseWeaponLine('Pugnale: Astuzia, Mischia, 1d8+1 fisico', 'secondary')).toMatchObject({ slot: 'secondary', trait: 'Finesse', range: 'Melee', damage: 'd8+1', damageType: 'phy' })
  })
  it('carte in inglese', () => {
    expect(parseCard('Domain — Rain of Blades', 'Level 1 Spell, Recall Cost: 1. Throw blades.')).toMatchObject({ kind: 'domain', name: 'Rain of Blades', level: 1, recallCost: 1, cardType: 'Spell' })
    expect(parseCard('Qualcosa — altro', 'testo')).toBeNull()
  })
})

describe('supplemento di luogo (formato PDF)', () => {
  it('titolo, luoghi per titolo, schede "Nome - Tier"', () => {
    const blocks = [
      { kind: 'heading' as const, level: 2 as const, text: 'A LOCATION FOR DAGGERHEART' },
      { kind: 'heading' as const, level: 1 as const, text: 'MUDFORD' },
      { kind: 'heading' as const, level: 3 as const, text: 'LANDMARKS' },
      { kind: 'heading' as const, level: 3 as const, text: 'THE OLD MILL' },
      { kind: 'para' as const, style: 'body' as const, text: 'A mill that grinds nothing.' },
      { kind: 'heading' as const, level: 3 as const, text: 'THE BRIDGE' },
      { kind: 'para' as const, style: 'body' as const, text: 'A bridge of rope.' },
      { kind: 'heading' as const, level: 3 as const, text: 'ENVIRONMENTS' },
      { kind: 'para' as const, style: 'body' as const, text: 'Flooded Road - Tier 1 Traversal' },
      { kind: 'para' as const, style: 'body' as const, text: 'Description: Water everywhere.\nImpulses: Slow travelers, Hide paths\nDifficulty: 11\nFEATURES\nCurrent - Passive: Anyone crossing marks a Stress.' },
    ]
    const { adventure, environments } = structureAdventure(blocks, { fileName: 'mudford.pdf', kind: 'pdf', makeId: (p) => `${p}-${++n}` })
    expect(adventure.title).toBe('Mudford')
    expect(adventure.subtitle).toBe('A Location for Daggerheart')
    expect(adventure.locations.map((l) => l.name)).toEqual(['The Old Mill', 'The Bridge'])
    expect(environments[0].template).toMatchObject({ name: 'Flooded Road', type: 'Traversal', difficulty: 11, impulses: 'Slow travelers, Hide paths' })
    expect(environments[0].confidence).toBe('high')
  })
})
