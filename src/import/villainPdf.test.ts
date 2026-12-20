import { expect, it } from 'vitest'
import type { PdfPageText, TextBit } from './printedCards.ts'
import { parseVillainQuestions } from './villainPdf.ts'
import { guessLang } from './vocab.ts'

/** Scheda inventata con la geometria di una scheda da ritagliare: istruzioni in alto, riquadri su due colonne */
const bit = (str: string, x: number, y: number, size = 13, w = str.length * size * 0.42): TextBit => ({ str, x, y, size, w })
const column = (x: number, top: number, cards: string[][]) =>
  cards.flatMap((lines, i) => lines.map((line, j) => bit(line, x, top - i * 58.6 - j * 15.6)))
const page = (n: number, bits: TextBit[]): PdfPageText => ({ page: n, width: 629, height: 809, bits })

const sheet = page(1, [
  bit('SCHEDA INVENTATA DEL NEMICO', 40, 770, 16),
  bit('Pescate qualche domanda e rispondete a turno.', 53.5, 722, 10, 220),
  bit('Si può passare o scartare una domanda.', 53.5, 710, 10, 200),
  ...column(40, 596, [
    ['Quale ponte inventato ha fatto', 'crollare il nemico?'],
    ['Il nemico porta una maschera di', 'vetro. Chi gliel’ha data?'],
    ['Perché il nemico teme la piog-', 'gia di sale?'],
  ]),
  ...column(350, 596, [['Dove nasconde la chiave', 'della torre spenta?'], ['Quale ponte inventato ha fatto', 'crollare il nemico?']]),
  bit('Tavolo inventato © 2026', 40, 30, 8),
])

it('legge i riquadri che finiscono con «?», per colonna, ricomponendo le parole spezzate', () => {
  expect(parseVillainQuestions([sheet])).toEqual([
    'Quale ponte inventato ha fatto crollare il nemico?',
    'Il nemico porta una maschera di vetro. Chi gliel’ha data?',
    'Perché il nemico teme la pioggia di sale?',
    'Dove nasconde la chiave della torre spenta?',
  ])
})

it('una pagina con meno di tre domande non è una scheda: indici e testo restano fuori', () => {
  const prose = page(2, [bit('Un paragrafo inventato si chiede: e poi?', 40, 600), bit('Un altro paragrafo inventato.', 40, 560), bit('Chi lo sa davvero?', 40, 520)])
  expect(parseVillainQuestions([prose])).toEqual([])
  expect(parseVillainQuestions([sheet, prose])).toHaveLength(4)
})

it('lingua del testo dalle parole comuni, nulla se troppo corto', () => {
  expect(guessLang('Chi è il nemico e perché teme la pioggia di sale?')).toBe('it')
  expect(guessLang('Who is the villain and why does she fear the rain of salt?')).toBe('en')
  expect(guessLang('Lanterna?')).toBeNull()
})
