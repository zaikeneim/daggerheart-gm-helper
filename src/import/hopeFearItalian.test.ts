import { describe, expect, it } from 'vitest'
import { findRanges, type OutlineEntry } from './book.ts'
import { parseDomainCards, parseEquipment } from './parseCompendium.ts'
import { parseFrames } from './parseFrames.ts'
import { parseTieredEquipment } from './parseTieredEquipment.ts'
import { domainByCode, parsePrintedCard, parsePrintedPage, type CardLine } from './printedCards.ts'

// Strutture dei documenti; descrizioni e contenuti di prova interamente inventati.
const line = (text: string, size = 7): CardLine => ({ text, size })
const rect = { x: 16, y: 31, w: 197, h: 269 }
describe('formati italiani del supplemento', () => {
  it('non perde gli oggetti quando il titolo è in minuscolo', () => {
    const parsed = parseEquipment([{ page: 20, text: 'oggetti\n1 Chiave Inventata\tApre una serratura di prova.\nLE SCORTE\n1 Polvere Inventata\tBrilla per un istante.' }], 'it')
    expect(parsed.loot.map((x) => x.kind)).toEqual(['item', 'consumable'])
  })
  it('delimita i quattro capitoli senza inglobare appendici o tabelle di altri capitoli', () => {
    const entry = (title: string, page: number): OutlineEntry => ({ title, page, depth: 0, children: [] })
    const ranges = findRanges([entry('Tabelle delle Armi Primarie', 20), entry('CAPITOLO TRE: Avversari e Ambienti', 30), entry('Blocchi statistiche degli avversari', 31), entry('CAPITOLO QUATTRO: Modelli di Campagna', 40), entry('APPENDICE', 50), entry('Carte Dominio', 50), entry('Schede Aggiuntive', 52)], 60)
    expect(ranges).toMatchObject({ equipment: [20, 29], statBlocks: [31, 39], frames: [40, 49], domainCards: [50, 51] })
  })
  it('riconosce il Terrore anche con la spaziatura del font e un’intestazione su due righe', () => {
    const cards = parseDomainCards([{ page: 50, text: 'DOMINIO DEL TERRORE\nOMBRE INVENTATE\nIncantesimo del T errore\ndi Livello 3\nCosto di Richiamo: 1\nEffetto originale di prova.' }], 'it')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({ domain: 'Dread', level: 3, name: 'Ombre Inventate' })
    expect(cards[0].text).not.toContain('DOMINIO DEL')
  })
  it('ricompone il titolo del modello su due righe senza importare le presentazioni sommarie', () => {
    const frames = parseFrames([{ page: 40, text: 'ALTOPIANO INVENTATO\nIdeato da Autore inventato\nLivello di Complessità: •\nQuesto modello inizia più avanti.\nIL CAMMINO DEL\nSOLE DI PROVA\nIdeato da Autore inventato\nLivello di Complessità: ••\nPRESENTAZIONE\nIntroduzione originale.\nCOMUNITÀ\nComunità inventate.\nDOMANDE SULLA SESSIONE ZERO\n• Dove vivete?' }], 'it')
    expect(frames.map((f) => f.name)).toEqual(['Il Cammino del Sole di Prova'])
    expect(frames[0].designers).toBe('Autore inventato')
    expect(frames[0].sessionZeroQuestions).toEqual(['Dove vivete?'])
    expect(frames[0].sections.communities).toContain('inventate')
  })
  it('non unisce il titolo corrente della pagina precedente al modello successivo', () => {
    const frames = parseFrames([{ page: 1, text: 'LA PALUDE INVENTATA\nLA COSTA INVENTATA\nIdeato da Autore inventato\nLivello di Complessità: •\nPRESENTAZIONE\nIntroduzione originale.' }], 'it')
    expect(frames[0].name).toBe('La Costa Inventata')
  })
  it('legge i codici HF senza scambiarli per quelli MB e riconosce il nuovo dominio', () => {
    const bits = [{ str: '1 1', x: 30, y: 290, size: 16 }, { str: 'Incantesimo', x: 30, y: 270, size: 6 }, { str: 'OMBRA DI PROVA', x: 30, y: 250, size: 8 }, { str: 'Effetto inventato.', x: 30, y: 230, size: 7 }, { str: 'DH HF 043/063 |', x: 98, y: 49, size: 4 }]
    expect(parsePrintedPage(1, 870, bits).cards[0]).toMatchObject({ code: 43, deck: 'hope-fear', kind: 'domain', domain: 'Dread' })
    expect(domainByCode(63, 63)).toBe('Dread')
    expect(domainByCode(42, 63)).toBeUndefined()
  })
  it('legge le trasformazioni e i titoli delle origini su più righe', () => {
    const transformed = parsePrintedCard(37, 63, 7, rect, [line('TRASFORMAZIONE', 6), line('CREATURA DI PROVA', 15), line('Descrizione inventata.'), line('Dono: Effetto originale.'), line('Prezzo: Conseguenza originale.')])
    expect(transformed).toMatchObject({ kind: 'transformation', name: 'Creatura Di Prova' })
    expect(transformed?.features).toHaveLength(2)
    const ancestry = parsePrintedCard(26, 63, 6, rect, [line('O R I G I N E', 6), line('STIRPE', 15), line('DI PROVA', 15), line('Descrizione inventata.'), line('Dono: Effetto originale.')])
    expect(ancestry?.title).toBe('STIRPE DI PROVA')
    expect(ancestry?.description).toBe('Descrizione inventata.')
  })
  it('espande le tabelle italiane per rango mantenendo nomi e testi italiani', () => {
    const parsed = parseTieredEquipment([{ page: 45, text: 'ARMI PRIMARIE\nIn questa campagna sono disponibili anche le seguenti armi primarie.\nNome Tratto Portata Danno Impugnatura Caratteristica\nCensiere\ndi Rame\nPresenza Prossima Rango 1: d6+1 mag\nRango 2: d6+4 mag\nRango 3: d6+7 mag\nRango 4: d6+10 mag\nA una mano\nFumo: Effetto originale.\n158 Capitolo 4: Le Terre Inventate' }], 'it')
    expect(parsed.weapons).toHaveLength(4)
    expect(parsed.weapons[3]).toMatchObject({ name: 'Censiere di Rame', tier: 4, trait: 'Presence', range: 'Very Close', damage: 'd6+10', burden: 1, frame: 'Le Terre Inventate', feature: 'Fumo: Effetto originale.' })
  })
})
