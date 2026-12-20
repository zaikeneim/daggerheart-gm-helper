import { describe, expect, it } from 'vitest'
import { parseTieredEquipment } from './parseTieredEquipment.ts'

// Testo inventato, nel formato delle tabelle per rango dei modelli di campagna (tab = cambio di font)
const WEAPONS = [
  '\tThe following primary weapon options are also available in this campaign.',
  '\tName Trait Range Damage Burden Feature',
  '\tGleaming',
  'Censer',
  '\tPresence Close \tTier 1: \td6+1 mag',
  '\tTier 2: \td6+4 mag',
  '\tTier 3: \td6+7 mag',
  '\tTier 4: \td6+10 mag',
  'One-Handed \tSmoky: \tWhen you hit, the target',
  'can’t see beyond Very Close range.',
  '\tBone Flail \tStrength Melee \tTier 1: \td10+2 phy',
  '\tTier 2: \td10+5 phy',
  '\tTier 3: \td10+8 phy',
  '\tTier 4: \td10+11 phy',
  'Two-Handed —',
  '\tsECOndARY WEAPOns',
  '\tThe following secondary weapon options are also available in this campaign.',
  '\tName Trait Range Damage Burden Feature',
  '\tRope Hook \tFinesse Very Close \tTier 1: \td4 phy',
  '\tTier 2: \td4+2 phy',
  '\tTier 3: \td4+4 phy',
  '\tTier 4: \td4+6 phy',
  'One-Handed \tGrappling: \tPull the target one range closer.',
  '\t98 \tChapter 4: The Salt Marches',
  '\tBone Flail',
].join('\n')

const ARMOR = [
  'ARMOR',
  '\tThe following armor options are also available in this campaign.',
  '\tName Base Thresholds Base Score Feature',
  '\tAshwood',
  'Armor',
  'Tier 1: \t4/9',
  '\tTier 2: \t6/14',
  '\tTier 3: \t8/20',
  '\tTier 4: \t10/28',
  '\tTier 1: \t3',
  '\tTier 2: \t4',
  '\tTier 3: \t5',
  '\tTier 4: \t6',
  '\tKindling: \tWhen you mark an Armor Slot, gain',
  'a Hope.',
  '\tTransformations',
  'Some later text of the chapter.',
  '\tChapter 4: The Salt Marches \t99',
].join('\n')

describe('equipaggiamento per rango dei modelli di campagna', () => {
  const { weapons, armors } = parseTieredEquipment([
    { page: 98, text: WEAPONS },
    { page: 99, text: ARMOR },
    { page: 100, text: 'A page with a weapon table but no campaign options\nKatana Agility Melee d10+3 phy Two-Handed' },
  ])

  it('una voce per rango, con tratto, portata, danno, impugnatura e caratteristica', () => {
    expect(weapons).toHaveLength(12)
    const censer = weapons.filter((w) => w.name === 'Gleaming Censer')
    expect(censer.map((w) => [w.tier, w.damage])).toEqual([
      [1, 'd6+1'],
      [2, 'd6+4'],
      [3, 'd6+7'],
      [4, 'd6+10'],
    ])
    expect(censer[2]).toMatchObject({
      id: 'imp-weapon-the-salt-marches-gleaming-censer-t3',
      category: 'primary',
      trait: 'Presence',
      range: 'Close',
      damageType: 'mag',
      burden: 1,
      feature: 'Smoky: When you hit, the target can’t see beyond Very Close range.',
      source: 'import',
      frame: 'The Salt Marches',
    })
    expect(weapons.find((w) => w.name === 'Bone Flail')).toMatchObject({ burden: 2, feature: '', damage: 'd10+2' })
    expect(weapons.find((w) => w.name === 'Rope Hook')).toMatchObject({ category: 'secondary', range: 'Very Close', feature: 'Grappling: Pull the target one range closer.' })
  })

  it('armature: soglie e punteggio per rango; la tabella finisce al titolo successivo', () => {
    expect(armors.map((a) => [a.tier, a.baseMajor, a.baseSevere, a.baseScore])).toEqual([
      [1, 4, 9, 3],
      [2, 6, 14, 4],
      [3, 8, 20, 5],
      [4, 10, 28, 6],
    ])
    expect(armors[0]).toMatchObject({ name: 'Ashwood Armor', feature: 'Kindling: When you mark an Armor Slot, gain a Hope.', frame: 'The Salt Marches' })
  })
})
