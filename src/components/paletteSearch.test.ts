// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { forgetRecent, highlightRanges, queryVariants, rankResult, readRecent, rememberRecent } from './paletteSearch.ts'

const hope = { title: 'Speranza', group: 'Regole', terms: ['dualità'] }
const fear = { title: 'Mosse della Paura', group: 'Regole' }

describe('ricerca della palette', () => {
  it('trova i termini di gioco anche in inglese', () => {
    expect(rankResult(hope, queryVariants('hope'))).toBeGreaterThan(0)
    expect(rankResult(fear, queryVariants('fear'))).toBeGreaterThan(0)
    expect(rankResult({ title: 'Punti Ferita', group: 'Regole' }, queryVariants('pf'))).toBeGreaterThan(0)
  })

  it('sostituisce solo parole intere', () => {
    expect(queryVariants('hopeful')).toEqual(['hopeful'])
  })

  it('tollera un errore di battitura nel titolo', () => {
    expect(rankResult(hope, queryVariants('sperenza'))).toBe(1)
    expect(rankResult(hope, queryVariants('spe'))).toBe(4)
    expect(rankResult(hope, queryVariants('lama'))).toBe(0)
  })

  it('ordina prima le corrispondenze iniziali del titolo', () => {
    const variants = queryVariants('paura')
    expect(rankResult({ title: 'Paura', group: 'Regole' }, variants)).toBeGreaterThan(rankResult(fear, variants))
  })

  it('evidenzia il testo originale con gli accenti', () => {
    expect(highlightRanges('Agilità del ladro', ['agilita'])).toEqual([[0, 7]])
    expect(highlightRanges('Mosse della Paura', ['mosse paura'])).toEqual([[0, 5], [12, 17]])
  })
})

describe('risultati recenti', () => {
  beforeEach(() => forgetRecent())

  it('conserva sei identificativi, il più recente per primo e senza doppioni', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) rememberRecent(id)
    rememberRecent('d')
    expect(readRecent()).toEqual(['d', 'g', 'f', 'e', 'c', 'b'])
  })

  it('ignora un valore salvato non valido', () => {
    localStorage.setItem('cuore-della-tavola:palette-recent', '{"x":1}')
    expect(readRecent()).toEqual([])
  })
})
