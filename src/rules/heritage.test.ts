import { describe, expect, it } from 'vitest'
import type { PrintedCard } from '../import/printedCards.ts'
import { newPc } from '../store/useStore.ts'
import type { PC, PcHeritage } from '../types.ts'
import { pcStats } from './equipment.ts'
import { composeAncestry, composeCommunity, domainPrintedCard, hasAncestryFeature, heritageOf, heritageWarnings, mixedLabel, resolvedHeritage } from './heritage.ts'

// carte inventate: solo la struttura conta
const card = (code: number, kind: PrintedCard['kind'], name: string, features: string[] = [], extra: Partial<PrintedCard> = {}): PrintedCard => ({
  code,
  kind,
  name,
  title: name,
  description: '',
  features: features.map((f) => ({ name: f, text: `Testo di ${f}` })),
  text: '',
  page: 1,
  rect: { x: 0, y: 0, w: 1, h: 1 },
  ...extra,
})

const cards = [
  card(1, 'ancestry', 'Goblin', ['Goblin Su', 'Goblin Giù']),
  card(2, 'ancestry', 'Orco', ['Orco Su', 'Orco Giù']),
  card(3, 'ancestry', 'Elfo', ['Elfo Su', 'Elfo Giù']),
  card(4, 'community', 'Nomade', ['Strada']),
  card(5, 'domain', 'Lama Prova', [], { level: 1, domain: 'Blade' }),
]

const pc = (over: Partial<PC> = {}): PC => ({ ...newPc(), ...over })

describe('origine standard e mista', () => {
  it('un’origine standard prende entrambi i privilegi dalla sua carta', () => {
    const a = composeAncestry(heritageOf(pc()).ancestry, { mode: 'standard', ancestries: ['Goblin'] }, cards)
    expect(a.features.map((f) => f.name)).toEqual(['Goblin Su', 'Goblin Giù'])
  })

  it('l’origine mista prende il primo privilegio da un’origine e il secondo da un’altra: due in tutto', () => {
    const base = heritageOf(pc()).ancestry
    const a = composeAncestry(base, { mode: 'mixed', ancestries: ['Goblin', 'Orco', 'Elfo'], firstFrom: 'Orco' }, cards)
    expect(a.features).toHaveLength(2)
    expect(a.features.map((f) => [f.name, f.source])).toEqual([
      ['Orco Su', 'Orco'],
      ['Goblin Giù', 'Goblin'],
    ])
    // il secondo non può venire dalla stessa origine del primo
    const same = composeAncestry(a, { secondFrom: 'Orco' }, cards)
    expect(same.secondFrom).not.toBe('Orco')
    expect(mixedLabel(a.ancestries)).toBe('Goblin-Orco-Elfo')
  })

  it('senza carte tiene i privilegi scritti a mano della stessa origine', () => {
    const base = composeAncestry(heritageOf(pc()).ancestry, { mode: 'mixed', ancestries: ['Fauno', 'Ribbet'] }, [])
    const written = { ...base, features: [{ name: 'Mio', text: 'x', source: 'Fauno' }, base.features[1]] as typeof base.features }
    expect(composeAncestry(written, {}, []).features[0].name).toBe('Mio')
    expect(composeAncestry(written, { firstFrom: 'Ribbet' }, []).features[0].name).toBe('')
  })

  it('segnala le scelte fuori dalle regole senza bloccarle', () => {
    const h: PcHeritage = {
      ancestry: { mode: 'mixed', ancestries: ['Goblin'], firstFrom: 'Goblin', secondFrom: '', features: [{ name: '', text: '', source: '' }, { name: '', text: '', source: '' }], notes: '' },
      community: { mode: 'custom', basis: '', feature: { name: '', text: '', source: '' }, others: '', notes: '' },
    }
    const w = heritageWarnings(h, 'Goblin', '')
    expect(w).toContain('Un’origine mista comprende almeno due origini.')
    expect(w).toContain('Indica se la comunità nasce da un luogo, un ideale o una circostanza.')
  })
})

describe('comunità e carte', () => {
  it('la comunità principale prende il privilegio dalla carta; i PG creati prima leggono le carte', () => {
    const h = heritageOf(pc({ ancestry: 'Elfo', community: 'Nomade' }))
    expect(composeCommunity(h.community, 'Nomade', cards).feature.name).toBe('Strada')
    const resolved = resolvedHeritage(pc({ ancestry: 'Elfo', community: 'Nomade' }), cards)
    expect(resolved.ancestry.features.map((f) => f.name)).toEqual(['Elfo Su', 'Elfo Giù'])
    expect(resolved.community.feature.name).toBe('Strada')
  })

  it('trova la carta stampata di una carta dominio', () => {
    expect(domainPrintedCard(cards, { name: 'lama prova', level: 1, domain: 'Blade' })?.code).toBe(5)
  })

  it('Pelle di Pietra vale solo se il primo privilegio viene dalla Stirpe Terrena', () => {
    const base = pc({ ancestry: 'Umano' })
    const mixed = (firstFrom: string, secondFrom: string) =>
      pc({
        ancestry: 'Terra-Umano',
        heritage: {
          ancestry: { mode: 'mixed', ancestries: ['Stirpe Terrena', 'Umano'], firstFrom, secondFrom, features: [heritageOf(base).ancestry.features[0], heritageOf(base).ancestry.features[1]], notes: '' },
          community: heritageOf(base).community,
        },
      })
    expect(hasAncestryFeature(mixed('Stirpe Terrena', 'Umano'), 'Stirpe Terrena', 0)).toBe(true)
    expect(pcStats(mixed('Stirpe Terrena', 'Umano')).armorScore - pcStats(base).armorScore).toBe(1)
    expect(pcStats(mixed('Umano', 'Stirpe Terrena')).armorScore).toBe(pcStats(base).armorScore)
  })
})
