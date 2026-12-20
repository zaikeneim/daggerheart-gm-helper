import { describe, expect, it } from 'vitest'
import { newPc } from '../store/core.ts'
import { changeArmor, equipWeapon } from './equipmentChanges.ts'
import { buildSheetFile, relinkPc } from './pcSheet.ts'
import type { Weapon } from '../types.ts'

const weapon = (id: string, burden: 1 | 2 = 1, category: 'primary' | 'secondary' = 'primary'): Weapon => ({ id, name: id, burden, category, source: 'custom', tier: 1, damage: 'd6', damageType: 'phy', trait: 'Strength', range: 'Melee', feature: '' })
describe('cambi di equipaggiamento senza perdite implicite', () => {
  it('zaino pieno: non equipaggia la due mani né perde la secondaria', () => {
    const pc = { ...newPc(), classId: 'ranger' as const, secondaryWeapon: weapon('secondaria', 1, 'secondary'), inventoryWeapons: [weapon('uno'), weapon('due')] }
    const before = structuredClone(pc)
    expect(equipWeapon(pc, 'primary', weapon('lunga', 2)).problem).toContain('Zaino pieno')
    expect(pc).toEqual(before)
  })

  it('scambio da zaino: evita il terzo posto ma conserva tutti gli oggetti', () => {
    const pc = { ...newPc(), classId: 'ranger' as const, primaryWeapon: weapon('attuale'), secondaryWeapon: weapon('scudo', 1, 'secondary'), inventoryWeapons: [weapon('lunga', 2), weapon('altra')] }
    expect(equipWeapon(pc, 'primary', pc.inventoryWeapons[0], 0).problem).toBeTruthy()
    const roomy = { ...pc, inventoryWeapons: [pc.inventoryWeapons[0]] }
    const result = equipWeapon(roomy, 'primary', roomy.inventoryWeapons[0], 0)
    expect(result.patch?.inventoryWeapons?.map((w) => w.id)).toEqual(['attuale', 'scudo'])
    expect(result.patch?.secondaryWeapon).toBeNull()
  })

  it('il Guerriero può mantenere la secondaria con una primaria a due mani', () => {
    const pc = { ...newPc(), secondaryWeapon: weapon('scudo', 1, 'secondary'), inventoryWeapons: [weapon('uno'), weapon('due')] }
    const result = equipWeapon(pc, 'primary', weapon('lunga', 2))
    expect(result.problem).toBeUndefined()
    expect(result.patch?.inventoryWeapons).toHaveLength(2)
    expect(result.patch).not.toHaveProperty('secondaryWeapon')
  })

  it('toglie e rimette un’armatura senza ripararla, anche dopo lo scambio', () => {
    const pc = { ...newPc(), armorMarked: 2 }
    const other = { ...pc.armor!, id: 'altra', name: 'Altra armatura' }
    const changed = { ...pc, ...changeArmor(pc, other) }
    expect(changed.armorMarked).toBe(0)
    expect(changed.storedArmors).toEqual([{ armor: pc.armor, marked: 2 }])
    const back = { ...changed, ...changeArmor(changed, pc.armor) }
    expect(back.armorMarked).toBe(2)
    expect(back.storedArmors?.[0].armor.id).toBe('altra')
    const stripped = { ...back, ...changeArmor(back, null) }
    expect(changeArmor(stripped, pc.armor).armorMarked).toBe(2)
  })

  it('export condivisibile: nessun testo importato nelle armature conservate; relink locale', () => {
    const armor = { ...newPc().armor!, id: 'imp-prova', source: 'import' as const, feature: 'TESTO_IMPORTATO_INVENTATO' }
    const pc = { ...newPc(), name: 'Prova', storedArmors: [{ armor, marked: 2 }] }
    const file = buildSheetFile([pc], { mode: 'shareable', clean: false, includeNotes: false })
    expect(file.pcs[0].storedArmors?.[0]).toMatchObject({ armor: { feature: '' }, marked: 2 })
    expect(file.stripped).toContain(armor.id)
    const linked = relinkPc(file.pcs[0], { armors: [armor], weapons: [], domainCards: [] }, new Set(file.stripped))
    expect(linked.pc.storedArmors?.[0].armor.feature).toBe(armor.feature)
  })
})
