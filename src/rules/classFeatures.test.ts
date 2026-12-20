import { describe, expect, it } from 'vitest'
import { indexPage, type BookIndex } from '../import/book.ts'
import { CLASS_IDS } from './constants.ts'
import { CLASS_FEATURE_NAMES, bookSubclassFeatures, classFeatures, pcClassFeatures, subclassFeatures } from './classFeatures.ts'

/** Pagine sintetiche con la stessa struttura del manuale italiano: testo inventato, nessuna frase del libro. */
function book(pages: string[]): BookIndex {
  return { lang: 'it', title: 'Manuale inventato', pages: pages.map((raw, i) => indexPage(i + 1, raw, [])) }
}
const druidPage = [
  'SOTTOCLASSI DEL DRUIDO',
  'Scegliete una sottoclasse inventata.',
  'TRATTO DA INCANTATORE',
  'Istinto',
  'PRIVILEGIO DELLA SPERANZA DEL DRUIDO',
  'Evoluzione: Testo inventato della Speranza, con una parola spez-',
  'zata a fine riga.',
  'PRIVILEGI DI CLASSE',
  'Forma Bestiale',
  'Primo paragrafo inventato che cita il Tocco della Natura e il',
  'tratto da incantatore senza chiudere la sezione.',
  'Tocco della Natura',
  'Secondo paragrafo inventato.',
  'MAESTRIA',
  'Testo di una sottoclasse che non deve entrare.',
  '33 Capitolo 1: Classe',
].join('\n')

describe('privilegi di classe dal manuale importato', () => {
  it('ogni classe del manuale e di Hope & Fear ha i nomi ufficiali dei privilegi', () => {
    for (const id of CLASS_IDS) expect(CLASS_FEATURE_NAMES[id].length).toBeGreaterThan(0)
  })

  it('senza manuale restano i nomi, senza testo', () => {
    const set = classFeatures('druid', null)
    expect(set).toEqual({ className: 'Druido', hope: { name: 'Evoluzione', text: '' }, features: [{ name: 'Forma Bestiale', text: '' }, { name: 'Tocco della Natura', text: '' }], hasText: false })
  })

  it('legge Speranza e privilegi fino al titolo successivo, ricomponendo le parole spezzate', () => {
    const set = classFeatures('druid', book(['Pagina inventata senza classi.', druidPage]))
    expect(set.hasText).toBe(true)
    expect(set.hope.text).toBe('Testo inventato della Speranza, con una parola spezzata a fine riga.')
    // la citazione nel testo e le parole in minuscolo non spezzano il privilegio
    expect(set.features[0].text).toBe('Primo paragrafo inventato che cita il Tocco della Natura e il tratto da incantatore senza chiudere la sezione.')
    expect(set.features[1].text).toBe('Secondo paragrafo inventato.')
  })

  it('il privilegio prosegue nella pagina successiva fino al riquadro in maiuscolo', () => {
    const first = druidPage.replace('Secondo paragrafo inventato.\nMAESTRIA\nTesto di una sottoclasse che non deve entrare.\n', 'Secondo paragrafo che continua\n')
    const set = classFeatures('druid', book([first, 'nella pagina dopo.\nESEMPI DI RIQUADRO\nQuesto riquadro inventato resta fuori.']))
    expect(set.features[1].text).toBe('Secondo paragrafo che continua nella pagina dopo.')
  })

  it('la Strega non si confonde con lo Stregone; la multiclasse aggiunge i privilegi della seconda classe', () => {
    const witch = 'PRIVILEGIO DELLA SPERANZA DELLA STREGA\nFascino della Strega: Speranza inventata della strega.\nPRIVILEGI DI CLASSE\nMaledizione\nMaledizione inventata.\nComunione\nComunione inventata.\nLEGAMI'
    const sorcerer = 'PRIVILEGIO DELLO STREGONE\nMagia Volatile: testo che non va alla strega.'
    const set = classFeatures('witch', book([sorcerer, witch]))
    expect(set.hope.text).toBe('Speranza inventata della strega.')
    expect(set.features.map((f) => f.text)).toEqual(['Maledizione inventata.', 'Comunione inventata.'])
    const both = pcClassFeatures({ classId: 'druid', multiclass: { classId: 'witch', subclass: 'Strega Liminale', spellcastTrait: 'knowledge' } }, book([druidPage, witch]))
    expect(both.secondary?.features.map((f) => f.name)).toEqual(['Maledizione', 'Comunione'])
  })
})

describe('privilegi di classe negli export', () => {
  it('Markdown: nomi sempre, testo del manuale solo nella copia completa', async () => {
    const { pcToMarkdown } = await import('./pcMarkdown.ts')
    const { newPc } = await import('../store/core.ts')
    const pc = { ...newPc(), name: 'Druida inventata', classId: 'druid' as const, subclass: 'Custode degli Elementi' }
    const index = book([druidPage])
    const full = pcToMarkdown(pc, { shareable: false, includeNotes: false, book: index })
    expect(full).toContain('**Privilegio della Speranza — Evoluzione.** Testo inventato della Speranza')
    expect(full).toContain('**Privilegio di classe — Tocco della Natura.** Secondo paragrafo inventato.')
    const shared = pcToMarkdown(pc, { shareable: true, includeNotes: false, book: index })
    expect(shared).toContain('**Privilegio di classe — Forma Bestiale.**')
    expect(shared).not.toContain('Primo paragrafo inventato')
  })
})

describe('privilegi della sottoclasse dal manuale importato', () => {
  // impaginazione a due colonne come nel manuale: prima le sottoclassi, poi la presentazione della classe
  const pages = [
    ['VIA DEL FALCO Sicario di Rango 1', 'Un avversario inventato con lo stesso nome, senza tappe.'].join('\n'),
    [
      'SOTTOCLASSI DEL FARO',
      'Scegliete la Via del Falco o la Via del Lupo.',
      'VIA DEL FALCOI',
      'Scegliete la Via del Falco se volete un testo inventato.',
      'PRIVILEGI BASE',
      'A Volo: Primo privilegio inventato.',
      'Occhio Fino: Secondo privilegio inventato con un elenco:',
      '• prima voce inventata: con i due punti;',
      '• seconda voce inventata.',
      'Un paragrafo inventato che prosegue lo stesso privi-',
      'legio.',
      'SPECIALIZZAZIONE',
      'Picchiata: Testo inventato della specializzazione.',
      'MAESTRIA',
      'Re dei Cieli: Testo inventato della maestria.',
      'VIA DEL LUPO',
      'Scegliete la Via del Lupo se volete un altro testo inventato.',
      'TRATTO DA INCANTATORE',
      'Istinto',
      'PRIVILEGI BASE',
      'Branco: Privilegio base inventato del lupo.',
      'FARO',
      'I fari inventati guidano le navi. Testo della classe che non deve entrare.',
      'DOMINI',
      'Lame e Ossa',
      'MAESTRIA',
      'Ululato: Maestria inventata finita dopo il testo della classe.',
    ].join('\n'),
    ['SPECIALIZZAZIONE', 'Fiuto: Specializzazione inventata in cima alla pagina seguente.', 'DOMANDE SUL BACKGROUND', 'Una domanda inventata?'].join('\n'),
  ]
  const index = book(pages)
  const siblings = ['Via del Falco', 'Via del Lupo']

  it('legge le tre tappe, con elenchi e paragrafi che proseguono il privilegio', () => {
    const falco = bookSubclassFeatures(index, 'Via del Falco', 'Faro', siblings)!
    expect(falco.foundation.map((f) => f.name)).toEqual(['A Volo', 'Occhio Fino'])
    expect(falco.foundation[1].text).toBe('Secondo privilegio inventato con un elenco:\n• prima voce inventata: con i due punti;\n• seconda voce inventata.\nUn paragrafo inventato che prosegue lo stesso privilegio.')
    expect(falco.specialization).toEqual([{ name: 'Picchiata', text: 'Testo inventato della specializzazione.' }])
    expect(falco.mastery).toEqual([{ name: 'Re dei Cieli', text: 'Testo inventato della maestria.' }])
  })

  it('ritrova le tappe spostate dall’impaginazione, senza prendere il testo della classe', () => {
    const lupo = bookSubclassFeatures(index, 'Via del Lupo', 'Faro', siblings)!
    expect(lupo.foundation).toEqual([{ name: 'Branco', text: 'Privilegio base inventato del lupo.' }])
    expect(lupo.mastery).toEqual([{ name: 'Ululato', text: 'Maestria inventata finita dopo il testo della classe.' }])
    expect(lupo.specialization).toEqual([{ name: 'Fiuto', text: 'Specializzazione inventata in cima alla pagina seguente.' }])
    expect(JSON.stringify(lupo)).not.toContain('fari inventati')
  })

  it('senza la sottoclasse nel manuale non inventa nulla', () => {
    expect(bookSubclassFeatures(index, 'Via del Cervo', 'Faro', siblings)).toBeNull()
    expect(bookSubclassFeatures(book([pages[0]]), 'Via del Falco', 'Faro', siblings)).toBeNull()
  })

  it('Markdown: tappe raggiunte, testo del manuale solo nella copia completa', async () => {
    const { pcToMarkdown } = await import('./pcMarkdown.ts')
    const { newPc } = await import('../store/core.ts')
    const warrior = book([pages[1].replaceAll('VIA DEL FALCOI', 'CHIAMATA DEL CORAGGIO').replaceAll('Via del Falco', 'Chiamata del Coraggio')])
    const pc = { ...newPc(), name: 'Guerriera inventata', classId: 'warrior' as const, subclass: 'Chiamata del Coraggio' }
    const full = pcToMarkdown(pc, { shareable: false, includeNotes: false, book: warrior })
    expect(full).toContain('**Privilegio base — A Volo.** Primo privilegio inventato.')
    expect(full).not.toContain('Picchiata')
    const advanced = pcToMarkdown({ ...pc, subclassStage: 'specialization' }, { shareable: false, includeNotes: false, book: warrior })
    expect(advanced).toContain('**Specializzazione — Picchiata.** Testo inventato della specializzazione.')
    const shared = pcToMarkdown(pc, { shareable: true, includeNotes: false, book: warrior })
    expect(shared).toContain('**Privilegio base — A Volo.**')
    expect(shared).not.toContain('Primo privilegio inventato')
  })

  it('fonte: classe della casa, poi carte stampabili, poi manuale', () => {
    const warrior = book([pages[1].replaceAll('VIA DEL FALCOI', 'CHIAMATA DEL CORAGGIO').replaceAll('Via del Falco', 'Chiamata del Coraggio')])
    const fromBook = subclassFeatures('warrior', 'Chiamata del Coraggio', { book: warrior })
    expect(fromBook.source).toBe('book')
    expect(fromBook.stages.foundation.map((f) => f.name)).toEqual(['A Volo', 'Occhio Fino'])
    const card = { code: 1, kind: 'subclass' as const, name: 'Chiamata del Coraggio', title: 'Chiamata del Coraggio', stage: 'foundation' as const, description: '', features: [{ name: 'Dalla carta', text: 'Testo inventato della carta.' }], text: '', page: 1, rect: { x: 0, y: 0, w: 1, h: 1 } }
    const fromCards = subclassFeatures('warrior', 'Chiamata del Coraggio', { book: warrior, cards: [card] })
    expect(fromCards.source).toBe('cards')
    expect(fromCards.stages.foundation).toEqual([{ name: 'Dalla carta', text: 'Testo inventato della carta.' }])
    expect(subclassFeatures('warrior', 'Chiamata del Coraggio', {}).source).toBeNull()
  })
})
