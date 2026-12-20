import type { Combat, PC, Weapon } from '../types.ts'
import type { AttackMomentChoice, AttackMomentContext, AttackMomentRequest, AttackMomentResult } from './attackMoments.ts'
import { markAdversaryStress } from './adversaryEffects.ts'
import { RANGES, TRAITS } from './constants.ts'
import { parseDice, rollDie, type Rng } from './dice.ts'
import { spendPcCosts } from './effects.ts'
import { t } from '../i18n/i18n.ts'

/**
 * Proprietà contestuali delle armi riconosciute dal titolo della caratteristica (manuale italiano e inglese),
 * mai dal nome dell'arma o da parole sparse nel testo. Le altre restano da risolvere al tavolo.
 */
export type WeaponProperty = 'massive' | 'powerful' | 'brutal' | 'recursive' | 'deadly' | 'versatile' | 'quick' | 'bouncing' | 'scary' | 'serrated' | 'tracer' | 'otherworldly' | 'painful' | 'invigorating' | 'lifesteal'
const PROPERTIES: Readonly<Record<string, WeaponProperty>> = {
  massiccio: 'massive', massiccia: 'massive', massive: 'massive',
  potente: 'powerful', powerful: 'powerful',
  brutale: 'brutal', brutal: 'brutal',
  ricorsivo: 'recursive', ricorsiva: 'recursive', recursive: 'recursive',
  letale: 'deadly', deadly: 'deadly',
  versatile: 'versatile',
  rapido: 'quick', rapida: 'quick', quick: 'quick',
  rimbalzo: 'bouncing', bouncing: 'bouncing',
  spaventoso: 'scary', spaventosa: 'scary', scary: 'scary',
  seghettato: 'serrated', seghettata: 'serrated', serrated: 'serrated',
  tracciante: 'tracer',
  ultraterreno: 'otherworldly', ultraterrena: 'otherworldly', otherworldly: 'otherworldly',
  doloroso: 'painful', dolorosa: 'painful', painful: 'painful',
  rinvigorente: 'invigorating', invigorating: 'invigorating',
  'risucchio vitale': 'lifesteal', lifestealing: 'lifesteal',
}
export const WEAPON_PROPERTY_NAMES: Record<WeaponProperty, string> = {
  massive: t('Massiccio'), powerful: t('Potente'), brutal: t('Brutale'), recursive: t('Ricorsivo'), deadly: t('Letale'), versatile: t('Versatile'), quick: t('Rapido'), bouncing: t('Rimbalzo'),
  scary: t('Spaventosa'), serrated: t('Seghettato'), tracer: t('Tracciante'), otherworldly: t('Ultraterreno'), painful: t('Doloroso'), invigorating: t('Rinvigorente'), lifesteal: t('Risucchio Vitale'),
}
const heading = (weapon: Pick<Weapon, 'feature'> | null | undefined) => weapon?.feature?.split(':', 1)[0].trim().toLocaleLowerCase() ?? ''
export function weaponProperty(weapon: Pick<Weapon, 'feature'> | null | undefined): WeaponProperty | undefined {
  const h = heading(weapon)
  return h && Object.hasOwn(PROPERTIES, h) ? PROPERTIES[h] : undefined
}
/** Stato mostrato vicino all'arma: automatica, statica (già nelle statistiche) o da risolvere al tavolo. */
export function weaponPropertyStatus(weapon: Pick<Weapon, 'feature'> | null | undefined, staticModifiers: boolean): { name: string; automated: boolean } | undefined {
  const raw = weapon?.feature?.split(':', 1)[0].trim()
  if (!raw || !weapon?.feature.includes(':')) return undefined
  const property = weaponProperty(weapon)
  return { name: property ? WEAPON_PROPERTY_NAMES[property] : raw, automated: !!property || staticModifiers }
}

/** Versatile: secondo profilo tratto, portata e danno, scelto prima del tiro. */
export function versatileProfile(weapon: Weapon | null | undefined): Pick<Weapon, 'trait' | 'range' | 'damage'> | undefined {
  if (weaponProperty(weapon) !== 'versatile') return undefined
  const tail = weapon!.feature.split(/[—–]|\s-\s/).slice(1).join(' ')
  const parts = tail.split(',').map((p) => p.replace(/[.]\s*$/, '').trim())
  if (parts.length < 3) return undefined
  const trait = TRAITS.find((t) => [t.name, t.nameEn].some((n) => n.toLocaleLowerCase() === parts[0].toLocaleLowerCase()))
  const range = RANGES.find((r) => [r.name, r.en].some((n) => n.toLocaleLowerCase() === parts[1].toLocaleLowerCase()))
  const damage = parts[2].replace(/\s/g, '')
  if (!trait || !range || !parseDice(damage)) return undefined
  return { trait: trait.nameEn, range: range.en as Weapon['range'], damage }
}

const weaponOf = (pc: PC, context: AttackMomentContext) => [pc.primaryWeapon, pc.secondaryWeapon].find((w) => !!w && !!context.weaponId && w.id === context.weaponId) ?? undefined
const diceSides = (expr: string) => parseDice(expr)?.dice.flatMap((d) => Math.abs(d.count) <= 200 ? Array.from({ length: Math.abs(d.count) }, () => d.count > 0 ? d.sides : -d.sides) : []) ?? []
const total = (rolls: number[], d: AttackMomentContext['damage']) => Math.max(0, rolls.reduce((a, b) => a + b, 0) + d.modifier + d.bonusFromCrit)
export const WEAPON_HIT_KINDS = ['weapon-massive', 'weapon-brutal', 'weapon-serrated', 'weapon-deadly', 'weapon-scary', 'weapon-otherworldly', 'weapon-painful', 'weapon-invigorating', 'weapon-lifesteal'] as const

/** Capacità della proprietà dell'arma usata nel tiro; Rapido e Rimbalzo passano dal percorso dei bersagli aggiuntivi. */
export function weaponHitChoices(pc: PC, context: AttackMomentContext): AttackMomentChoice[] {
  const weapon = weaponOf(pc, context), property = weaponProperty(weapon)
  if (!weapon || !property || context.roll.success === false || pc.id !== context.ownerId) return []
  const change = !context.committed, sides = diceSides(context.damage.expr), weaponSides = sides.slice(0, context.weaponDice)
  const out: AttackMomentChoice[] = []
  const name = `${WEAPON_PROPERTY_NAMES[property]} · ${weapon.name}`
  if (change && (property === 'massive' || property === 'powerful') && weaponSides.length && weaponSides[0] > 0) out.push({ id: 'weapon-massive', name, costs: {}, die: weaponSides[0], hint: t('Colpo riuscito: un dado di danno aggiuntivo, si scarta il risultato più basso fra i dadi dell’arma. Il massimo del critico resta invariato.') })
  if (change && (property === 'brutal' || property === 'recursive') && context.damage.rolls.slice(0, context.weaponDice).some((n, i) => n === weaponSides[i])) out.push({ id: 'weapon-brutal', name, costs: {}, hint: property === 'brutal' ? t('Un dado aggiuntivo per ogni risultato massimo dei dadi dell’arma; i dadi aggiunti non ne generano altri.') : t('Un dado aggiuntivo per ogni massimo; anche i dadi aggiunti che fanno il massimo ne generano un altro.') })
  if (change && (property === 'serrated' || property === 'tracer') && context.damage.rolls.slice(0, context.weaponDice).some((n) => n === 1)) out.push({ id: 'weapon-serrated', name, costs: {}, hint: t('Ogni 1 sui dadi dell’arma vale {property}.', { property: property === 'serrated' ? 8 : 6 }) })
  if (property === 'otherworldly' && !context.mixed) out.push({ id: 'weapon-otherworldly', name, costs: {}, hint: t('Scegli danni fisici o magici per questo colpo.') })
  if (property === 'deadly') out.push({ id: 'weapon-deadly', name, costs: {}, target: true, hint: t('Dopo danno Grave effettivo: il bersaglio segna 1 PF aggiuntivo, senza ripetere il danno ordinario.') })
  if (property === 'scary') out.push({ id: 'weapon-scary', name, costs: {}, target: true, hint: t('Il bersaglio del colpo riuscito segna 1 Stress.') })
  if (property === 'painful') out.push({ id: 'weapon-painful', name, costs: { stress: 1 }, hint: t('Obbligatorio a ogni attacco riuscito: chi attacca segna 1 Stress.') })
  if (property === 'invigorating') out.push({ id: 'weapon-invigorating', name, costs: {}, hint: t('Colpo riuscito: un d4; con 4 liberi 1 Stress.') })
  if (property === 'lifesteal') out.push({ id: 'weapon-lifesteal', name, costs: {}, hint: t('Colpo riuscito: un d6; con 6 curi 1 PF oppure liberi 1 Stress.') })
  if (property === 'quick') out.push({ id: 'weapon-quick', name, costs: { stress: 1 }, target: true, extraTargets: 1, hint: t('1 Stress: stesso tiro e stesso danno contro un’altra creatura entro portata.') })
  if (property === 'bouncing') out.push({ id: 'weapon-bouncing', name, costs: { stress: 1 }, target: true, extraTargets: 100, hint: t('1 Stress per ogni bersaglio aggiuntivo entro portata: stesso tiro e stesso danno.') })
  return out.filter((c) => !context.used.includes(c.id))
}

export function resolveWeaponHit(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest, rng: Rng): AttackMomentResult {
  const owner = pcs.find((p) => p.id === context.ownerId), choice = owner && weaponHitChoices(owner, context).find((c) => c.id === request.kind)
  if (!owner || !choice || !context.id || !request.confirmed) return { problem: t('Conferma il colpo riuscito con l’arma che possiede la proprietà.') }
  const eventId = `moment:${context.id}:${owner.id}:${request.kind}`
  if (combat?.resolvedEventIds?.includes(eventId)) return { problem: t('Proprietà già risolta per questo attacco.') }
  const weaponSides = diceSides(context.damage.expr).slice(0, context.weaponDice), rolls = [...context.damage.rolls]
  let paid = owner, nextCombat = combat, next: AttackMomentContext = context, note = ''
  const checkValues = (count: number, sides: number) => !request.values || request.values.length === count && request.values.every((v) => Number.isInteger(v) && v >= 1 && v <= sides)
  if (request.kind === 'weapon-massive') {
    const sides = choice.die!, weapon = rolls.slice(0, context.weaponDice)
    if (!checkValues(1, sides)) return { problem: t('Inserisci un solo d{sides} valido.', { sides }) }
    const extra = request.values?.[0] ?? rollDie(sides, rng), low = weapon.indexOf(Math.min(...weapon)), dropped = Math.min(rolls[low], extra)
    rolls[low] = Math.max(rolls[low], extra)
    next = { ...context, damage: { ...context.damage, rolls, total: total(rolls, context.damage) } }
    note = t('d{sides} aggiuntivo {extra}, scartato {dropped}', { sides, extra, dropped })
  } else if (request.kind === 'weapon-brutal') {
    const recursive = weaponProperty(weaponOf(owner, context)) === 'recursive', sides = weaponSides[0]
    let pending = rolls.slice(0, context.weaponDice).filter((n, i) => n === weaponSides[i]).length
    const added: number[] = [], given = request.values ? [...request.values] : undefined
    while (pending > 0 && added.length < 50) {
      pending--
      const value = given ? given.shift() : rollDie(sides, rng)
      if (value === undefined || !Number.isInteger(value) || value < 1 || value > sides) return { problem: t('Inserisci un d{sides} valido per ogni dado aggiuntivo, nell’ordine del tiro.', { sides }) }
      added.push(value)
      if (recursive && value === sides) pending++
    }
    if (given?.length) return { problem: t('Hai inserito più dadi di quelli generati dai massimi.') }
    const all = [...rolls, ...added]
    next = { ...context, damage: { ...context.damage, expr: `${context.damage.expr}+${added.length}d${sides}`, rolls: all, total: total(all, context.damage) } }
    note = t('{addedCount} dadi aggiuntivi [{v}]', { addedCount: added.length, v: added.join(', ') })
  } else if (request.kind === 'weapon-serrated') {
    const value = weaponProperty(weaponOf(owner, context)) === 'serrated' ? 8 : 6
    const changed = rolls.slice(0, context.weaponDice).flatMap((n, i) => n === 1 ? [i] : [])
    for (const i of changed) rolls[i] = value
    next = { ...context, damage: { ...context.damage, rolls, total: total(rolls, context.damage) } }
    note = t('{changedCount} risultati 1 valgono {value}', { changedCount: changed.length, value })
  } else if (request.kind === 'weapon-otherworldly') {
    if (request.damageType !== 'phy' && request.damageType !== 'mag') return { problem: t('Scegli danni fisici o magici.') }
    next = { ...context, damageType: request.damageType, magic: request.damageType === 'mag' }
    note = t('danni {damageType}', { damageType: request.damageType === 'mag' ? 'magici' : 'fisici' })
  } else if (request.kind === 'weapon-painful') {
    const payment = spendPcCosts(owner, choice.costs, 0)
    if (!payment.pc) return { problem: payment.problem }
    paid = payment.pc; note = t('1 Stress per il colpo riuscito')
  } else if (request.kind === 'weapon-invigorating' || request.kind === 'weapon-lifesteal') {
    const sides = request.kind === 'weapon-invigorating' ? 4 : 6
    if (!checkValues(1, sides)) return { problem: t('Inserisci un solo d{sides} valido.', { sides }) }
    if (request.kind === 'weapon-lifesteal' && request.heal !== 'hp' && request.heal !== 'stress') return { problem: t('Scegli se curare 1 PF o liberare 1 Stress con il 6.') }
    const die = request.values?.[0] ?? rollDie(sides, rng), success = die === sides
    if (success) paid = request.kind === 'weapon-invigorating' || request.heal === 'stress' ? { ...owner, stressMarked: Math.max(0, owner.stressMarked - 1) } : { ...owner, hpMarked: Math.max(0, owner.hpMarked - 1) }
    note = `d${sides} ${die}${success ? request.kind === 'weapon-invigorating' || request.heal === 'stress' ? t(', 1 Stress liberato') : t(', 1 PF curato') : t(', nessun effetto')}`
  } else {
    const targetId = context.targetId || request.primaryId, target = combat?.adversaries.find((a) => a.id === targetId)
    if (!combat || context.combatId !== combat.id || !target || target.defeated || (context.targetId && request.primaryId && context.targetId !== request.primaryId)) return { problem: t('Scegli il bersaglio originario ancora attivo nello scontro dell’attacco.') }
    let marked = target
    if (request.kind === 'weapon-deadly') {
      if (request.severeConfirmed !== true) return { problem: t('Conferma danno almeno Grave effettivamente inflitto, dopo resistenze ed effetti.') }
      marked = { ...target, hpMarked: Math.min(target.template.hp, target.hpMarked + 1), defeated: target.hpMarked + 1 >= target.template.hp }
      note = t('1 PF aggiuntivo, senza danno ordinario ripetuto')
    } else {
      marked = markAdversaryStress(target, 1)
      note = t('1 Stress al bersaglio')
    }
    nextCombat = { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? marked : a) }
    next = { ...context, targetId: target.id, committed: true }
  }
  if (nextCombat) nextCombat = { ...nextCombat, resolvedEventIds: [...(nextCombat.resolvedEventIds ?? []), eventId].slice(-200) }
  return { pcs: pcs.map((p) => p.id === paid.id ? paid : p), ...(nextCombat ? { combat: nextCombat } : {}), context: { ...next, used: [...context.used, request.kind], notes: [...(context.notes ?? []), `${choice.name}: ${note}`] }, note: `${owner.name}: ${choice.name} — ${note}` }
}
