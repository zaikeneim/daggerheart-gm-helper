import type { InventoryItem, PC, PcEffect, TraitKey, Weapon } from '../types.ts'
import { pcStats } from './equipment.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

export type TemporaryConsumable = 'traveler' | 'demiurge' | 'green-ooze' | 'vigilance' | 'berserker'
const PREFIX = 'consumable:temporary:'
const SOURCE = 'Scorta temporanea'
const IDENTITIES: Readonly<Record<string, TemporaryConsumable>> = {
  'pozione del viaggiatore': 'traveler', 'stride potion': 'traveler',
  'bevanda del demiurgo': 'demiurge', "demiurge's draught": 'demiurge',
  'olio di melma verde': 'green-ooze', 'green ooze oil': 'green-ooze',
  'pozione di circospezione': 'vigilance', 'potion of vigilance': 'vigilance',
  'intruglio del berserker': 'berserker', "berserker's brew": 'berserker',
}
const TRAITS: readonly TraitKey[] = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const identifier = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 160
const effectId = (kind: TemporaryConsumable, weaponId?: string) => `${PREFIX}${kind}${kind === 'green-ooze' ? `:${encodeURIComponent(weaponId!)}` : ''}`

/** Identità finite IT/EN: il testo importato non viene mai interpretato come regola. */
export function temporaryConsumable(item: Pick<InventoryItem, 'name' | 'kind'> | null | undefined): TemporaryConsumable | undefined {
  if (!object(item) || item.kind !== 'consumable' || typeof item.name !== 'string') return undefined
  const name = item.name.trim().toLocaleLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')
  return Object.hasOwn(IDENTITIES, name) ? IDENTITIES[name] : undefined
}

export interface TemporaryConsumableRequest { itemId: string; confirmed: boolean; weaponId?: string }
export type TemporaryConsumableResult = { pc: PC; note: string; problem?: never } | { problem: string; pc?: never; note?: never }

function validEffects(value: unknown): value is PcEffect[] {
  return Array.isArray(value) && value.every((effect) => {
    if (!object(effect) || typeof effect.id !== 'string' || !effect.id.trim() || effect.id.length > 2048 || typeof effect.name !== 'string' || typeof effect.source !== 'string' || typeof effect.expires !== 'string' || !Array.isArray(effect.conditions)) return false
    if (effect.modifiers === undefined) return true
    if (!object(effect.modifiers)) return false
    return Object.entries(effect.modifiers).every(([key, amount]) => key === 'traits'
      ? object(amount) && Object.entries(amount).every(([trait, n]) => TRAITS.includes(trait as TraitKey) && Number.isSafeInteger(n))
      : ['proficiency', 'evasion', 'armorScore', 'major', 'severe', 'attack', 'damage'].includes(key) && Number.isSafeInteger(amount))
  })
}

function equippedWeapon(pc: PC, id: string): Weapon | undefined {
  const matches = [pc.primaryWeapon, pc.secondaryWeapon].filter((weapon) => object(weapon) && weapon.id === id)
  return matches.length === 1 && !pc.beastform && typeof matches[0]!.name === 'string' ? matches[0]! : undefined
}

/** Consumo ed effetto costituiscono un solo risultato; un rifiuto conserva interamente la scheda. */
export function useTemporaryConsumable(pc: PC, request: TemporaryConsumableRequest): TemporaryConsumableResult {
  const fail = (problem: string): TemporaryConsumableResult => ({ problem })
  if (!object(pc) || !identifier(pc.id) || !object(request) || request.confirmed !== true || !identifier(request.itemId)) return fail(t('Conferma il personaggio e la scorta da utilizzare.'))
  if (!Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax || pc.dead || pc.unconscious) return fail(t('Il PG non è disponibile per utilizzare una scorta.'))
  const blocked = cursedActionProblem(pc)
  if (blocked) return fail(blocked)
  if (!Array.isArray(pc.items) || pc.items.some((item) => !object(item))) return fail(t('Inventario non valido: verifica la scheda.'))
  const matches = pc.items.filter((item) => item.id === request.itemId), item = matches[0]
  if (matches.length !== 1 || !item || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 5) return fail(t('Scorta mancante, duplicata o quantità non valida (1–5).'))
  const kind = temporaryConsumable(item)
  if (!kind) return fail(t('Questa scorta non ha un automatismo temporaneo riconosciuto.'))
  if (pc.effects !== undefined && !validEffects(pc.effects)) return fail(t('Effetti della scheda non validi: verifica prima di consumare la scorta.'))
  const effects = pc.effects ?? []
  if (kind === 'green-ooze') {
    if (!identifier(request.weaponId) || !equippedWeapon(pc, request.weaponId)) return fail(t('Melma Verde: scegli un’arma attualmente equipaggiata e disponibile.'))
  } else if (request.weaponId !== undefined) return fail(t('Questa scorta non richiede un’arma.'))
  const id = effectId(kind, request.weaponId)
  if (effects.some((effect) => effect.id === id)) return fail(t('Questo effetto della scorta è già attivo: risolvilo prima di applicarlo nuovamente.'))
  const effect: PcEffect = { id, name: item.name, source: SOURCE, expires: 'manual', conditions: [] }
  let benefit: string
  switch (kind) {
    case 'traveler': benefit = t('+1 al prossimo tiro Agilità'); break
    case 'demiurge': effect.modifiers = { proficiency: 1 }; benefit = t('+1 Competenza fino al prossimo attacco riuscito'); break
    case 'green-ooze': benefit = t('Melma Verde su {name}: prossimo attacco riuscito, +1d8 magico separato e Corroso (−2 alle soglie)', { name: equippedWeapon(pc, request.weaponId!)!.name }); break
    case 'vigilance': effect.modifiers = { evasion: 1 }; benefit = t('+1 Evasione finché non segni almeno un PF'); break
    case 'berserker': {
      if (!object(pc.traits) || TRAITS.some((trait) => !Number.isSafeInteger(pc.traits[trait]))) return fail(t('Tratti del PG non validi: verifica l’Istinto prima di utilizzare la scorta.'))
      let instinct: number
      try { instinct = pcStats(pc).traits.instinct } catch { return fail(t('Impossibile verificare l’Istinto effettivo del PG.')) }
      if (!Number.isSafeInteger(instinct)) return fail(t('Istinto effettivo non valido.'))
      const amount = Math.max(1, instinct)
      if (amount > 20) return fail(t('Bonus del Berserker non rappresentabile negli effetti salvati (massimo 20).'))
      effect.modifiers = { traits: { strength: amount, finesse: -amount, knowledge: -amount } }
      effect.expires = 'shortRest'
      benefit = t('Forza +{amount}, Astuzia e Conoscenza −{amount2}, fino a una mossa finale o al prossimo riposo', { amount, amount2: amount })
      break
    }
  }
  return {
    pc: { ...pc, items: pc.items.flatMap((entry) => entry.id !== item.id ? [entry] : entry.quantity > 1 ? [{ ...entry, quantity: entry.quantity - 1 }] : []), effects: [...effects, effect] },
    note: t('{name} usa {name2}: {benefit}.', { name: pc.name, name2: item.name, benefit }),
  }
}

/** Alias di comando puro: il prefisso "use" non indica un hook React. */
export const applyTemporaryConsumable = useTemporaryConsumable

function activeEffect(pc: PC, kind: TemporaryConsumable, weaponId?: string): PcEffect | undefined {
  if (!object(pc) || !Array.isArray(pc.effects)) return undefined
  const id = effectId(kind, weaponId)
  const matches = pc.effects.filter((effect) => object(effect) && effect.id === id && effect.source === SOURCE)
  return matches.length === 1 ? matches[0] : undefined
}

/** Applicare solo al tiro azione/reazione pertinente; il dado Aiuto non è un tiro Agilità. */
export function temporaryConsumableRollBonus(pc: PC, trait: TraitKey): number {
  return trait === 'agility' && activeEffect(pc, 'traveler') ? 1 : 0
}

export interface TemporaryWeaponBonus {
  effectId: string
  weaponId: string
  damageDice: '1d8'
  damageType: 'mag'
  condition: 'Corroso'
  thresholdPenalty: 2
}

/** Il d8 magico resta una componente separata: resistenze e danni dell'arma spettano al risolutore. */
export function temporaryConsumableWeaponBonus(pc: PC, weaponId: string): TemporaryWeaponBonus | undefined {
  if (!object(pc) || !identifier(weaponId) || !equippedWeapon(pc, weaponId)) return undefined
  const effect = activeEffect(pc, 'green-ooze', weaponId)
  return effect ? { effectId: effect.id, weaponId, damageDice: '1d8', damageType: 'mag', condition: 'Corroso', thresholdPenalty: 2 } : undefined
}

export type TemporaryConsumableEvent =
  | { kind: 'agilityRoll' }
  | { kind: 'successfulAttack'; weaponId?: string }
  | { kind: 'hpMarked'; amount: number }
  | { kind: 'deathMove' }
  | { kind: 'rest' }

/** Chiamare dopo aver conservato il beneficio del tiro/danno: gli eventi generici non lo anticipano. */
export function expireTemporaryConsumables(pc: PC, event: TemporaryConsumableEvent): PC {
  if (!object(pc) || !Array.isArray(pc.effects) || !object(event)) return pc
  const remove = new Set<string>()
  if (event.kind === 'agilityRoll') remove.add(effectId('traveler'))
  if (event.kind === 'successfulAttack') {
    remove.add(effectId('demiurge'))
    if (identifier(event.weaponId)) remove.add(effectId('green-ooze', event.weaponId))
  }
  if (event.kind === 'hpMarked' && Number.isSafeInteger(event.amount) && event.amount > 0) remove.add(effectId('vigilance'))
  if (event.kind === 'deathMove' || event.kind === 'rest') remove.add(effectId('berserker'))
  const effects = pc.effects.filter((effect) => !object(effect) || effect.source !== SOURCE || !remove.has(effect.id as string))
  return effects.length === pc.effects.length ? pc : { ...pc, effects }
}
