import { describe, expect, it } from 'vitest'
import { cardAdaptations, emptyAccessibility, mobilityWeapons } from './accessibility.ts'
import type { Weapon } from '../types.ts'

describe('adattamenti per i personaggi disabili', () => {
  it('nessun suggerimento senza differenze dichiarate', () => {
    expect(cardAdaptations('Scegli un bersaglio che puoi vedere.', emptyAccessibility())).toEqual([])
  })

  it('vista: suggerisce un altro senso, una portata e l’ausilio', () => {
    const access = { ...emptyAccessibility(), needs: ['sight' as const], perceive: 'udito ed ecolocazione', aids: 'il famiglio guida' }
    const [tip] = cardAdaptations('Scegli un bersaglio che puoi vedere entro distanza Lontana.', access)
    expect(tip.need).toBe('sight')
    expect(tip.suggestions.join(' ')).toMatch(/udito ed ecolocazione/)
    expect(tip.suggestions.join(' ')).toMatch(/famiglio guida/)
    expect(cardAdaptations('Choose a target you can see.', access)).toHaveLength(1)
  })

  it('parola e mobilità solo quando il testo le richiede', () => {
    const access = { ...emptyAccessibility(), needs: ['speech' as const, 'mobility' as const] }
    expect(cardAdaptations('Pronunci una parola di comando.', access).map((t) => t.need)).toEqual(['speech'])
    expect(cardAdaptations('Segna uno Stress per guarire.', access)).toEqual([])
  })

  it('trova le armi-ausilio nel compendio', () => {
    const w = (name: string) => ({ name }) as Weapon
    expect(mobilityWeapons([w('Spada lunga'), w('Sedia a Rotelle Leggera'), w('Heavy Wheelchair')]).map((x) => x.name)).toEqual(['Sedia a Rotelle Leggera', 'Heavy Wheelchair'])
  })
})
