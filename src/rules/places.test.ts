import { describe, expect, it } from 'vitest'
import { BIOMES, type Biome } from '../data/places.ts'
import { buildPlace, placeText } from './places.ts'

describe('costruttore di luoghi', () => {
  it('ogni bioma produce un luogo completo con tre punti d’interesse e tre zone diverse', () => {
    for (const b of Object.keys(BIOMES) as Biome[]) {
      const p = buildPlace(b)
      expect(p.name.length, b).toBeGreaterThan(3)
      expect(new Set(p.pois).size, b).toBe(3)
      expect(new Set(p.zones).size, b).toBe(3)
      expect(p.arrival).toContain(p.name)
    }
  })

  it('rispetta il nome scelto dal GM e produce il testo per le note', () => {
    const p = buildPlace('palude', () => 0, 'Guado Marcio')
    expect(p.name).toBe('Guado Marcio')
    expect(placeText(p)).toMatch(/^# Guado Marcio\n/)
    expect(placeText(p)).toContain('Segreto (GM)')
  })
})

describe('coerenza della descrizione', () => {
  it('di notte niente sole né caldo afoso', async () => {
    const { DAY_WEATHER } = await import('../data/places.ts')
    for (let i = 0; i < 200; i++) {
      const p = buildPlace('villaggio')
      if (['di sera', 'a notte fonda', 'poco prima dell’alba'].includes(p.time)) {
        expect(DAY_WEATHER, p.arrival).not.toContain(p.weather)
      }
    }
  })
})
