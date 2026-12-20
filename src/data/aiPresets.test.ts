import { describe, expect, it } from 'vitest'
import { aiPresets, PRESET_CATEGORIES, searchPresets } from './aiPresets.ts'

describe('catalogo degli spunti per l’AI', () => {
  const all = aiPresets()

  it('circa mille spunti, con id unici, in tutte le categorie', () => {
    expect(all.length).toBeGreaterThanOrEqual(1000)
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
    for (const c of PRESET_CATEGORIES) expect(all.some((p) => p.category === c.key), c.key).toBe(true)
  })

  it('richieste complete, in italiano corretto e con i termini dell’edizione italiana', () => {
    for (const p of all) {
      expect(p.ask.length, p.id).toBeGreaterThan(60)
      expect(p.ask, p.id).not.toMatch(/\bundefined\b|\$\{|countdown|\bHP\b|\bHope\b|\bFear\b/)
      // nessun nome di luogo senza articolo dopo «Descrivi» o «attraversa»
      if (p.category === 'luoghi' || p.category === 'viaggi') expect(p.ask, p.id).toMatch(/(?:Descrivi|attraversa) (?:un|una|il|lo|la|i|gli|le) |(?:Descrivi|attraversa) un’/)
    }
  })

  it('ricerca per parole, senza accenti, e per categoria', () => {
    const tavern = searchPresets('taverna inquietante')
    expect(tavern.map((p) => p.title)).toContain('taverna affollata inquietante')
    expect(searchPresets('citta antica', 'viaggi').length).toBe(4)
    expect(searchPresets('', 'meteo')).toHaveLength(20)
  })
})
