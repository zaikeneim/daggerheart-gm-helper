import { describe, expect, it } from 'vitest'
import { GM_BEATS, PROLOGUE_BLANKS, PROLOGUE_TEMPLATE } from '../data/oneshot.ts'
import { assignBlanks, fillPrologue, randomChoices } from './oneshot.ts'

describe('one-shot', () => {
  it('ogni segnaposto del prologo ha il suo spazio vuoto', () => {
    const ids = [...PROLOGUE_TEMPLATE.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
    expect(ids.sort()).toEqual(PROLOGUE_BLANKS.map((b) => b.id).sort())
    expect(GM_BEATS).toHaveLength(4)
  })

  it('riempie il prologo e lascia le linee per gli spazi ancora vuoti', () => {
    const text = fillPrologue(PROLOGUE_TEMPLATE, { regno: 'Valdoria' })
    expect(text).toMatch(/^La nostra storia comincia nel regno di Valdoria\./)
    expect(text).toContain('______')
    expect(fillPrologue(PROLOGUE_TEMPLATE, randomChoices(PROLOGUE_BLANKS, () => 0))).not.toContain('______')
  })

  it('assegna gli spazi ai giocatori a turno', () => {
    const a = assignBlanks(PROLOGUE_BLANKS, ['Ada', 'Bo', 'Cy'])
    expect([a.regno, a.terra, a.fama1, a.fama2]).toEqual(['Ada', 'Bo', 'Cy', 'Ada'])
    expect(assignBlanks(PROLOGUE_BLANKS, [])).toEqual({})
  })
})
