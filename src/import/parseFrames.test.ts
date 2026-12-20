import { describe, expect, it } from 'vitest'
import { sectionTitles } from '../rules/campaign.ts'
import { isSmallCapsTitle, parseFrames, splitPrincipleTitle, splitQuestions } from './parseFrames.ts'

// Frame inventato con l'impaginazione dell'estrazione dal PDF.
const PAGE = `CHAPTER FIVE:
CAMPAIGN FRAMES
Every campaign frame has a complexity rating.
SALT MARSHES
When the tide stops returning, the marsh folk
must find out why.
Designed by Test Author
Complexity Rating: ••
THE PITCH
Read this section to your players to introduce them to the
campaign.
The sea has gone quiet. You play wardens of the last dike.
TONE & FEEL
Briny, Hopeful,
Melancholic
THEMES
Change, Home
TOUCHSTONES
A Book, A Film
SALT MARSHES
400 Chapter 5: Salt Marshes
OVERVIEW
If your group decides to play this campaign, give your players
the following information before character creation.
The marsh is wide.
It floods at night.
PLAYER PRINCIPLES
Keep the Lanterns Lit Your village relies on you. Always.
The tide is watching.
Trust the Water The marsh has its own logic.
CAMPAIGN MECHANICS
The following mechanics are unique to this campaign.
TIDE TRACK
Mark the tide each rest.
SESSION ZERO QUESTIONS
Ask any of these questions to your players, or make your own.
• What does your character
fear about the sea?
• Describe your home. What did
you leave behind?
• Who taught you to swim?
Example: a sidebar that belongs to the mechanics.
DEEP BAY
A second frame.
Complexity Rating: •
THE PITCH
Short pitch.`

describe('parseFrames', () => {
  const frames = parseFrames([{ page: 400, text: PAGE }])

  it('trova i frame con titolo, sottotitolo, autori e complessità', () => {
    expect(frames.map((f) => [f.name, f.complexity])).toEqual([
      ['Salt Marshes', 2],
      ['Deep Bay', 1],
    ])
    expect(frames[0].tagline).toBe('When the tide stops returning, the marsh folk must find out why.')
    expect(frames[0].designers).toBe('Test Author')
    expect(frames[1].designers).toBe('')
  })

  it('divide tono, temi e riferimenti in elenchi', () => {
    expect(frames[0].toneFeel).toEqual(['Briny', 'Hopeful', 'Melancholic'])
    expect(frames[0].themes).toEqual(['Change', 'Home'])
    expect(frames[0].touchstones).toEqual(['A Book', 'A Film'])
  })

  it('toglie frasi di servizio e intestazioni di pagina', () => {
    expect(frames[0].sections.pitch).toBe('The sea has gone quiet. You play wardens of the last dike.')
    expect(frames[0].sections.overview).toBe('The marsh is wide.\n\nIt floods at night.')
  })

  it('separa i titoli dei principi', () => {
    expect(frames[0].sections.playerPrinciples).toBe(
      '### Keep the Lanterns Lit\n\nYour village relies on you. Always.\n\nThe tide is watching.\n\n### Trust the Water\n\nThe marsh has its own logic.',
    )
  })

  it('domande della sessione zero; i riquadri successivi tornano alle meccaniche', () => {
    expect(frames[0].sessionZeroQuestions).toEqual([
      'What does your character fear about the sea?',
      'Describe your home. What did you leave behind?',
      'Who taught you to swim?',
    ])
    expect(frames[0].sections.mechanics).toBe('The following mechanics are unique to this campaign.\n\n## Tide Track\n\nMark the tide each rest.\n\nExample: a sidebar that belongs to the mechanics.')
  })
})

describe('helper', () => {
  it('titoli dei principi', () => {
    expect(splitPrincipleTitle('Paint the World in Contrast Subvert expectations by giving space')?.title).toBe('Paint the World in Contrast')
    expect(splitPrincipleTitle('Navigate Your Faith The colossi are gods')?.title).toBe('Navigate Your Faith')
    expect(splitPrincipleTitle('Contrast the capricious nature of the gods')).toBeNull()
    expect(splitPrincipleTitle('Many lost to the dark still retain')).toBeNull()
  })

  it('domande su più righe', () => {
    expect(splitQuestions(['• A b', 'c?', 'Rest.']).questions).toEqual(['A b c?'])
  })
})

const MODELLO = `IL LAGO DI VETRO
Una città costruita su un lago ghiacciato che non si scioglie mai.
Progettato da Qualcuno e Altri
Livello di Complessità: ••
PRESENTAZIONE
Leggete questa sezione ai giocatori per introdurli alla campagna.
Il lago non si scioglie da cento anni.
TONO E ATMOSFERA
Cupo, Intimo
TEMI
Memoria, Perdita
ISPIRAZIONI
Un Libro, Un Film
PRINCIPI DEL GM
Tenete a mente le seguenti linee guida mentre conducete questa
campagna.
Fate Scricchiolare il
Ghiaccio
Ogni scena dovrebbe ricordare che il lago potrebbe cedere.
Mostrate le Conseguenze
Le scelte lasciano segni.
Barca Slitta Pattini
Remo Corda Lanterna
DOMANDE DELLA SESSIONE ZERO
Ponete ai vostri giocatori una o più di queste domande o inventate
le vostre.
• Chi hai perso sotto il ghiaccio?
• Cosa temi di
ritrovare?
260 Capitolo 5: Il Lago di Vetro`

describe('parseFrames (edizione italiana)', () => {
  const [f] = parseFrames([{ page: 262, text: MODELLO }], 'it')

  it('titolo, autori, complessità ed elenchi', () => {
    expect(f).toMatchObject({ name: 'Il Lago di Vetro', designers: 'Qualcuno e Altri', complexity: 2, toneFeel: ['Cupo', 'Intimo'], themes: ['Memoria', 'Perdita'] })
    expect(f.sections.pitch).toBe('Il lago non si scioglie da cento anni.')
  })

  it('titoli dei principi su riga propria, anche se vanno a capo; le tabelle restano testo', () => {
    expect(sectionTitles(f.sections.gmPrinciples)).toEqual(['Fate Scricchiolare il Ghiaccio', 'Mostrate le Conseguenze'])
    expect(f.sections.gmPrinciples).toContain('Barca Slitta Pattini Remo Corda Lanterna')
    expect(f.sessionZeroQuestions).toEqual(['Chi hai perso sotto il ghiaccio?', 'Cosa temi di ritrovare?'])
  })
})

// Supplemento con una pagina che presenta i frame e titoli in maiuscoletto letti male ("SaLT MaRsH")
describe('frame di un supplemento', () => {
  const INTRO = [
    'CHAPTER FOUR:',
    '\tCAMPAIGN FRAMES',
    '\tSALT MARSH',
    '\tA drowned coast where the tide forgot to return.',
    '\tDesigned by Nessuno Inventato',
    '\tComplexity Rating: \t••',
    '\tThe Pitch:',
    '\tThe sea left; the dead did not.',
    '\tThis campaign frame starts on page 10.',
    '\t9Chapter 4: Campaign Frames',
  ].join('\n')
  const FRAME = [
    'SaLT MaRsH',
    'SaLT MaRsH',
    '\tA drowned coast where the tide forgot to return.',
    '\tDesigned by Nessuno Inventato',
    '\tComplexity Rating: ••',
    'THE PITCH',
    '\tRead this section to your players to introduce them to the campaign.',
    '\tThe sea left; the dead did not. You walk the dry seabed.',
    '\tTONE & FEEL',
    '\tEerie, Hopeful',
    'CAMPAIGN MECHANICS',
    'TidE TaBLEs',
    'Roll a d6 when the moon rises.',
    'sEssiOn ZERO QUEsTiOns',
    'Ask your players any of these questions.',
    '• What did the sea take from you?',
    '\t10 \tChapter 4: Salt Marsh',
  ].join('\n')

  it('riconosce i titoli in maiuscoletto e tiene la versione completa', () => {
    const frames = parseFrames([
      { page: 9, text: INTRO },
      { page: 10, text: FRAME },
    ])
    expect(frames).toHaveLength(1)
    const [f] = frames
    expect(f).toMatchObject({ name: 'Salt Marsh', complexity: 2, toneFeel: ['Eerie', 'Hopeful'] })
    expect(f.sections.pitch).toBe('The sea left; the dead did not. You walk the dry seabed.')
    expect(f.sections.mechanics).toContain('## Tide Tables')
    expect(f.sessionZeroQuestions).toEqual(['What did the sea take from you?'])
  })

  it('maiuscoletto: non le righe rovinate o normali', () => {
    expect(isSmallCapsTitle('dARk HEART OF AndAlURiA')).toBe(true)
    expect(isSmallCapsTitle('LaLa')).toBe(false)
    expect(isSmallCapsTitle('McDonald Street')).toBe(false)
    expect(isSmallCapsTitle('CASTLE HIGH')).toBe(false)
  })
})
