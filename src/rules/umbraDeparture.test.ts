import { describe, expect, it } from 'vitest'
import type { Campaign, PC } from '../types.ts'
import { newPc } from '../store/core.ts'
import { emptyCampaign } from './campaign.ts'
import { resolveUmbraDeparture, type UmbraDepartureRecord } from './umbraDeparture.ts'

const hero = (patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'pc', name: 'Viandante inventato', classId: 'guardian', subclass: '', scars: 6, hope: 0, dead: false, ...patch })
const campaign = (id = 'the-age-of-umbra'): Campaign => ({ ...emptyCampaign(), frame: { id, name: 'Campagna inventata', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'custom' } })
const record = (): UmbraDepartureRecord => ({ pcId: 'pc', kind: 'umbra', permanent: true })

describe('uscita permanente verso l’Umbra', () => {
  it('registra l’ultima casella segnata da Cicatrice senza morte né mutazioni', () => {
    const pc = hero({ unconscious: true }), c = campaign(), before = structuredClone([pc, c])
    const result = resolveUmbraDeparture(pc, c)
    expect(result.departure).toEqual(record())
    expect(result.note).toContain('lascia per sempre il gruppo')
    expect([pc, c]).toEqual(before)
    expect(pc.dead).toBe(false)
  })

  it.each(['the-age-of-umbra', 'l-era-di-umbra', 'imp-frame-l-era-di-umbra'])('riconosce il modello %s senza inferirlo dal nome', (id) => {
    expect(resolveUmbraDeparture(hero(), campaign(id)).departure).toEqual(record())
    const c = campaign('other')
    expect(resolveUmbraDeparture(hero(), { ...c, frame: { ...c.frame!, name: 'L’Era di Umbra' } })).toEqual({})
  })

  it.each([0, 1, 4, 5])('spendere tutta la Speranza con %s Cicatrici non causa l’uscita', (scars) => {
    expect(resolveUmbraDeparture(hero({ scars, hope: 0 }), campaign())).toEqual({})
  })

  it('non registra un’uscita fuori dal modello né per un morto', () => {
    expect(resolveUmbraDeparture(hero(), emptyCampaign())).toEqual({})
    expect(resolveUmbraDeparture(hero(), campaign('other'))).toEqual({})
    expect(resolveUmbraDeparture(hero({ dead: true }), campaign())).toEqual({})
  })

  it('rispetta la Speranza aggiuntiva del compagno anche in multiclasse', () => {
    const companion: NonNullable<PC['companion']> = { name: 'Compagno inventato', species: 'Creatura', experiences: [], attack: 'Attacco', damageType: 'phy', stressMarked: 0, upgrades: ['light'], viciousDie: 0, away: false }
    expect(resolveUmbraDeparture(hero({ classId: 'ranger', subclass: 'Ferale', companion }), campaign())).toEqual({})
    expect(resolveUmbraDeparture(hero({ multiclass: { classId: 'ranger', subclass: 'Ferale', spellcastTrait: 'agility' }, companion }), campaign())).toEqual({})
    expect(resolveUmbraDeparture(hero({ classId: 'ranger', subclass: 'Ferale', companion: { ...companion, upgrades: [] } }), campaign()).departure).toEqual(record())
  })

  it('usa il massimo di Speranza senza richiedere un preventivo azzeramento del valore corrente', () => {
    expect(resolveUmbraDeparture(hero({ hope: 4 }), campaign()).departure).toEqual(record())
  })

  it('mantiene il record precedente dopo cambi di modello, risorse, Cicatrici o morte successiva', () => {
    const previous = record(), before = structuredClone(previous)
    for (const pc of [hero({ scars: 0, hope: 6 }), hero({ scars: 2, hope: 3 }), hero({ dead: true })]) {
      const result = resolveUmbraDeparture(pc, emptyCampaign(), previous)
      expect(result.departure).toBe(previous)
      expect(result.note).toBeUndefined()
    }
    expect(previous).toEqual(before)
  })

  it.each([null, {}, { pcId: 'other', kind: 'umbra', permanent: true }, { pcId: 'pc', kind: 'other', permanent: true }, { pcId: 'pc', kind: 'umbra', permanent: false }])('rifiuta un record precedente incoerente: %j', (previous) => {
    const result = resolveUmbraDeparture(hero(), campaign(), previous as unknown as UmbraDepartureRecord)
    expect(result.departure).toBeUndefined()
    expect(result.problem).toBeTruthy()
  })

  it.each([{ scars: null }, { scars: -1 }, { scars: 7 }, { scars: 5.5 }, { scars: NaN }, { hope: -1 }, { hope: NaN }, { dead: null }, { subclass: null }, { multiclass: null }, { companion: { upgrades: null } }])('rifiuta stato non valido senza scambiarlo per assenza di corruzione: %j', (patch) => {
    const result = resolveUmbraDeparture(hero(patch as unknown as Partial<PC>), campaign())
    expect(result.departure).toBeUndefined()
    expect(result.problem).toBeTruthy()
  })

  it('rifiuta identità e contesto mancanti, conservando record validi indipendenti dal contesto futuro', () => {
    expect(resolveUmbraDeparture(hero({ id: '' }), campaign()).problem).toBeTruthy()
    expect(resolveUmbraDeparture(null as unknown as PC, campaign()).problem).toBeTruthy()
    expect(resolveUmbraDeparture(hero(), null as unknown as Campaign).problem).toBeTruthy()
    expect(resolveUmbraDeparture(hero(), { ...campaign(), frame: undefined } as unknown as Campaign).problem).toBeTruthy()
    const previous = record()
    expect(resolveUmbraDeparture(hero(), null as unknown as Campaign, previous)).toEqual({ departure: previous })
  })
})
