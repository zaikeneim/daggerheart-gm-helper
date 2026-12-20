import { describe, expect, it } from 'vitest'
import { locationAdversaries, locationEnvironments, locationNpcs, locationTables, locationTemplate, locationTier, npcFromEntry, parseLocationMarkdown, randomTableFrom, sectionKind } from './locations.ts'

// luogo inventato per i test
const MD = `# Valle dei Lumi
> Una valle di lanterne galleggianti

- Rango: 2
- Temi: Luminoso, Malinconico

Una valle dove nessuno spegne mai la luce.

## Tratti distintivi
### Lanterne vaganti
- Numero stimato: migliaia

Le lanterne si muovono da sole.

Potreste trovare:
- un filo di fumo blu
- una lanterna che segue i PG

## Fazioni
### I Custodi dello Stoppino
- Motivazione: Nessuna lanterna spenta.

Tengono accese le lanterne.

Principi:
- La luce non si vende.

#### Mira Tessifiamma
- Chi: umana, Montanara (lei) — Calma, Testarda
- Esperienze: Fuochi +2
- Difficoltà: 13
- Motivazione: Trovare la lanterna perduta.

Ha le dita annerite dalla fuliggine.

## Momenti di Speranza
1. Una lanterna illumina il sentiero.
2. Un custode offre del tè.
3. La nebbia si dirada.
4. Un canto lontano.

## Avversari
### Falena di brace
- Rango: 2
- Tipo: Sicario
- Difficoltà: 14
- Soglie: 9/17
- PF: 4
- Stress: 3
- Attacco: +2
- Arma: Ali · Ravvicinata · 2d6+3 fis
- Esperienze: Volo +3, Furtività +2
- Motivazioni e tattiche: Spegnere, Accecare

Grande come un cane, attratta dalla luce.

#### Polvere ardente — Azione · 1 Paura
Tutti i bersagli entro Prossima segnano uno Stress.

#### Volteggio — Reazione
Quando viene mancata, si sposta entro Lontana.

## Ambienti
### Il ponte delle lanterne
- Tipo: Attraversamento
- Difficoltà: 12
- Impulsi: Oscillare, Confondere
- Avversari potenziali: Falena di brace

Un ponte sospeso fatto di catene.

#### Raffica — Azione
I PG fanno un tiro reazione di Agilità.
> Cosa cade nel vuoto?
`

describe('luoghi in Markdown', () => {
  const doc = parseLocationMarkdown(MD)

  it('legge nome, sottotitolo, dati e presentazione', () => {
    expect(doc.name).toBe('Valle dei Lumi')
    expect(doc.tagline).toBe('Una valle di lanterne galleggianti')
    expect(doc.facts).toEqual([
      { label: 'Rango', value: '2' },
      { label: 'Temi', value: 'Luminoso, Malinconico' },
    ])
    expect(locationTier(doc)).toBe(2)
    expect(doc.blocks).toEqual([{ type: 'p', text: 'Una valle dove nessuno spegne mai la luce.' }])
  })

  it('riconosce le sezioni e i loro elenchi con titolo', () => {
    expect(doc.sections.map((s) => s.kind)).toEqual(['distinctions', 'factions', 'hope', 'adversaries', 'environments'])
    const lantern = doc.sections[0].entries[0]
    expect(lantern.facts).toEqual([{ label: 'Numero stimato', value: 'migliaia' }])
    expect(lantern.blocks).toEqual([
      { type: 'p', text: 'Le lanterne si muovono da sole.' },
      { type: 'list', label: 'Potreste trovare', items: ['un filo di fumo blu', 'una lanterna che segue i PG'] },
    ])
    expect(sectionKind('Moments of Fear')).toBe('fear')
    expect(sectionKind('Note sparse')).toBe('other')
  })

  it('trova i PNG anche dentro le fazioni e li trasforma in PNG della campagna', () => {
    const npcs = locationNpcs(doc)
    expect(npcs.map((n) => [n.entry.title, n.where])).toEqual([['Mira Tessifiamma', 'I Custodi dello Stoppino']])
    const npc = npcFromEntry(npcs[0].entry, 'npc-1', npcs[0].where)
    expect(npc).toMatchObject({ name: 'Mira Tessifiamma', difficulty: 13, motivation: 'Trovare la lanterna perduta.' })
    expect(npc.description).toContain('Calma, Testarda')
    expect(npc.notes).toContain('Esperienze: Fuochi +2')
  })

  it('le liste numerate sono tabelle da tirare', () => {
    const tables = locationTables(doc)
    expect(tables).toEqual([{ title: 'Momenti di Speranza', items: ['Una lanterna illumina il sentiero.', 'Un custode offre del tè.', 'La nebbia si dirada.', 'Un canto lontano.'] }])
    const t = randomTableFrom(tables[0].title, tables[0].items, 'tab-1', doc.name)
    expect(t).toMatchObject({ name: 'Valle dei Lumi: Momenti di Speranza', die: 4 })
    expect(t.entries[3]).toEqual({ from: 4, to: 4, text: 'Un canto lontano.' })
  })

  it('crea le schede degli avversari per il compendio', () => {
    const [moth] = locationAdversaries(doc, 'loc-1')
    expect(moth).toMatchObject({
      id: 'loc~loc-1~adv-falena-di-brace',
      tier: 2,
      type: 'Skulk',
      difficulty: 14,
      major: 9,
      severe: 17,
      hp: 4,
      stress: 3,
      atk: 2,
      attackName: 'Ali',
      range: 'Close',
      damage: '2d6+3',
      damageType: 'phy',
      motives: 'Spegnere, Accecare',
      experiences: [
        { name: 'Volo', bonus: 3 },
        { name: 'Furtività', bonus: 2 },
      ],
      source: 'custom',
    })
    expect(moth.features).toEqual([
      { name: 'Polvere ardente', kind: 'Action', text: 'Tutti i bersagli entro Prossima segnano uno Stress.', fearCost: 1 },
      { name: 'Volteggio', kind: 'Reaction', text: 'Quando viene mancata, si sposta entro Lontana.' },
    ])
  })

  it('crea gli ambienti con le domande della caratteristica', () => {
    const [bridge] = locationEnvironments(doc, 'loc-1')
    expect(bridge).toMatchObject({ type: 'Traversal', difficulty: 12, tier: 2, impulses: 'Oscillare, Confondere', potentialAdversaries: 'Falena di brace' })
    expect(bridge.features[0]).toEqual({ name: 'Raffica', kind: 'Action', text: 'I PG fanno un tiro reazione di Agilità.', prompts: 'Cosa cade nel vuoto?' })
  })

  it('il modello vuoto si legge senza errori', () => {
    const blank = parseLocationMarkdown(locationTemplate('Nuovo luogo'))
    expect(blank.name).toBe('Nuovo luogo')
    expect(locationNpcs(blank)).toHaveLength(1)
    expect(locationTables(blank).map((t) => t.title)).toEqual(['Momenti di Speranza', 'Momenti di Paura'])
  })
})
