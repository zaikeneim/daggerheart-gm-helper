import { describe, expect, it } from 'vitest'
import { markdownToBlocks, stripFrontMatter } from './markdown.ts'
import { extractCountdowns, extractDifficulties, extractQuestions, parseMeta, placeFromTitle, ruleSuggestion, structureAdventure } from './structure.ts'

// Avventure inventate per i test: struttura simile ai documenti reali, nessun testo pubblicato.

const IT_ADVENTURE = `# LA NEBBIA DI PORTOSALE
## Il faro spento
3–4 personaggi di livello 2 (Tier 1) · Due sessioni di circa 3 ore · Mistero costiero

> «Il faro non si spegne mai. Eppure stanotte è buio.»

# INDICE
1. Premessa 2. Regole 3. Cast

# 1. PREMESSA
Portosale vive di pesca e contrabbando. Da tre notti il faro è spento.

**La verità del GM.** Il guardiano ha venduto la lente a un collezionista.

## Accordo di tavolo
L'avventura tratta annegamento e lutto. Chiedete: Chi avete perso in mare? Cosa vi lega al guardiano?

# 2. REGOLE DI SCENA
## La Marea — traccia 0–5
Ogni giocatore ha cinque segnalini. Parte da 0.

## Le famiglie del porto
Per ogni famiglia segnate ostile / incerta / alleata.

# 3. PORTOSALE E IL CAST
**Taverna dell'Ancora.** Birra scura e voci di banchina.

**Merla Salgemma — guardiana del faro.** Nasconde il debito.
Ha una figlia a bordo della Gabbiana.

# 4. SESSIONE I — IL MOLO
## Scena 1. L'arrivo
> La nebbia vi bagna il volto. Le lanterne del molo tremano.

Chiedi a un giocatore cosa ricorda del porto. Instinct 12 nota le impronte bagnate. Conoscenza 14 collega il simbolo alla gilda.

## Scena 2. Il faro
Il Custode del Guado attende sulle scale. Apri Countdown La lente perduta (4).

# 5. SESSIONE II — LA GROTTA
## Scena 1. L'approdo
Il Mercato in tumulto si sposta sul molo.

## Epiloghi
**Faro riacceso.** La nebbia si ritira.
**Faro perduto.** Portosale resta al buio.

# 6. APPENDICE — AVVERSARI, TIER 1
## Custode del Guado — Tier 1 Bruiser
Motivi: sorvegliare, trattenere. Difficulty 12 | Thresholds 7/14 | HP 5 | Stress 3. ATK +1 | Artiglio: Melee | 1d10+2 physical.
Presa, Action: marca 1 Stress per trattenere un bersaglio.

## Mercato in tumulto — Tier 1 Social, Difficulty 11
Impulsi: spingere, cercare un colpevole. La calca, Action: spendi 1 Fear per separare due PG.

# 7. RICOMPENSE
**Lente di cristallo — oggetto homebrew.** Una volta per sessione rivela una via nascosta.

# NOTE DI PRODUZIONE
Testo che nessuna regola riconosce.
`

const ids = () => {
  let n = 0
  return (p: string) => `${p}-${++n}`
}

describe('avventura in Markdown (italiano)', () => {
  const { adventure, adversaries, environments } = structureAdventure(markdownToBlocks(IT_ADVENTURE), {
    fileName: 'nebbia.md',
    kind: 'markdown',
    now: 1,
    makeId: ids(),
  })

  it('titolo, sottotitolo, meta, lingua', () => {
    expect(adventure.title).toBe('La Nebbia di Portosale')
    expect(adventure.subtitle).toBe('Il faro spento')
    expect(adventure.lang).toBe('it')
    expect(adventure.meta).toMatchObject({ partySize: '3–4', level: '2', tier: 1, sessions: 2, tone: 'Mistero costiero' })
    expect(adventure.shareable).toBe(true)
  })

  it('premessa e verità del GM separate; indice ignorato', () => {
    expect(adventure.premise).toContain('Portosale vive di pesca')
    expect(adventure.premise).not.toContain('Regole 3. Cast')
    expect(adventure.gmTruth).toBe('Il guardiano ha venduto la lente a un collezionista.')
  })

  it('sicurezza e domande', () => {
    expect(adventure.safety.contentNotes).toContain('annegamento')
    expect(adventure.safety.questions).toEqual(['Chi avete perso in mare?', 'Cosa vi lega al guardiano?'])
  })

  it('regole con strumenti proposti', () => {
    const marea = adventure.rules.find((r) => r.title.startsWith('La Marea'))
    expect(marea?.suggestion).toEqual({ kind: 'tracker', perPc: true, min: 0, max: 5 })
    const famiglie = adventure.rules.find((r) => r.title === 'Le famiglie del porto')
    expect(famiglie?.suggestion).toEqual({ kind: 'factionStates', states: ['ostile', 'incerta', 'alleata'] })
  })

  it('cast e luoghi dagli attacchi in grassetto', () => {
    expect(adventure.locations.map((l) => l.name)).toEqual(["Taverna dell'Ancora"])
    expect(adventure.cast).toHaveLength(1)
    expect(adventure.cast[0]).toMatchObject({ name: 'Merla Salgemma', tag: 'guardiana del faro' })
    expect(adventure.cast[0].text).toContain('Nasconde il debito.')
    expect(adventure.cast[0].text).toContain('figlia a bordo')
  })

  it('sessioni, scene, testo da leggere e note del GM', () => {
    expect(adventure.parts.map((p) => p.title)).toEqual(['Sessione I — Il Molo', 'Sessione II — La Grotta'])
    const [arrivo, faro] = adventure.parts[0].scenes
    expect(arrivo.title).toBe("Scena 1. L'arrivo")
    expect(arrivo.readAloud).toEqual(['La nebbia vi bagna il volto. Le lanterne del molo tremano.'])
    expect(arrivo.gmText).toContain('Chiedi a un giocatore')
    expect(arrivo.difficulties).toEqual([
      { label: 'Instinct', value: 12 },
      { label: 'Knowledge', value: 14 },
    ])
    expect(faro.countdowns).toEqual([{ name: 'La lente perduta', start: 4, kind: 'standard' }])
    expect(faro.adversaryIds).toEqual([adversaries[0].template.id])
    expect(adventure.parts[1].scenes[0].environmentId).toBe(environments[0].template.id)
  })

  it('epiloghi, ricompense e appendice', () => {
    expect(adventure.epilogues.map((e) => e.name)).toEqual(['Faro riacceso', 'Faro perduto'])
    expect(adventure.rewards[0]).toMatchObject({ name: 'Lente di cristallo', tag: 'oggetto homebrew' })
    expect(adventure.appendix.some((e) => e.name === 'Note di Produzione' && e.text.includes('nessuna regola'))).toBe(true)
  })

  it('avversari e ambienti dall’appendice', () => {
    expect(adversaries).toHaveLength(1)
    expect(adversaries[0].template).toMatchObject({ name: 'Custode del Guado', tier: 1, type: 'Bruiser', hp: 5 })
    expect(adversaries[0].confidence).toBe('high')
    expect(environments).toHaveLength(1)
    expect(environments[0].template).toMatchObject({ name: 'Mercato in tumulto', type: 'Social', difficulty: 11 })
    expect(adventure.adversaryIds).toEqual([adversaries[0].template.id])
  })
})

const EN_ADVENTURE = `# THE LANTERN ROAD
## Act One
### The Crossroads
The party waits at the crossroads. Read the following aloud:

A cold wind carries the smell of smoke. Somewhere ahead, a bell tolls twice.

Ask each player what their character is carrying. Spellcast Roll (13) reveals the ward.

### The Ambush
Pebble Imp (Reference)
Tier 1 Ranged
Sling: Far - 1d6+2 phy
ATK: +1
Difficulty: 12
Thresholds: 5/10
HP: 3
Stress: 2
FEATURES
Scatter - Reaction: When hit, it moves within Close range.
`

describe('schede PNG in tabelle Word', () => {
  it('legge statistiche e capacità di un PNG', () => {
    const { adversaries } = structureAdventure(
      [
        { kind: 'heading', level: 1, text: 'Personaggi' },
        { kind: 'heading', level: 2, text: 'Velkhar come PNG' },
        { kind: 'para', style: 'body', text: 'Il Sapiente delle Rotte · Tier 3 · Social / Support' },
        { kind: 'table', rows: [['Voce', 'Valore'], ['Difficulty', '18'], ['Thresholds', '18 / 30'], ['HP / Stress', '5 / 5'], ['ATK', '+3'], ['Attacco', 'Frammento Entropico · Far · 3d8+4 magici'], ['Experience', 'Cartografia +3']] },
        { kind: 'para', style: 'body', text: 'Cartografo · Passive — Conosce ogni rotta.' },
        { kind: 'heading', level: 2, text: 'Appendice' },
      ],
      { fileName: 'png.docx', kind: 'docx', makeId: ids() },
    )
    expect(adversaries).toHaveLength(1)
    expect(adversaries[0].template).toMatchObject({ name: 'Velkhar — PNG — Il Sapiente delle Rotte', tier: 3, type: 'Social', difficulty: 18, hp: 5, stress: 5, damage: '3d8+4', damageType: 'mag' })
    expect(adversaries[0].confidence).toBe('high')
  })
})

describe('avventura in inglese con scheda senza titolo', () => {
  const { adventure, adversaries } = structureAdventure(markdownToBlocks(EN_ADVENTURE), { fileName: 'lantern.md', kind: 'markdown', makeId: ids() })

  it('atto e scene; testo da leggere dopo la frase-guida', () => {
    expect(adventure.lang).toBe('en')
    expect(adventure.parts[0].title).toBe('Act One')
    const [cross, ambush] = adventure.parts[0].scenes
    expect(cross.readAloud).toEqual(['A cold wind carries the smell of smoke. Somewhere ahead, a bell tolls twice.'])
    expect(cross.gmText).toContain('Read the following aloud:')
    expect(cross.difficulties).toEqual([{ label: 'Spellcast', value: 13 }])
    expect(ambush.adversaryIds).toEqual([adversaries[0].template.id])
  })

  it('riconosce la scheda nel testo', () => {
    expect(adversaries[0].template).toMatchObject({ name: 'Pebble Imp', type: 'Ranged', difficulty: 12, major: 5, severe: 10 })
    expect(adversaries[0].confidence).toBe('high')
  })
})

describe('funzioni di estrazione', () => {
  it('meta', () => {
    expect(parseMeta('4 players · 1st-level characters · three sessions')).toMatchObject({ partySize: '4', level: '1', sessions: 3 })
  })
  it('domande', () => {
    expect(extractQuestions('Prima di iniziare chiedete: Chi vi aspetta a casa? Nessuno lo sa.')).toEqual(['Chi vi aspetta a casa?'])
  })
  it('difficoltà ignorano danni e PF', () => {
    expect(extractDifficulties('Forza 13 per spostarlo; Agility 3 PF')).toEqual([{ label: 'Strength', value: 13 }])
  })
  it('conti alla rovescia di progresso', () => {
    expect(extractCountdowns('Apri Progress Countdown Evacuare il villaggio (6) e poi Consequence Countdown «Il crollo» (3).')).toEqual([
      { name: 'Evacuare il villaggio', start: 6, kind: 'progress' },
      { name: 'Il crollo', start: 3, kind: 'consequence' },
    ])
  })
  it('regole senza strumento', () => {
    expect(ruleSuggestion('Quattro consigli per l’indagine', 'Non nascondete gli indizi.')).toBeNull()
  })
})

describe('Markdown', () => {
  it('blocchi: titoli, citazioni, grassetto iniziale, tabelle, elenchi', () => {
    const blocks = markdownToBlocks('# Titolo\n\n> riga uno\n> riga due\n>\n> secondo\n\n**Nome.** testo *corsivo*\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n- voce uno\n- voce due')
    expect(blocks).toEqual([
      { kind: 'heading', level: 1, text: 'Titolo' },
      { kind: 'para', text: 'riga uno riga due', style: 'readAloud' },
      { kind: 'para', text: 'secondo', style: 'readAloud' },
      { kind: 'para', text: 'Nome. testo corsivo', style: 'body', leadIn: 'Nome.' },
      { kind: 'table', rows: [['A', 'B'], ['1', '2']] },
      { kind: 'para', text: 'voce uno', style: 'body' },
      { kind: 'para', text: 'voce due', style: 'body' },
    ])
  })
})

describe('schede su righe consecutive (Markdown)', () => {
  const md = [
    '# Prova',
    '',
    '## Appendice',
    '',
    '### Scheda: Lupo di nebbia',
    'Rango 1 Sicario',
    'Difficoltà: 12',
    'Soglie: 6 / 11',
    'PF: 4',
    'Stress: 2',
    'ATK: +1',
    'Attacco: Morso, Mischia, 1d8+1 danni fisici',
    'Agguato, Passiva: attacca con vantaggio chi è da solo.',
    '',
    '### Scheda ambiente: Valle nebbiosa',
    'Rango 1 Esplorazione',
    'Difficoltà: 11',
    'Impeti: confondere, separare',
    'Nebbia fitta, Azione: tutti i PG perdono di vista gli alleati.',
  ].join('\n')

  it('non ripetono le capacità e tengono il tipo', () => {
    const d = structureAdventure(markdownToBlocks(md), { fileName: 'prova.md', kind: 'markdown', now: 0 })
    const wolf = d.adversaries[0].template
    expect(wolf).toMatchObject({ type: 'Skulk', difficulty: 12, major: 6, severe: 11, hp: 4, stress: 2, atk: 1, attackName: 'Morso', damage: '1d8+1' })
    expect(wolf.features).toEqual([{ name: 'Agguato', kind: 'Passive', text: 'attacca con vantaggio chi è da solo.' }])
    expect(d.environments[0].template).toMatchObject({ type: 'Exploration', difficulty: 11, impulses: 'confondere, separare' })
    expect(d.environments[0].template.features).toHaveLength(1)
    expect(d.environments[0].confidence).toBe('high')
  })

  it('PNG presentati nel testo della scena e luoghi dai titoli, se l’avventura non li elenca', () => {
    // avventura inventata, scritta come i quickstart: niente sezioni PNG o Luoghi
    const md = [
      '# La fiera dei lampioni',
      '## Atto I — La fiera comincia',
      '### Arrivo a Borgofumo — Da leggere',
      '> Le case fumano tra le nebbie.',
      'Se i PG vogliono parlare con qualcuno, scegli:',
      '**Tobia Rame — Umano della comunità montana, lui.** Vende lanterne rotte e conosce tutti.',
      '**Nota per il GM.** Il ponte regge solo tre persone.',
      '### La Locanda dello Stoppino — Da leggere',
      '> Sei tavoli e un camino enorme.',
      '### Il guasto',
      'Il lampione principale si spegne.',
    ].join('\n\n')
    const { adventure } = structureAdventure(markdownToBlocks(md), { fileName: 'fiera.md', kind: 'markdown', now: 0 })
    expect(adventure.cast.map((c) => [c.name, c.tag])).toEqual([['Tobia Rame', 'Umano della comunità montana, lui']])
    expect(adventure.cast[0].text).toContain('Vende lanterne rotte')
    // il testo resta anche nella scena
    expect(adventure.parts[0].scenes[0].gmText).toContain('Tobia Rame')
    expect(adventure.locations.map((l) => l.name)).toEqual(['Borgofumo', 'La Locanda dello Stoppino'])
    expect(adventure.locations[0].text).toContain('Le case fumano')
  })

  it('riconosce i luoghi nei titoli', () => {
    expect(placeFromTitle('Arrivo a Hush — Da leggere')).toBe('Hush')
    expect(placeFromTitle('Atto IV — La casa sull’albero (originale, p. 33)')).toBe('La casa sull’albero')
    expect(placeFromTitle('Arrival at the Old Mill')).toBe('Old Mill')
    expect(placeFromTitle('Il primo scontro')).toBeNull()
    expect(placeFromTitle('Riposo breve')).toBeNull()
  })
})

describe('capitoli numerati con il punto mediano, archi e intestazione YAML', () => {
  // documento inventato: stessa forma dei capitoli «N · TITOLO», nessun testo pubblicato
  const md = [
    '---',
    'title: "La cava inventata"',
    'type: "adventure"',
    '---',
    '',
    '# LA CAVA INVENTATA',
    '',
    '# 1 · PROMESSA E PREPARAZIONE',
    'Un paragrafo di presentazione inventato.',
    '',
    '# 2 · ATTO I: IL VILLAGGIO',
    '## La piazza',
    'I PG arrivano.',
    '',
    '# 3 · ATTO II: LA DISCESA',
    '## Il pozzo',
    'Si scende.',
    '',
    '# 4 · CHIAVE DELLE STANZE',
    '### 0 · Il ciglio',
    'Vento.',
    '### 1 · La scala',
    'Gradini.',
  ].join('\n')
  const { adventure } = structureAdventure(markdownToBlocks(md), { fileName: 'cava.md', kind: 'markdown', now: 0, makeId: ids() })

  it('l’intestazione YAML non entra nel documento e il titolo resta quello vero', () => {
    expect(adventure.title).toBe('La Cava Inventata')
    expect(JSON.stringify(adventure)).not.toContain('type: "adventure"')
  })

  it('gli atti numerati aprono le parti; il capitolo numerato che segue è una parte, le stanze le sue scene', () => {
    expect(adventure.parts.map((p) => [p.title, p.scenes.map((s) => s.title)])).toEqual([
      ['Atto I: il Villaggio', ['La piazza']],
      ['Atto II: la Discesa', ['Il pozzo']],
      ['Chiave delle Stanze', ['0 · Il ciglio', '1 · La scala']],
    ])
  })

  it('«Arco I» apre una parte, «Arco lungo» resta una voce qualunque', () => {
    const arcs = ['# Guida inventata', '## ARCO I — Le crepe', '### Il nodo', 'Testo.', '## Arco 2 — Le mappe', '### Arco lungo spezzato', 'Un oggetto trovato.'].join('\n\n')
    const out = structureAdventure(markdownToBlocks(arcs), { fileName: 'guida.md', kind: 'markdown', now: 0, makeId: ids() }).adventure
    expect(out.parts.map((p) => [p.title, p.scenes.map((s) => s.title)])).toEqual([
      ['ARCO I — Le crepe', ['Il nodo']],
      ['Arco 2 — Le mappe', ['Arco lungo spezzato']],
    ])
  })

  it('una riga orizzontale in testa al documento non è un’intestazione YAML', () => {
    expect(stripFrontMatter('---\nTesto inventato.\n---\nAltro.')).toBe('---\nTesto inventato.\n---\nAltro.')
    expect(stripFrontMatter('---\ntitle: Prova\ntags:\n  - uno\n---\n# Titolo')).toBe('# Titolo')
    expect(stripFrontMatter('# Titolo\n---\na: b\n---')).toBe('# Titolo\n---\na: b\n---')
  })
})
