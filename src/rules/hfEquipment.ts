import type { Armor, PC, PcResource, Weapon } from '../types.ts'
import { MAX_HOPE } from './constants.ts'
import { companionHopeBonus } from './companion.ts'
import { parseDice, rollDie, withProficiency, type DamageRoll, type Rng } from './dice.ts'
import { pcStats } from './equipment.ts'
import { spendPcCosts } from './effects.ts'
import { cursedActionProblem } from './pcAction.ts'
import { SHINING_PENDING } from './armorCostEvents.ts'
import { t } from '../i18n/i18n.ts'

export type HfWeaponProperty = 'reloading' | 'aimed' | 'parry'
export type HfArmorProperty = 'lined' | 'mnemonic' | 'mending' | 'shining' | 'divine'
const SOURCE = 'Equipaggiamento Hope & Fear'
const PREFIX = 'hf-equipment:'
const WEAPONS: Readonly<Record<string, HfWeaponProperty>> = { ricarica: 'reloading', reloading: 'reloading', mirare: 'aimed', aimed: 'aimed', parata: 'parry', parry: 'parry' }
const ARMORS: Readonly<Record<string, HfArmorProperty>> = { foderata: 'lined', lined: 'lined', mnemoniche: 'mnemonic', mnemonic: 'mnemonic', rimarginante: 'mending', 'self-healing': 'mending', risplendente: 'shining', resplendent: 'shining', divina: 'divine', divine: 'divine' }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const identifier = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 160
const heading = (entry: unknown) => object(entry) && typeof entry.feature === 'string' ? entry.feature.split(':', 1)[0].trim().toLocaleLowerCase() : ''

export function hfWeaponProperty(weapon: Pick<Weapon, 'feature'> | null | undefined): HfWeaponProperty | undefined {
  const key = heading(weapon)
  return Object.hasOwn(WEAPONS, key) ? WEAPONS[key] : undefined
}
export function hfArmorProperty(armor: Pick<Armor, 'feature'> | null | undefined): HfArmorProperty | undefined {
  const key = heading(armor)
  return Object.hasOwn(ARMORS, key) ? ARMORS[key] : undefined
}

export interface HfEquipmentRequest { eventId: string; confirmed: boolean }
export interface HfWeaponRequest extends HfEquipmentRequest { weaponId: string }
export interface HfEquipmentResult {
  pc?: PC
  problem?: string
  note?: string
  disadvantage?: number
  die?: number
  reloadNeeded?: boolean
  damage?: DamageRoll
  parryRolls?: number[]
  discardedIndices?: number[]
  cancelDamage?: boolean
  freeRecall?: boolean
}

function resourcesProblem(pc: PC): string | undefined {
  if (pc.resources === undefined) return undefined
  if (!Array.isArray(pc.resources) || pc.resources.length > 100 || pc.resources.some((r) => !object(r) || typeof r.id !== 'string' || !r.id.trim() || r.id.length > 2048 || typeof r.name !== 'string' || typeof r.source !== 'string' || !Number.isSafeInteger(r.max) || r.max < 0 || !Number.isSafeInteger(r.current) || r.current < 0 || r.current > r.max || !['manual', 'scene', 'rest', 'longRest', 'session'].includes(r.refresh))) return t('Risorse del PG non valide.')
  return new Set(pc.resources.map((r) => r.id)).size === pc.resources.length ? undefined : t('Risorse duplicate: verifica la scheda.')
}
function stateProblem(pc: PC, request: HfEquipmentRequest, phase: string, active = true): string | undefined {
  if (!object(pc) || !identifier(pc.id) || !object(request) || request.confirmed !== true || !identifier(request.eventId)) return t('Conferma personaggio, evento e presupposti della proprietà.')
  const resources = resourcesProblem(pc)
  if (resources) return resources
  const ids = pc.equipmentEventIds
  if (ids !== undefined && (!Array.isArray(ids) || ids.length > 200 || ids.some((id) => typeof id !== 'string' || !id.trim() || id.length > 200) || new Set(ids).size !== ids.length)) return t('Ricevute dell’equipaggiamento non valide.')
  if (ids?.includes(`${phase}:${request.eventId}`)) return t('Proprietà già risolta per questo evento.')
  if (!active) return undefined
  if (!Number.isSafeInteger(pc.hpMax) || pc.hpMax < 1 || !Number.isSafeInteger(pc.hpMarked) || pc.hpMarked < 0 || pc.hpMarked >= pc.hpMax || pc.dead || pc.unconscious) return t('Il PG non è disponibile per questa azione.')
  return cursedActionProblem(pc) ?? undefined
}
function finish(pc: PC, request: HfEquipmentRequest, phase: string, result: Omit<HfEquipmentResult, 'pc' | 'problem'>): HfEquipmentResult {
  return { ...result, pc: { ...pc, equipmentEventIds: [...(pc.equipmentEventIds ?? []), `${phase}:${request.eventId}`].slice(-200) } }
}
function equipped(pc: PC, id: unknown): Weapon | undefined {
  if (!identifier(id) || pc.beastform) return undefined
  const matches = [pc.primaryWeapon, pc.secondaryWeapon].filter((weapon) => object(weapon) && weapon.id === id)
  return matches.length === 1 ? matches[0]! : undefined
}
const reloadId = (id: string) => `${PREFIX}reload:${encodeURIComponent(id)}`

function propertyResource(pc: PC, id: string, refresh: 'manual' | 'scene'): { resource?: PcResource; problem?: string } {
  const resource = pc.resources?.find((r) => r.id === id)
  if (resource && (resource.source !== SOURCE || resource.max !== 1 || ![0, 1].includes(resource.current) || resource.refresh !== refresh)) return { problem: t('Risorsa della proprietà incoerente: verifica la scheda.') }
  return { resource }
}
function writeResource(pc: PC, id: string, name: string, current: 0 | 1, refresh: 'manual' | 'scene'): HfEquipmentResult {
  const resources = pc.resources ?? []
  if (!resources.some((r) => r.id === id) && resources.length >= 100) return { problem: t('Non c’è spazio per conservare la risorsa dell’equipaggiamento.') }
  return { pc: { ...pc, resources: [...resources.filter((r) => r.id !== id), { id, name, source: SOURCE, max: 1, current, refresh }] } }
}

export function hfWeaponReloadStatus(pc: PC, weaponId: string): { needed?: boolean; problem?: string } {
  if (!object(pc)) return { problem: t('Personaggio non valido.') }
  const issue = resourcesProblem(pc), weapon = equipped(pc, weaponId)
  if (issue) return { problem: issue }
  if (!weapon) return { problem: t('Arma non più equipaggiata o non disponibile.') }
  if (hfWeaponProperty(weapon) !== 'reloading') return { needed: false }
  const status = propertyResource(pc, reloadId(weaponId), 'manual')
  return status.problem ? { problem: status.problem } : { needed: status.resource?.current === 1 }
}

export interface HfWeaponAttackRequest extends HfWeaponRequest { targetVeryClose?: boolean; allyInMelee?: boolean; ignoreAimed?: boolean }
/** Mirare aggiunge una fonte di svantaggio oppure paga uno Stress prima dei dadi. */
export function prepareHfWeaponAttack(pc: PC, request: HfWeaponAttackRequest): HfEquipmentResult {
  const issue = stateProblem(pc, request, 'attack'), weapon = object(pc) && object(request) ? equipped(pc, request.weaponId) : undefined
  if (issue || !weapon) return { problem: issue ?? t('Scegli un’arma equipaggiata e disponibile.') }
  const reload = hfWeaponReloadStatus(pc, request.weaponId)
  if (reload.problem || reload.needed) return { problem: reload.problem ?? t('L’arma richiede una ricarica prima del prossimo attacco.') }
  const aimed = hfWeaponProperty(weapon) === 'aimed'
  if (aimed && (typeof request.targetVeryClose !== 'boolean' || typeof request.allyInMelee !== 'boolean' || typeof request.ignoreAimed !== 'boolean')) return { problem: t('Mirare: conferma distanza, alleato in Mischia e scelta sullo Stress.') }
  const applies = aimed && (request.targetVeryClose || request.allyInMelee), ignore = applies && request.ignoreAimed === true
  const paid = spendPcCosts(pc, { stress: ignore ? 1 : 0 }, 0)
  if (!paid.pc) return { problem: paid.problem }
  return finish(paid.pc, request, 'attack', { disadvantage: applies && !ignore ? 1 : 0, note: `${pc.name}: ${weapon.name}, ${applies ? ignore ? t('Mirare: 1 Stress per ignorare lo svantaggio') : t('Mirare: svantaggio') : t('attacco preparato')}.` })
}

export interface HfReloadCheckRequest extends HfWeaponRequest { value?: number }
/** Verifica dopo ogni attacco, anche mancato. La ricarica rimane legata all’arma e non ai riposi. */
export function checkHfWeaponReload(pc: PC, request: HfReloadCheckRequest, rng: Rng = Math.random): HfEquipmentResult {
  const issue = stateProblem(pc, request, 'reload-check'), weapon = object(pc) && object(request) ? equipped(pc, request.weaponId) : undefined
  if (issue || !weapon || hfWeaponProperty(weapon) !== 'reloading') return { problem: issue ?? t('L’arma equipaggiata non ha Ricarica.') }
  const status = hfWeaponReloadStatus(pc, request.weaponId)
  if (status.problem || status.needed) return { problem: status.problem ?? t('L’arma deve essere ricaricata: non ripetere il controllo.') }
  if (!pc.resources?.some((r) => r.id === reloadId(request.weaponId)) && (pc.resources?.length ?? 0) >= 100) return { problem: t('Non c’è spazio per conservare la risorsa dell’equipaggiamento.') }
  if (request.value !== undefined && (!Number.isSafeInteger(request.value) || request.value < 1 || request.value > 6)) return { problem: t('Inserisci un d6 valido per Ricarica.') }
  let die: number
  try { die = request.value ?? rollDie(6, rng) } catch { return { problem: t('Dado Ricarica non disponibile.') } }
  if (!Number.isSafeInteger(die) || die < 1 || die > 6) return { problem: t('Dado Ricarica non valido.') }
  const next = writeResource(pc, reloadId(request.weaponId), t('Ricarica · {name}', { name: weapon.name }), die === 1 ? 1 : 0, 'manual')
  return next.pc ? finish(next.pc, request, 'reload-check', { die, reloadNeeded: die === 1, note: t('{name}: Ricarica d6 = {die}{die2}.', { name: pc.name, die, die2: die === 1 ? t(', ricarica necessaria prima di sparare ancora') : t(', arma pronta') }) }) : next
}

export function reloadHfWeapon(pc: PC, request: HfWeaponRequest): HfEquipmentResult {
  const issue = stateProblem(pc, request, 'reload'), weapon = object(pc) && object(request) ? equipped(pc, request.weaponId) : undefined
  if (issue || !weapon || hfWeaponProperty(weapon) !== 'reloading') return { problem: issue ?? t('L’arma equipaggiata non ha Ricarica.') }
  const status = hfWeaponReloadStatus(pc, request.weaponId)
  if (status.problem || !status.needed) return { problem: status.problem ?? t('Questa arma è già pronta: nessuna ricarica necessaria.') }
  if (!Array.isArray(pc.items) || pc.items.some((item) => !object(item))) return { problem: t('Inventario del PG non valido.') }
  const gloves = pc.items.some((item) => item.kind === 'item' && Number.isSafeInteger(item.quantity) && item.quantity > 0 && typeof item.name === 'string' && ['guanti dell’alacrità', "guanti dell'alacrità", 'gloves of alacrity'].includes(item.name.trim().toLocaleLowerCase()))
  const paid = spendPcCosts(pc, { stress: gloves ? 0 : 1 }, 0)
  if (!paid.pc) return { problem: paid.problem }
  const next = writeResource(paid.pc, reloadId(request.weaponId), t('Ricarica · {name}', { name: weapon.name }), 0, 'manual')
  return next.pc ? finish(next.pc, request, 'reload', { reloadNeeded: false, note: t('{name}: ricarica {name2}{gloves}.', { name: pc.name, name2: weapon.name, gloves: gloves ? t(' senza Stress (Guanti dell’Alacrità)') : t(', 1 Stress') }) }) : next
}

function sidesFor(expr: unknown): number[] | undefined {
  if (typeof expr !== 'string' || expr.length > 160) return undefined
  const parsed = parseDice(expr)
  if (!parsed || !Number.isSafeInteger(parsed.modifier) || parsed.dice.some((term) => !Number.isSafeInteger(term.count) || term.count < 1 || term.count > 100 || !Number.isSafeInteger(term.sides) || term.sides < 1 || term.sides > 1000)) return undefined
  const sides = parsed.dice.flatMap((term) => Array.from({ length: term.count }, () => term.sides))
  return sides.length <= 100 ? sides : undefined
}
export interface HfParryRequest extends HfWeaponRequest { damage: DamageRoll; values?: number[] }
/** Tutti i dadi avversari coincidenti vengono scartati; modificatore e bonus critico restano. */
export function resolveHfParry(pc: PC, request: HfParryRequest, rng: Rng = Math.random): HfEquipmentResult {
  const issue = stateProblem(pc, request, 'parry'), weapon = object(pc) && object(request) ? equipped(pc, request.weaponId) : undefined
  if (issue || !weapon || hfWeaponProperty(weapon) !== 'parry') return { problem: issue ?? t('Scegli un’arma equipaggiata con Parata.') }
  const damage = request.damage, enemySides = object(damage) ? sidesFor(damage.expr) : undefined
  if (!enemySides || !Array.isArray(damage.rolls) || damage.rolls.length !== enemySides.length || damage.rolls.some((value, i) => !Number.isSafeInteger(value) || value < 1 || value > enemySides[i]) || !Number.isSafeInteger(damage.modifier) || damage.modifier !== parseDice(damage.expr)!.modifier || !Number.isSafeInteger(damage.bonusFromCrit) || damage.bonusFromCrit < 0 || !Number.isSafeInteger(damage.total) || damage.total !== Math.max(0, damage.rolls.reduce((n, value) => n + value, 0) + damage.modifier + damage.bonusFromCrit)) return { problem: t('Dadi di danno dell’attaccante non validi.') }
  let proficiency: number
  try { proficiency = pcStats(pc).proficiency } catch { return { problem: t('Competenza del PG non verificabile.') } }
  if (!Number.isSafeInteger(proficiency) || proficiency < 1 || proficiency > 100 || typeof weapon.damage !== 'string') return { problem: t('Dadi dell’arma di Parata non validi.') }
  const ownSides = sidesFor(withProficiency(weapon.damage, proficiency))
  if (!ownSides?.length || request.values !== undefined && (!Array.isArray(request.values) || request.values.length !== ownSides.length || request.values.some((value, i) => !Number.isSafeInteger(value) || value < 1 || value > ownSides[i]))) return { problem: t('Inserisci tutti i dadi dell’arma di Parata con la Competenza effettiva.') }
  let parryRolls: number[]
  try { parryRolls = request.values ?? ownSides.map((sides) => rollDie(sides, rng)) } catch { return { problem: t('Dadi di Parata non disponibili.') } }
  if (parryRolls.some((value, i) => !Number.isSafeInteger(value) || value < 1 || value > ownSides[i])) return { problem: t('Dadi di Parata non validi.') }
  const matching = new Set(parryRolls), discardedIndices = damage.rolls.flatMap((value, i) => matching.has(value) ? [i] : [])
  const keptSides = enemySides.filter((_, i) => !discardedIndices.includes(i)), rolls = damage.rolls.filter((_, i) => !discardedIndices.includes(i))
  const expr = `${keptSides.map((sides) => `d${sides}`).join('+') || '0'}${damage.modifier >= 0 ? '+' : ''}${damage.modifier}`
  const next: DamageRoll = { ...damage, expr, rolls, total: Math.max(0, rolls.reduce((n, value) => n + value, 0) + damage.modifier + damage.bonusFromCrit) }
  return finish(pc, request, 'parry', { damage: next, parryRolls, discardedIndices, note: t('{name}: Parata [{v}], scartati {discardedIndicesCount} dadi avversari; danno {total}.', { name: pc.name, v: parryRolls.join(', '), discardedIndicesCount: discardedIndices.length, total: next.total }) })
}

export function hfArmorUseAvailable(pc: PC, kind: 'mnemonic' | 'shining'): boolean {
  if (!object(pc) || !['mnemonic', 'shining'].includes(kind) || hfArmorProperty(pc.armor) !== kind || resourcesProblem(pc)) return false
  const status = propertyResource(pc, `${PREFIX}${kind}`, 'scene')
  return !status.problem && (status.resource?.current ?? 1) > 0
}
export interface HfArmorRequest extends HfEquipmentRequest {
  kind: HfArmorProperty
  damageSeverity?: 'minor' | 'major' | 'severe' | 'massive'
  cardId?: string
  completedRest?: boolean
  hopeSpent?: number
  armorSlotsMarked?: number
}
/** I fatti dell’evento sono confermati dal chiamante; costi, recuperi e ricevuta vengono restituiti insieme. */
export function applyHfArmor(pc: PC, request: HfArmorRequest): HfEquipmentResult {
  const kind = object(request) ? request.kind : undefined
  const issue = stateProblem(pc, request, `armor-${kind}`, kind === 'lined' || kind === 'mnemonic')
  if (issue || !['lined', 'mnemonic', 'mending', 'shining', 'divine'].includes(kind!) || hfArmorProperty(pc.armor) !== kind) return { problem: issue ?? t('La proprietà non appartiene all’armatura attualmente equipaggiata.') }
  if (!Number.isSafeInteger(pc.armorMarked) || pc.armorMarked < 0 || pc.armorMarked > 12) return { problem: t('Caselle Armatura segnate non valide.') }
  let next = pc, cancelDamage = false, freeRecall = false, note: string
  if (kind === 'lined') {
    if (request.damageSeverity !== 'minor') return { problem: t('Foderata può annullare soltanto danno Minore.') }
    const paid = spendPcCosts(pc, { stress: 1 }, 0)
    if (!paid.pc) return { problem: paid.problem }
    next = paid.pc; cancelDamage = true; note = t('Foderata: 1 Stress, danno Minore annullato')
  } else if (kind === 'mnemonic') {
    if (!identifier(request.cardId) || !Array.isArray(pc.domainCards)) return { problem: t('Mnemoniche: scegli una carta dominio nella riserva.') }
    const cards = pc.domainCards.filter((card) => object(card) && card.id === request.cardId)
    if (cards.length !== 1 || cards[0].inLoadout || cards[0].permanentVault || !object(cards[0].card) || !Number.isSafeInteger(cards[0].card.recallCost) || cards[0].card.recallCost < 0) return { problem: t('Mnemoniche richiede una carta disponibile nella riserva.') }
    if (!hfArmorUseAvailable(pc, kind)) return { problem: t('Mnemoniche già utilizzata in questa scena o risorsa non valida.') }
    const used = writeResource(pc, `${PREFIX}${kind}`, t('Mnemoniche'), 0, 'scene')
    if (!used.pc) return used
    next = used.pc; freeRecall = true; note = t('Mnemoniche: richiamo senza Costo di Richiamo, uso della scena consumato')
  } else if (kind === 'mending') {
    if (request.completedRest !== true) return { problem: t('Rimarginante richiede un riposo completato.') }
    next = { ...pc, armorMarked: Math.max(0, pc.armorMarked - 1) }; note = t('Rimarginante: riparata una Casella Armatura al riposo')
  } else if (kind === 'shining') {
    if (!Number.isSafeInteger(request.hopeSpent) || request.hopeSpent! < 1 || pc.armorMarked < 1) return { problem: t('Risplendente: conferma Speranza effettivamente spesa e almeno una Casella Armatura segnata.') }
    if (!hfArmorUseAvailable(pc, kind)) return { problem: t('Risplendente già utilizzata in questa scena o risorsa non valida.') }
    const used = writeResource(pc, `${PREFIX}${kind}`, t('Risplendente'), 0, 'scene')
    if (!used.pc) return used
    next = { ...used.pc, armorMarked: pc.armorMarked - 1, resources: used.pc.resources?.filter((resource) => resource.id !== SHINING_PENDING) }; note = t('Risplendente: riparata una Casella Armatura dopo la spesa di Speranza')
  } else {
    if (!Number.isSafeInteger(request.armorSlotsMarked) || request.armorSlotsMarked! < 1 || request.armorSlotsMarked! > pc.armorMarked || !Number.isSafeInteger(pc.hope) || pc.hope < 0 || !Number.isSafeInteger(pc.scars) || pc.scars < 0) return { problem: t('Divina: conferma le Caselle Armatura effettivamente segnate e una riserva Speranza valida.') }
    const max = Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc)
    if (!Number.isSafeInteger(max) || pc.hope > max) return { problem: t('Riserva Speranza oltre il limite: verifica la scheda prima di applicare Divina.') }
    next = { ...pc, hope: Math.min(max, pc.hope + request.armorSlotsMarked!) }; note = t('Divina: {hope} Speranza guadagnata per le Caselle Armatura segnate', { hope: next.hope - pc.hope })
  }
  return finish(next, request, `armor-${kind}`, { cancelDamage, freeRecall, note: `${pc.name}: ${note}.` })
}
