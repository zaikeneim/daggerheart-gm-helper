import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import type { PC } from '../types.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamageRequest } from './incomingDamage.ts'

const hero = (feature: string, patch: Partial<PC> = {}): PC => ({ ...newPc(), id: 'armor-pc', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, armorMarked: 0, armor: { id: 'invented-armor', name: 'Armatura inventata', source: 'custom', tier: 1, baseMajor: 5, baseSevere: 10, baseScore: 4, feature }, ...patch })
const request = (patch: Partial<IncomingDamageRequest> = {}): IncomingDamageRequest => ({ id: 'armor-hit', pcId: 'armor-pc', amount: 20, damageType: 'phy', resistance: 'none', useArmor: true, direct: false, ...patch })

describe('proprietà esplicite delle armature nel danno guidato', () => {
  it.each([
    ['Fisico: proprietà inventata', 'mag', 3, 0],
    ['Physical: invented property', 'mag', 3, 0],
    ['Magico: proprietà inventata', 'phy', 3, 0],
    ['Magic: invented property', 'phy', 3, 0],
    ['Fisico: proprietà inventata', 'phy', 2, 1],
    ['Magico: proprietà inventata', 'mag', 2, 1],
    ['Rinforzata: proprietà inventata', 'phy', 1, 1],
    ['Fortified: invented property', 'mag', 1, 1],
    ['Rinforzato: proprietà diversa', 'phy', 2, 1],
    ['Reinforced: different property', 'phy', 2, 1],
    ['Ricordo di un metallo fisico: nessuna proprietà ufficiale', 'mag', 2, 1],
  ] as const)('%s contro %s: %s PF e %s caselle', (feature, damageType, hp, armor) => {
    const pc = hero(feature), before = structuredClone(pc)
    const result = resolveIncomingDamage([pc], null, request({ damageType }), () => 'effect')
    expect(result.problem).toBeUndefined()
    expect(result.pcs?.[0]).toMatchObject({ hpMarked: hp, armorMarked: armor })
    expect(pc).toEqual(before)
  })

  it('Rinforzata non riduce danno diretto, non usa caselle esaurite e non scende sotto zero', () => {
    const pc = hero('Rinforzata: proprietà inventata')
    expect(planIncomingDamage([pc], null, request({ direct: true })).plan).toMatchObject({ hp: 3, armor: 0 })
    expect(planIncomingDamage([{ ...pc, armorMarked: 4 }], null, request()).plan).toMatchObject({ hp: 3, armor: 0 })
    expect(planIncomingDamage([pc], null, request({ amount: 1 })).plan).toMatchObject({ hp: 0, armor: 1, result: { severity: 'none' } })
  })

  it('Rinforzata riduce anche Massiccio e ogni casella effettiva di Volontà di Ferro', () => {
    const pc = hero('Rinforzata: proprietà inventata', { classId: 'guardian', subclass: 'Valoroso' })
    const req = request({ amount: 22, massiveRule: true })
    expect(planIncomingDamage([pc], null, req).plan).toMatchObject({ hp: 2, armor: 1, result: { severity: 'major' } })
    const both = { ...req, protection: { iron: true, confirmed: true } }
    expect(planIncomingDamage([pc], null, both).plan).toMatchObject({ hp: 0, armor: 2, result: { severity: 'none' } })
    expect(planIncomingDamage([{ ...pc, armorMarked: 3 }], null, both).plan).toBeUndefined()
    expect(pc.armorMarked).toBe(0)
  })
})
