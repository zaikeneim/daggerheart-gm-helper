import { CLASS_GUIDES, START_ITEMS, START_POTIONS, type ClassGuide, type GuideArmor, type GuideWeapon } from '../data/classGuides.ts'
import { uid } from '../store/useStore.ts'
import { t } from '../i18n/i18n.ts'
import { EN } from '../i18n/en.ts'
import type { Armor, BuiltinClassId, ClassId, InventoryItem, LootEntry, PC, Weapon, WeaponCategory } from '../types.ts'
import { changeArmor, equipWeapon } from './equipmentChanges.ts'

/**
 * Guida di classe applicata a un personaggio: tratti consigliati, armi e armatura, inventario iniziale.
 * Armi, armatura e pozione si prendono dal manuale importato (per nome, poi per statistiche: così vale anche
 * il manuale inglese); senza manuale restano i soli numeri della guida. Funzione pura: restituisce la modifica.
 */

export interface GuideLibrary {
  weapons: Weapon[]
  armors: Armor[]
  loot: LootEntry[]
}

export interface GuideChoices {
  traits: boolean
  equipment: boolean
  inventory: boolean
  /** Indice in START_POTIONS */
  potion: number
  /** Indice negli oggetti di classe */
  classItem: number
}

export interface GuideStep {
  label: string
  /** Dal manuale importato, dai numeri della guida, oppure già presente sulla scheda */
  source: 'manual' | 'guide' | 'kept'
}

export interface GuidePlan {
  patch: Partial<PC>
  steps: GuideStep[]
  problem?: string
}

/** Nome dell'armatura segnaposto dei PG nuovi (`starterArmor`): la guida la sostituisce senza metterla in deposito */
export const STARTER_ARMOR_NAME = t('Armatura iniziale')
/** Il segnaposto dei PG nuovi, creato con l'app in italiano o in inglese */
const isStarterArmorName = (name: string) => name === 'Armatura iniziale' || name === EN['Armatura iniziale']

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
const same = (a: string, b: string) => fold(a) === fold(b)

/** Le classi della casa non hanno una guida ufficiale */
export function classGuide(classId: ClassId): ClassGuide | null {
  return Object.hasOwn(CLASS_GUIDES, classId) ? CLASS_GUIDES[classId as BuiltinClassId] : null
}

/** Scelte iniziali: tutto, con la pozione e l'oggetto di classe che la scheda ha già (riaprire la guida non ne aggiunge altri) */
export function guideDefaults(pc: PC): GuideChoices {
  const has = (names: string[]) => pc.items.some((i) => names.some((n) => same(i.name, n)))
  const classItems = classGuide(pc.classId)?.classItems ?? []
  return { traits: true, equipment: true, inventory: true, potion: Math.max(0, START_POTIONS.findIndex(has)), classItem: Math.max(0, classItems.findIndex((n) => has([n]))) }
}

function resolveWeapon(lib: Weapon[], g: GuideWeapon, category: WeaponCategory, makeId: (prefix: string) => string): { weapon: Weapon; fromManual: boolean } {
  const official = lib.filter((w) => w.tier === 1 && w.category === category && !w.frame)
  const found =
    official.find((w) => same(w.name, g.name)) ??
    official.find((w) => w.trait.toLowerCase() === g.trait.toLowerCase() && w.range === g.range && w.damage.replace(/\s+/g, '') === g.damage && w.damageType === g.damageType && w.burden === g.burden)
  if (found) return { weapon: { ...found, id: makeId('wpn') }, fromManual: true }
  return { weapon: { id: makeId('wpn'), name: g.name, category, tier: 1, trait: g.trait, range: g.range, damage: g.damage, damageType: g.damageType, burden: g.burden, feature: g.feature ?? '', source: 'custom' }, fromManual: false }
}

function resolveArmor(lib: Armor[], g: GuideArmor, makeId: (prefix: string) => string): { armor: Armor; fromManual: boolean } {
  const official = lib.filter((a) => a.tier === 1 && !a.frame)
  const found = official.find((a) => same(a.name, g.name)) ?? official.find((a) => a.baseMajor === g.baseMajor && a.baseSevere === g.baseSevere && a.baseScore === g.baseScore)
  if (found) return { armor: { ...found, id: makeId('armor') }, fromManual: true }
  return { armor: { id: makeId('armor'), name: g.name, tier: 1, baseMajor: g.baseMajor, baseSevere: g.baseSevere, baseScore: g.baseScore, feature: g.feature ?? '', source: 'custom' }, fromManual: false }
}

const PATCH_KEYS = ['traits', 'primaryWeapon', 'secondaryWeapon', 'inventoryWeapons', 'armor', 'armorMarked', 'storedArmors', 'items', 'gold'] as const

export function planClassGuide(pc: PC, lib: GuideLibrary, choices: GuideChoices, makeId: (prefix: string) => string = uid): GuidePlan {
  const guide = classGuide(pc.classId)
  if (!guide) return { patch: {}, steps: [], problem: t('Questa classe non ha una guida ufficiale.') }
  const steps: GuideStep[] = []
  const via = (fromManual: boolean): GuideStep['source'] => (fromManual ? 'manual' : 'guide')
  let next = pc

  if (choices.traits) {
    const already = (Object.keys(guide.traits) as (keyof typeof guide.traits)[]).every((k) => pc.traits[k] === guide.traits[k])
    if (!already) next = { ...next, traits: { ...guide.traits } }
    steps.push({ label: already ? t('Tratti consigliati: già assegnati') : t('Tratti consigliati'), source: already ? 'kept' : 'guide' })
  }

  if (choices.equipment) {
    for (const [category, g] of [['primary', guide.primary], ['secondary', guide.secondary]] as const) {
      if (!g) continue
      const { weapon, fromManual } = resolveWeapon(lib.weapons, g, category, makeId)
      const held = category === 'primary' ? next.primaryWeapon : next.secondaryWeapon
      if (held && same(held.name, weapon.name)) {
        steps.push({ label: t('{name}: già impugnata', { name: weapon.name }), source: 'kept' })
        continue
      }
      const result = equipWeapon(next, category, weapon)
      if (result.problem) return { patch: {}, steps: [], problem: `${weapon.name}: ${result.problem}` }
      next = { ...next, ...result.patch }
      steps.push({ label: `${category === 'primary' ? t('Arma primaria') : t('Arma secondaria')}: ${weapon.name}`, source: via(fromManual) })
    }
    const { armor, fromManual } = resolveArmor(lib.armors, guide.armor, makeId)
    if (next.armor && same(next.armor.name, armor.name)) steps.push({ label: t('{name}: già indossata', { name: armor.name }), source: 'kept' })
    else {
      const placeholder = !next.armor || (next.armor.source === 'custom' && isStarterArmorName(next.armor.name))
      next = { ...next, ...(placeholder ? { armor, armorMarked: 0 } : changeArmor(next, armor)) }
      steps.push({ label: t('Armatura: {name}', { name: armor.name }), source: via(fromManual) })
    }
  }

  if (choices.inventory) {
    const potionNames = START_POTIONS[choices.potion] ?? START_POTIONS[0]
    const potion = lib.loot.find((l) => potionNames.some((n) => same(l.name, n)))
    const wanted: { item: Omit<InventoryItem, 'id'>; fromManual: boolean }[] = [
      ...START_ITEMS.map((name) => ({ item: { kind: 'item' as const, name, text: '', quantity: 1 }, fromManual: false })),
      { item: { kind: 'consumable' as const, name: potion?.name ?? potionNames[0], text: potion?.text ?? '', quantity: 1 }, fromManual: !!potion },
      { item: { kind: 'item' as const, name: guide.classItems[choices.classItem] ?? guide.classItems[0], text: t('Oggetto di classe'), quantity: 1 }, fromManual: false },
    ]
    let items = next.items
    for (const { item, fromManual } of wanted) {
      if (items.some((i) => same(i.name, item.name))) steps.push({ label: t('{name}: già nell’inventario', { name: item.name }), source: 'kept' })
      else {
        items = [...items, { ...item, id: makeId('item') }]
        steps.push({ label: item.name, source: via(fromManual) })
      }
    }
    next = { ...next, items }
    const { handfuls, bags, chests, coins = 0 } = next.gold
    if (handfuls + bags + chests + coins === 0) {
      next = { ...next, gold: { ...next.gold, handfuls: 1 } }
      steps.push({ label: t('Una manciata d’oro'), source: 'guide' })
    }
  }

  const patch: Partial<PC> = {}
  for (const key of PATCH_KEYS) if (next[key] !== pc[key]) Object.assign(patch, { [key]: next[key] })
  return { patch, steps }
}
