import type { Armor, PC, Weapon, WeaponCategory } from '../types.ts'
import { MAX_INVENTORY_WEAPONS } from './equipment.ts'
import { ignoresBurden } from './coreBonuses.ts'
import { t } from '../i18n/i18n.ts'

export type EquipmentChange = { patch: Partial<PC>; problem?: never } | { problem: string; patch?: never }

export function equipWeapon(pc: PC, category: WeaponCategory, weapon: Weapon, inventoryIndex?: number): EquipmentChange {
  const slot = category === 'primary' ? 'primaryWeapon' : 'secondaryWeapon'
  if (!ignoresBurden(pc) && category === 'secondary' && (pc.primaryWeapon?.burden ?? 0) + weapon.burden > 2) return { problem: t('Impugnatura incompatibile con la primaria.') }
  let inventoryWeapons = pc.inventoryWeapons.filter((_, i) => i !== inventoryIndex)
  if (pc[slot] && pc[slot]!.id !== weapon.id) inventoryWeapons = [...inventoryWeapons, pc[slot]!]
  const displaced = !ignoresBurden(pc) && category === 'primary' && weapon.burden === 2 ? pc.secondaryWeapon : null
  if (displaced) inventoryWeapons = [...inventoryWeapons, displaced]
  if (inventoryWeapons.length > MAX_INVENTORY_WEAPONS) return { problem: t('Zaino pieno: libera un posto prima dello scambio. Nessuna arma è stata rimossa.') }
  return { patch: { [slot]: weapon, inventoryWeapons, ...(displaced ? { secondaryWeapon: null } : {}) } }
}

/** Il deposito non è inventario trasportato. Nessuna riparazione implicita cambiando armatura. */
export function changeArmor(pc: PC, armor: Armor | null): Partial<PC> {
  const found = armor && pc.storedArmors?.find((s) => s.armor.id === armor.id)
  let storedArmors = (pc.storedArmors ?? []).filter((s) => s.armor.id !== armor?.id && s.armor.id !== pc.armor?.id)
  if (pc.armor && pc.armor.id !== armor?.id) storedArmors = [...storedArmors, { armor: pc.armor, marked: pc.armorMarked }]
  return { armor, armorMarked: armor?.id === pc.armor?.id ? pc.armorMarked : found?.marked ?? 0, storedArmors }
}
