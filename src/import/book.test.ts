import { describe, expect, it } from 'vitest'
import { fold, searchBook } from '../storage/bookIndex.ts'
import { detectLang, findMapPages, findRanges, indexPage, type OutlineEntry } from './book.ts'

const entry = (title: string, page: number, depth = 0, children: OutlineEntry['children'] = []): OutlineEntry => ({ title, page, depth, children })

const OUTLINE_IT = [
  entry('DRUIDO', 34, 2),
  entry('FUORILEGGE', 40, 2),
  entry('CAPITOLO DUE: Giocare', 90),
  entry('Meccaniche di base', 91, 1),
  entry('CONDIZIONI', 104, 2),
  entry('Tabelle delle Armi Primarie', 119, 1),
  entry('Esempio Completo di Gioco', 138, 1),
  entry('CAPITOLO QUATTRO: Avversari', 197),
  entry('Blocchi Statistiche degli Avversari', 214, 1),
  entry('CAPITOLO CINQUE: Modelli di Campagna', 261),
  entry('APPENDICE', 338),
  entry('Carte Dominio', 338, 1),
  entry('Scheda Personaggio', 353, 1),
  entry('Mappe dei Modelli di Campagna', 367, 1),
  entry('Indice', 373),
]

describe('struttura del manuale', () => {
  it('riconosce la lingua dai segnalibri', () => {
    expect(detectLang(OUTLINE_IT)).toBe('it')
    expect(detectLang([entry('Chapter One: Welcome', 1)])).toBe('en')
    expect(detectLang([], 'Difficoltà 12, spendete una Paura')).toBe('it')
  })

  it('trova le sezioni del compendio', () => {
    expect(findRanges(OUTLINE_IT, 379)).toEqual({ statBlocks: [214, 260], equipment: [119, 137], domainCards: [338, 352], frames: [261, 337], beastforms: [34, 39] })
  })

  it('mappe: figli del segnalibro (inglese) o pagine in ordine dei frame (italiano)', () => {
    expect(findMapPages([entry('Campaign Frame Maps', 358, 1, [{ title: 'The Witherwild', page: 358 }])], [])).toEqual([{ frameSlug: 'the-witherwild', page: 358 }])
    expect(findMapPages(OUTLINE_IT, ['La Selva', 'L’Era di Umbra'])).toEqual([
      { frameSlug: 'la-selva', page: 367 },
      { frameSlug: 'l-era-di-umbra', page: 368 },
    ])
  })

  it('pagina per la ricerca: paragrafi, numero stampato e sezione', () => {
    const p = indexPage(105, 'CONDIZIONI\nUn personaggio Nascosto è difficile\nda colpire.\nVulnerabile: tutti i tiri\n103Capitolo 2: Meccaniche di Base', OUTLINE_IT)
    expect(p.label).toBe('103')
    expect(p.section).toBe('CAPITOLO DUE: Giocare › Meccaniche di base › CONDIZIONI')
    expect(p.text).toBe('CONDIZIONI Un personaggio Nascosto è difficile da colpire.\nVulnerabile: tutti i tiri')
  })
})

describe('ricerca nel manuale', () => {
  const index = {
    lang: 'it' as const,
    title: 'Manuale',
    pages: [
      { page: 10, label: '8', section: 'Introduzione', text: 'Il gioco usa i Dadi Dualità.' },
      { page: 104, label: '102', section: 'Capitolo 2 › CONDIZIONI', text: 'Un bersaglio Vulnerabile subisce tiri con vantaggio. La condizione Vulnerabile termina…' },
      { page: 150, label: '148', section: 'Capitolo 3', text: 'Il GM può rendere vulnerabile un PG con una mossa.' },
    ],
  }

  it('senza accenti né maiuscole, le pagine più pertinenti per prime', () => {
    const hits = searchBook(index, 'vulnerabile')
    expect(hits.map((h) => h.page.page)).toEqual([104, 150])
    expect(searchBook(index, 'dualita').map((h) => h.page.label)).toEqual(['8'])
    expect(searchBook(index, 'vulnerabile vantaggio').map((h) => h.page.page)).toEqual([104])
  })

  it('estratto con le parole evidenziate', () => {
    const [hit] = searchBook(index, 'dualità')
    expect(hit.snippet.filter((s) => s.mark).map((s) => s.text)).toEqual(['Dualità'])
    expect(fold('Città’')).toBe("citta'")
  })
})
