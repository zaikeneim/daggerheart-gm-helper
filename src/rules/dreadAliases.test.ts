import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { DomainCard, PcDomainCard } from '../types.ts'
import { activeDomainMechanic, domainMechanicFor, DOMAIN_MECHANIC_INFO, safeDomainMechanic } from './domainMechanics.ts'
import { buildSheetFile, readSheetFile } from './pcSheet.ts'
import { dreadCardTypeCorrection } from './dreadCatalog.ts'

// Identità inglesi verificate sull'SRD 2.0, pagine 213–214; nessuna descrizione ufficiale incorporata.
const identities = [
  ['dread-withering-bolt', 'Blighting Strike', 1, 'Spell'],
  ['dread-liminal-veil', 'Umbral Veil', 1, 'Spell'],
  ['dread-voice-of-terror', 'Voice of Dread', 1, 'Spell'],
  ['dread-horrid-retribution', 'Hideous Retribution', 2, 'Spell'],
  ['dread-essence-drain', 'Siphon Essence', 2, 'Spell'],
  ['dread-shared-trauma', 'Shared Trauma', 3, 'Spell'],
  ['dread-terrify', 'Terrify', 3, 'Spell'],
  ['dread-chains', 'Chains of Affliction', 4, 'Spell'],
  ['dread-summon-horror', 'Summon Horror', 4, 'Spell'],
  ['dread-cruel-strike', 'Dire Strike', 5, 'Spell'],
  ['dread-spectral-mist', 'Spectral Mist', 5, 'Spell'],
  ['dread-dark-fire', 'Darkfire', 6, 'Spell'],
  ['dread-fear-jolt', 'Jump Scare', 6, 'Spell'],
  ['dread-dread-mastery', 'Dread-Touched', 7, 'Ability'],
  ['dread-hungry-wall', 'Wall of Hunger', 7, 'Spell'],
  ['dread-dark-army', 'Dark Army', 8, 'Spell'],
  ['dread-unnatural-flesh', 'Eldritch Flesh', 8, 'Spell'],
  ['dread-damnation', 'Damnation', 9, 'Spell'],
  ['dread-savor-anguish', 'Savor the Anguish', 9, 'Ability'],
  ['dread-dread-avatar', 'Avatar of Terror', 10, 'Spell'],
  ['dread-invoke-torment', 'Invoke Torment', 10, 'Ability'],
] as const
const card = (name: string, level: number, type: DomainCard['type']): DomainCard => ({ id: `test-${level}-${name}`, name, domain: 'Dread', level, type, recallCost: 1, text: 'Testo importato inventato.', source: 'import' })

describe('identità IT/EN delle carte Terrore', () => {
  it('segnala solo i due vecchi tipi corretti dall’errata e tollera la grafia del trattino', () => {
    expect(dreadCardTypeCorrection(card('Savor the Anguish', 9, 'Spell'))).toBe('Ability')
    expect(dreadCardTypeCorrection(card('Invocare il Tormento', 10, 'Spell'))).toBe('Ability')
    expect(dreadCardTypeCorrection(card('Savor the Anguish', 9, 'Ability'))).toBeUndefined()
    expect(dreadCardTypeCorrection(card('Dread-Touched', 7, 'Spell'))).toBeUndefined()
    expect(dreadCardTypeCorrection(null)).toBeUndefined()
    expect(domainMechanicFor(card('Dread‑Touched', 7, 'Ability'))).toBe('dread-dread-mastery')
  })

  it.each(identities)('%s riconosce %s senza attivazione implicita', (key, name, level, type) => {
    for (const identity of [name, DOMAIN_MECHANIC_INFO[key].name]) {
      const raw = card(identity, level, type)
      expect(domainMechanicFor(raw)).toBe(key)
      expect(safeDomainMechanic(raw, key)).toBe(key)
      expect(domainMechanicFor({ ...raw, domain: 'Bone' })).toBeUndefined()
      expect(domainMechanicFor({ ...raw, level: 0 })).toBeUndefined()
      expect(domainMechanicFor({ ...raw, type: 'Grimoire' })).toBeUndefined()
      const owned: PcDomainCard = { id: 'owned', card: raw, inLoadout: true, exhausted: false, tokens: 2 }
      expect(activeDomainMechanic({ domainCards: [owned] }, key)).toBeUndefined()
      expect(activeDomainMechanic({ domainCards: [{ ...owned, mechanic: key }] }, key)?.id).toBe('owned')
      expect(activeDomainMechanic({ domainCards: [{ ...owned, mechanic: key, inLoadout: false }] }, key)).toBeUndefined()
    }
  })

  it.each(['complete', 'shareable'] as const)('conserva nelle schede %s le vecchie carte Spell corrette in Ability e i loro usi', (mode) => {
    const domainCards: PcDomainCard[] = ['dread-savor-anguish', 'dread-invoke-torment'].map((key) => {
      const [, name, level] = identities.find(([identity]) => identity === key)!
      return { id: key, card: card(name, level, 'Spell'), inLoadout: true, exhausted: false, tokens: 3, mechanic: key as PcDomainCard['mechanic'] }
    })
    const pc = { ...newPc(), domainCards, resources: [{ id: 'hf:used', name: 'Uso di prova', source: 'Carta', max: 1, current: 0, refresh: 'rest' as const }] }
    const file = buildSheetFile([pc], { mode, clean: false, includeNotes: true })
    const read = readSheetFile(JSON.parse(JSON.stringify(file))).pcs[0]
    expect(read.domainCards.map((entry) => [entry.mechanic, entry.tokens, entry.card.type])).toEqual(domainCards.map((entry) => [entry.mechanic, entry.tokens, entry.card.type]))
    expect(read.resources).toEqual(pc.resources)
    expect(read.domainCards.every((entry) => !!activeDomainMechanic(read, entry.mechanic!))).toBe(true)
    expect(read.domainCards[0].card.text).toBe(mode === 'complete' ? 'Testo importato inventato.' : '')
  })
})
