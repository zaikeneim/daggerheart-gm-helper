import { describe, expect, it } from 'vitest'
import { allIdeas, IDEA_CATEGORIES, ideaText, searchIdeas } from './index.ts'

describe('spunti pronti', () => {
  const all = allIdeas()

  it('oltre mille spunti, id unici, testi senza doppioni, ogni categoria presente', () => {
    expect(all.length).toBeGreaterThanOrEqual(1000)
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length)
    expect(new Set(all.map((i) => i.text)).size).toBe(all.length)
    for (const c of IDEA_CATEGORIES) expect(all.some((i) => i.category === c.key), c.key).toBe(true)
  })

  it('testi puliti, con i termini dell’edizione italiana', () => {
    for (const i of all) {
      expect(i.text.trim(), i.id).toBe(i.text)
      expect(i.text.length, i.id).toBeGreaterThan(8)
      expect(i.text, i.id).not.toMatch(/\bundefined\b|\$\{|countdown|\bHP\b|\bHope\b|\bFear\b|\bVicino\b|\s{2}/)
      // apostrofi tipografici, come nel resto dell'app
      expect(i.text, i.id).not.toContain("'")
    }
  })

  it('ricerca per parole senza accenti e per categoria', () => {
    expect(searchIdeas('citta', 'comunita').length).toBeGreaterThan(0)
    expect(searchIdeas('', 'paura')).toHaveLength(60)
    expect(searchIdeas('successo critico').every((i) => i.category === 'esiti')).toBe(true)
    expect(searchIdeas('parola-che-non-esiste')).toHaveLength(0)
  })

  it('gli esiti portano l’esito del tiro nel testo copiato', () => {
    const crit = searchIdeas('', 'esiti')[0]
    expect(ideaText(crit)).toMatch(/^Successo critico: /)
    const fear = searchIdeas('', 'paura')[0]
    expect(ideaText(fear)).toBe(fear.text)
  })
})
