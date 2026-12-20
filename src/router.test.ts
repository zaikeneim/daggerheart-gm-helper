import { describe, expect, it } from 'vitest'
import { formatRoute, parseRoute, tabFromSlug, type Route } from './router.ts'

describe('rotte nell’indirizzo', () => {
  it('leggono vista, scheda e elemento aperto', () => {
    expect(parseRoute('')).toEqual({ view: 'session' })
    expect(parseRoute('#/')).toEqual({ view: 'session' })
    expect(parseRoute('#/sconosciuta/x')).toEqual({ view: 'session' })
    expect(parseRoute('#/scontro')).toEqual({ view: 'combat' })
    expect(parseRoute('#/campagna/avventura')).toEqual({ view: 'campaign', tab: 'avventura' })
    expect(parseRoute('#/pg/pc-1/storia')).toEqual({ view: 'party', id: 'pc-1', tab: 'storia' })
    expect(parseRoute('#/pg')).toEqual({ view: 'party' })
    expect(parseRoute('#/regole/tiri-di-dualita')).toEqual({ view: 'reference', id: 'tiri-di-dualita' })
    expect(parseRoute('#/compendio/armi')).toEqual({ view: 'bestiary', tab: 'armi' })
  })

  it('andata e ritorno per ogni forma', () => {
    const routes: Route[] = [
      { view: 'session' },
      { view: 'countdowns' },
      { view: 'campaign', tab: 'sessione-zero' },
      { view: 'party', id: 'pc-9', tab: 'equipaggiamento' },
      { view: 'party', id: 'pc 9' },
      { view: 'narrative', tab: 'generatori' },
      { view: 'reference', id: 'riposi' },
      { view: 'settings' },
    ]
    for (const r of routes) expect(parseRoute(formatRoute(r))).toEqual(r)
    expect(formatRoute({ view: 'party', id: 'pc 9' })).toBe('#/pg/pc%209')
    // la sezione del PG senza PG non ha senso nell'indirizzo
    expect(formatRoute({ view: 'party', tab: 'storia' })).toBe('#/pg')
  })

  it('schede interne dal nome nell’indirizzo', () => {
    const tabs = { frame: 'modello', map: 'mappa' } as const
    expect(tabFromSlug(tabs, 'mappa', 'frame')).toBe('map')
    expect(tabFromSlug(tabs, 'boh', 'frame')).toBe('frame')
    expect(tabFromSlug(tabs, undefined, 'frame')).toBe('frame')
  })
})
