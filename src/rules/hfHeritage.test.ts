import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC, PcAncestry } from '../types.ts'
import { corePower } from './corePowers.ts'
import { applyDowntimeMoves } from './downtime.ts'
import { applyPcEvent } from './effects.ts'
import { pcStats } from './equipment.ts'
import { resolveIncomingDamage } from './incomingDamage.ts'
import { emberBlazeDamage, endEyeOfStorm, fireproof, newFamilyExperience, nimbleFingers, spendNewFamily } from './hfHeritage.ts'
import { hfHopeFeatureOwners, hfOutcomeTracks, resolveHfHopeFeature } from './hfHopeFeatures.ts'
import type { DualityResult } from './dice.ts'

/** Personaggi, armi ed Esperienze inventati; solo nomi di origini e comunità. */
const standard = (name: string): PcAncestry => ({ mode: 'standard', ancestries: [name], firstFrom: name, secondFrom: name, features: [], notes: '' } as unknown as PcAncestry)
const hero = (id: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id, name: id, coreRules: 'manual', level: 3, hope: 4, stressMax: 6, stressMarked: 2, hpMax: 6, hpMarked: 0, effects: [], resources: [], ...patch })
const blade = { id: 'blade', name: 'Lama inventata', category: 'primary' as const, tier: 1 as const, trait: 'Strength', range: 'Melee' as const, damage: 'd8', damageType: 'phy' as const, burden: 1 as const, feature: '', source: 'custom' as const }
const withAncestry = (id: string, ancestry: PcAncestry, patch: Partial<PC> = {}) => hero(id, { ancestry: ancestry.ancestries[0], heritage: { ancestry, community: { mode: 'standard', basis: '' } } as unknown as PC['heritage'], ...patch })
const withCommunity = (id: string, community: string, patch: Partial<PC> = {}) => hero(id, { community, ...patch })

describe('origini: privilegi superiori e inferiori', () => {
  it('Ignifugo e Dita Agili sono i privilegi superiori, anche in un’origine mista o nella maschera del Mutaforma', () => {
    expect(fireproof(withAncestry('a', standard('Stirpe della Brace')))).toBe(true)
    expect(nimbleFingers(withAncestry('a', standard('Gnomo')))).toBe(true)
    const mixed = { ...standard('Gnomo'), mode: 'mixed', ancestries: ['Gnomo', 'Stirpe della Brace'], secondFrom: 'Stirpe della Brace', featureIndices: [1, 0] } as PcAncestry
    // Passo Sfuggente dallo Gnomo e Ignifugo dalla Brace: niente Dita Agili
    expect(fireproof(withAncestry('m', mixed))).toBe(true); expect(nimbleFingers(withAncestry('m', mixed))).toBe(false)
    const twoUpper: PcAncestry = { ...mixed, featureIndices: [0, 0] }
    expect(nimbleFingers(withAncestry('m', twoUpper)) && fireproof(withAncestry('m', twoUpper))).toBe(true)
    expect(fireproof(withAncestry('s', standard('Stirpe della Brace'), { hf: { transformation: 'shapeshifter', shapeshifter: { ancestry: 'Stirpe della Brace', feature: 1 } } as PC['hf'] }))).toBe(false)
  })
  it('Ignifugo annulla il danno da fiamme confermato, non gli altri danni', () => {
    const pc = withAncestry('a', standard('Stirpe della Brace')), base = { id: 'hit', pcId: 'a', amount: 12, damageType: 'mag' as const, resistance: 'none' as const, useArmor: false, direct: false }
    const burnt = resolveIncomingDamage([pc], null, { ...base, flame: true }, () => 'id')
    expect(burnt.hp).toBe(0); expect(burnt.note).toContain('Ignifugo')
    expect(resolveIncomingDamage([pc], null, base, () => 'id').hp).toBe(2)
    expect(resolveIncomingDamage([hero('x')], null, { ...base, pcId: 'x', flame: true }, () => 'id').hp).toBe(2)
  })
  it('Avvampare: 1 Stress, +1d6 solo con l’arma primaria e fino a fine scena', () => {
    const pc = withAncestry('a', standard('Stirpe della Brace'), { primaryWeapon: blade }), done = corePower([pc], 'a', { powerId: 'hf-ember-blaze', confirmed: true })
    expect(done.problem).toBeUndefined(); expect(done.pcs?.[0].stressMarked).toBe(3)
    expect(emberBlazeDamage(done.pcs![0], 'blade')).toBe('1d6'); expect(emberBlazeDamage(done.pcs![0], 'altra')).toBe('')
    expect(emberBlazeDamage(applyPcEvent(done.pcs![0], 'scene'), 'blade')).toBe('')
    expect(corePower([{ ...pc, primaryWeapon: null }], 'a', { powerId: 'hf-ember-blaze', confirmed: true }).problem).toBeTruthy()
  })
  it('Occhio del Ciclone: 2 Speranze, +1 Evasione a un solo destinatario; nuovo uso o danno Grave lo terminano', () => {
    const owner = withAncestry('o', standard('Stirpe del Cielo')), ally = hero('a'), base = pcStats(ally).evasion
    const first = corePower([owner, ally], 'o', { powerId: 'hf-sky-eye', confirmed: true, targets: ['a'] })
    expect(first.pcs?.[0].hope).toBe(2); expect(pcStats(first.pcs![1]).evasion).toBe(base + 1)
    const moved = corePower(first.pcs!, 'o', { powerId: 'hf-sky-eye', confirmed: true, targets: ['o'] })
    expect(pcStats(moved.pcs![1]).evasion).toBe(base)
    expect(pcStats(endEyeOfStorm(moved.pcs!, 'o')[0]).evasion).toBe(pcStats(owner).evasion)
  })
})

describe('comunità', () => {
  it('Espressione Coraggiosa: 1 Speranza al posto dello Stress appena segnato, una volta per sessione', () => {
    const pc = withCommunity('a', 'Marziale'), done = corePower([pc], 'a', { powerId: 'hf-brave-expression', confirmed: true })
    expect(done.pcs?.[0]).toMatchObject({ hope: 3, stressMarked: 1 })
    expect(corePower(done.pcs!, 'a', { powerId: 'hf-brave-expression', confirmed: true }).problem).toContain('esauriti')
    expect(corePower([applyPcEvent(done.pcs![0], 'session')], 'a', { powerId: 'hf-brave-expression', confirmed: true }).problem).toBeUndefined()
    expect(corePower([withCommunity('b', 'Rustica')], 'b', { powerId: 'hf-brave-expression', confirmed: true }).problem).toBeTruthy()
  })
  it('Oasi: un d4 ripetuto per fonte Desertica nel riposo breve, tenendo il più alto', () => {
    const source = withCommunity('d', 'Desertica'), ally = hero('a', { hpMarked: 5 })
    const done = applyDowntimeMoves([source, ally], ['d', 'a'], { a: [{ key: 'wounds', tableValue: 1, oasis: { sourceId: 'd', value: 3 } }] }, 'short')
    // tier 2 al livello 3: 3 + 2 = 5 PF
    expect(done.problem).toBeUndefined(); expect(done.pcs?.find((p) => p.id === 'a')?.hpMarked).toBe(0)
    expect(done.notes.join(' ')).toContain('Oasi')
    expect(applyDowntimeMoves([source, ally], ['d', 'a'], { a: [{ key: 'wounds', oasis: { sourceId: 'd' } }, { key: 'stress', oasis: { sourceId: 'd' } }] }, 'short').problem).toContain('un solo')
    expect(applyDowntimeMoves([source, ally], ['d', 'a'], { a: [{ key: 'wounds', oasis: { sourceId: 'd' } }] }, 'long').problem).toBeTruthy()
    expect(applyDowntimeMoves([hero('x'), ally], ['x', 'a'], { a: [{ key: 'wounds', oasis: { sourceId: 'x' } }] }, 'short').problem).toBeTruthy()
  })
  it('Nuova Famiglia: l’Esperienza di un alleato, una volta per riposo', () => {
    const pc = withCommunity('e', 'Esule'), ally = hero('a', { experiences: [{ name: 'Marinaio inventato', bonus: 2 }] })
    expect(newFamilyExperience(pc, [pc, ally], 'a', 0)).toEqual({ name: 'Marinaio inventato', bonus: 2 })
    expect(newFamilyExperience(pc, [pc, ally], 'e', 0)).toBeUndefined()
    const used = spendNewFamily(pc)
    expect(newFamilyExperience(used, [used, ally], 'a', 0)).toBeUndefined()
    expect(newFamilyExperience(applyPcEvent(used, 'shortRest'), [used, ally], 'a', 0)).toBeDefined()
  })
})

describe('Dita Agili', () => {
  const roll = (hope: number, fear: number): DualityResult => ({ hope, fear, total: hope + fear + 1, modifier: 1, extra: 0, advantageDice: [], advantageApplied: 0, withHope: hope > fear, crit: hope === fear, success: hope + fear + 1 >= 12, difficulty: 12 } as DualityResult)
  it('ritira solo il dado Speranza di un tiro di Astuzia per 2 Speranze, anche se il tiro era riuscito', () => {
    const gnome = withAncestry('g', standard('Gnomo'), { hope: 4 }), after = { ...gnome, hope: 5 }
    const ctx = { id: 'r', actorId: 'g', rollStamp: 1, roll: roll(9, 4), reaction: false, applied: true, outcomeBefore: hfOutcomeTracks(gnome), outcomeAfter: hfOutcomeTracks(after), fearGained: 0, trait: 'finesse' as const }
    expect(hfHopeFeatureOwners([after], 'g', false, ctx.roll, 'finesse').map((o) => o.kind)).toEqual(['nimble-fingers'])
    expect(hfHopeFeatureOwners([after], 'g', false, ctx.roll, 'agility')).toEqual([])
    const done = resolveHfHopeFeature([after], [after], ctx, { ownerId: 'g', kind: 'nimble-fingers', confirmed: true, rangeConfirmed: true, table: { hope: 2 } })
    expect(done.problem).toBeUndefined()
    expect(done.roll).toMatchObject({ hope: 2, fear: 4, total: 7, success: false, withHope: false })
    // 5 − 1 revocata − 2 di Dita Agili; il fallimento con Paura dà 1 Paura al GM
    expect(done.pcs?.[0].hope).toBe(2); expect(done.fearDelta).toBe(1)
  })
})
