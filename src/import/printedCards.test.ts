import { describe, expect, it } from 'vitest'
import { ancestryName, cardRect, communityName, domainByCode, parsePrintedCard, parsePrintedPage, subclassName, type CardLine, type TextBit } from './printedCards.ts'

// testi inventati: la struttura imita le carte, il contenuto no
const line = (text: string, size = 7): CardLine => ({ text, size })
const rect = { x: 16, y: 31, w: 197, h: 269 }

describe('riconoscimento delle carte stampabili', () => {
  it('legge un’origine con i due privilegi, anche con le scritte decorative in mezzo', () => {
    const card = parsePrintedCard(65, 270, 8, rect, [
      line('O R I G I N E', 6),
      line('giganti', 15),
      line('Descrizione inventata di una stirpe moltoO R I G I N EO R I G I N E'),
      line('alta e paziente.'),
      line('Primo Dono: Guadagnate qualcosa di'),
      line('utile alla creazione.'),
      line('Secondo Dono: Potete fare un’altra cosa.'),
      line('DH MB 065/270 | Daggerheart © Darrington Press 2025', 4),
    ])
    expect(card?.kind).toBe('ancestry')
    expect(card?.name).toBe('Gigante')
    expect(card?.description).toBe('Descrizione inventata di una stirpe molto alta e paziente.')
    expect(card?.features).toEqual([
      { name: 'Primo Dono', text: 'Guadagnate qualcosa di utile alla creazione.' },
      { name: 'Secondo Dono', text: 'Potete fare un’altra cosa.' },
    ])
  })

  it('legge una comunità e una sottoclasse', () => {
    const community = parsePrintedCard(81, 270, 9, rect, [line('C O M U N I TÀ', 6), line('FORESTALE', 13), line('Vita inventata tra gli alberi.'), line('Radici: Un vantaggio inventato.')])
    expect(community).toMatchObject({ kind: 'community', name: 'Forestale', features: [{ name: 'Radici', text: 'Un vantaggio inventato.' }] })

    const sub = parsePrintedCard(1, 270, 1, rect, [line('TROVATORE', 8), line('Privilegio Base'), line('TRATTO DA INCANTATORE: PRESENZA'), line('Nota Inventata: Fate qualcosa'), line('• Opzione: un effetto.')])
    expect(sub).toMatchObject({ kind: 'subclass', name: 'Trovatore', stage: 'foundation', spellcastTrait: 'Presenza' })
    expect(sub?.features).toEqual([{ name: 'Nota Inventata', text: 'Fate qualcosa\n• Opzione: un effetto.' }])
  })

  it('legge le carte dominio con livello e richiamo su una o due righe', () => {
    const one = parsePrintedCard(83, 270, 10, rect, [line('1 1', 16), line('Incantesimo', 6), line('FIAMMA DI PROVA', 8), line('Testo inventato.')])
    expect(one).toMatchObject({ kind: 'domain', name: 'Fiamma Di Prova', level: 1, recallCost: 1, cardType: 'Spell', domain: 'Arcana' })
    const two = parsePrintedCard(123, 270, 14, rect, [line('▵', 12), line('10', 16), line('3', 10), line('Abilità', 6), line('COLPO FINALE', 8), line('Testo.')])
    expect(two).toMatchObject({ level: 10, recallCost: 3, cardType: 'Ability', domain: 'Blade' })
  })

  it('normalizza i nomi scritti sulle carte', () => {
    expect(ancestryName('ORCHI')).toBe('Orco')
    expect(ancestryName('Katàri')).toBe('Katàri')
    expect(ancestryName('Nuovi Venuti')).toBe('Nuovi Venuti')
    expect(communityName('BASSIFONDI')).toBe('Bassifondi')
    expect(subclassName('CHIAMATA DELLO STERMINATORE')).toBe('Chiamata dello Sterminatore')
    expect(domainByCode(270, 270)).toBe('Valor')
    expect(domainByCode(50, 270)).toBeUndefined()
  })

  it('ritaglia la carta dalla posizione del suo codice e ne raccoglie il testo', () => {
    const pageHeight = 870
    const bits: TextBit[] = [
      { str: 'C O M U N I TÀ', x: 90, y: 290, size: 6 },
      { str: 'MARITTIMA', x: 80, y: 270, size: 13 },
      { str: 'Onde: Un privilegio inventato.', x: 30, y: 120, size: 7 },
      { str: 'DH MB 077/270 |', x: 98, y: 49, size: 4 },
      // carta accanto: non deve finire in questa
      { str: 'Altro testo', x: 260, y: 120, size: 7 },
    ]
    expect(cardRect({ x: 98, y: 49 }, pageHeight)).toEqual({ x: 16, y: 569, w: 197, h: 269 })
    const { cards, total } = parsePrintedPage(9, pageHeight, bits)
    expect(total).toBe(270)
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({ code: 77, kind: 'community', name: 'Marittima', features: [{ name: 'Onde', text: 'Un privilegio inventato.' }] })
  })

  it('rimette lo spazio tra frammenti separati (grassetto, corsivo)', () => {
    const bits: TextBit[] = [
      { str: 'C O M U N I TÀ', x: 90, y: 290, size: 6 },
      { str: 'MARITTIMA', x: 80, y: 270, size: 13 },
      { str: 'Onde: spendete', x: 30, y: 120, size: 7, w: 50 },
      { str: 'una Speranza', x: 82, y: 120, size: 7, w: 40 },
      { str: 'DH MB 077/270 |', x: 98, y: 49, size: 4 },
    ]
    expect(parsePrintedPage(9, 870, bits).cards[0].features[0].text).toBe('spendete una Speranza')
  })
})
