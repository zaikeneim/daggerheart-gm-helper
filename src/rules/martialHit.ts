import type { Combat, MartialStanceId, PC, TraitKey } from '../types.ts'
import type { AttackMomentChoice, AttackMomentContext, AttackMomentRequest, AttackMomentResult } from './attackMoments.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { tierOfLevel, TRAIT_NAME } from './constants.ts'
import { parseDice, rollDie, type Rng } from './dice.ts'
import { pcStats } from './equipment.ts'
import { hfOf, isMartialArtist, MAX_FOCUS, STANCE_BY_ID } from './hopeFear.ts'
import { spendPcCosts } from './effects.ts'
import { t } from '../i18n/i18n.ts'

/** Posa conosciuta, attiva e del rango raggiunto: vale prima del tiro (Affinata, Isolante). */
export function martialStanceActive(pc: PC, stance: MartialStanceId): boolean {
  const h = hfOf(pc)
  return !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax && isMartialArtist(pc) && h.activeStance === stance && h.stances.includes(stance) && STANCE_BY_ID[stance].tier <= tierOfLevel(pc.level)
}
const diceSides = (expr: string) => parseDice(expr)?.dice.flatMap((d) => Math.abs(d.count) <= 200 ? Array.from({ length: Math.abs(d.count) }, () => d.count > 0 ? d.sides : -d.sides) : []) ?? []
const TRAIT_KEYS: TraitKey[] = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge']
export const MARTIAL_DAMAGE_STANCES = ['stance-favored', 'stance-aggressive', 'stance-otherworldly', 'stance-grappling', 'stance-exacting'] as const

/** La posa deve essere già attiva al tiro, non acquisita retroattivamente. */
function stanceAtHit(pc: PC, context: AttackMomentContext, stance: MartialStanceId): boolean {
  const h = hfOf(pc)
  return pc.id === context.ownerId && !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax && isMartialArtist(pc)
    && context.martialStance === stance && h.activeStance === stance && h.stances.includes(stance) && STANCE_BY_ID[stance].tier <= tierOfLevel(pc.level)
}

export function martialHitChoices(pc: PC, context: AttackMomentContext): AttackMomentChoice[] {
  if (context.roll.success === false) return []
  const out: AttackMomentChoice[] = []
  if (stanceAtHit(pc, context, 'invigorating')) out.push({ id: 'stance-invigorating', name: t('Posa Rinvigorente · d4 Focus'), costs: {}, hint: t('Dopo il colpo riuscito, un solo d4: con 4 recuperi 1 Focus, al massimo 6. Non ritira attacco o danni. Risolvi prima di cambiare posa o scena.') })
  if (stanceAtHit(pc, context, 'scary')) out.push({ id: 'stance-scary', name: t('Posa Spaventosa · Stress'), costs: {}, target: true, hint: t('Il bersaglio del colpo riuscito segna 1 Stress forzato, senza riapplicare il danno ordinario. Risolvi gli altri modificatori prima di questa conseguenza e prima di cambiare posa o scena.') })
  const change = !context.committed, weaponSides = parseDice(context.damage.expr)?.dice[0]?.sides
  if (change && stanceAtHit(pc, context, 'favored')) out.push({ id: 'stance-favored', name: t('Posa Favorita · tratto ai danni'), costs: {}, hint: t('Aggiunge ai danni il valore di un tratto a scelta, come bonus fisso: non raddoppia con il critico.') })
  if (change && stanceAtHit(pc, context, 'aggressive') && context.weaponDice > 0 && weaponSides && weaponSides > 0) out.push({ id: 'stance-aggressive', name: t('Posa Aggressiva · dado in più'), costs: {}, die: weaponSides, hint: t('Un dado di danno aggiuntivo dell’arma; si scarta il risultato più basso fra i dadi dell’attacco. Il massimo del critico resta invariato.') })
  if (change && stanceAtHit(pc, context, 'exacting') && context.damage.rolls.some((n) => n === 1)) out.push({ id: 'stance-exacting', name: t('Posa Stringente · 1 al massimo'), costs: {}, hint: t('Ogni 1 scelto su un dado di danno vale il risultato più alto del dado. Senza scelta: tutti gli 1.') })
  if (stanceAtHit(pc, context, 'otherworldly') && !context.mixed) out.push({ id: 'stance-otherworldly', name: t('Posa Ultraterrena · tipo di danno'), costs: {}, hint: t('Scegli se il colpo infligge danni fisici o magici, prima di resistenze e armature.') })
  if (stanceAtHit(pc, context, 'grappling') && context.meleeWeapon) out.push({ id: 'stance-grappling', name: t('Posa Uncinante · 1 Focus o 1 Stress'), costs: { stress: 1 }, target: true, hint: t('Colpo in Mischia: Immobilizza temporaneamente il bersaglio oppure gettalo fino a distanza Ravvicinata (posizione confermata al tavolo).') })
  if (stanceAtHit(pc, context, 'quick')) out.push({ id: 'stance-quick', name: t('Posa Rapida · 1 Focus o 1 Stress'), costs: { stress: 1 }, target: true, extraTargets: 1, hint: t('Un’altra creatura entro la portata dell’attacco: stesso tiro confrontato con la sua Difficoltà, stesso danno.') })
  if (stanceAtHit(pc, context, 'crushing')) out.push({ id: 'stance-crushing', name: t('Posa Devastante · 1 Speranza'), costs: { hope: 1 }, target: true, hint: t('Dopo danno almeno Grave effettivamente inflitto: 1 Speranza per un solo PF aggiuntivo al bersaglio originario. Conferma la gravità dopo resistenze ed effetti. Non ripete il danno ordinario; risolvi prima di cambiare posa o scena.') })
  return out.filter((c) => !context.used.includes(c.id))
}

/** Solo conseguenze del colpo: nessun secondo tiro azione o premio ordinario. */
export function resolveMartialHit(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest, rng: Rng): AttackMomentResult {
  const owner = pcs.find((p) => p.id === context.ownerId), choice = owner && martialHitChoices(owner, context).find((c) => c.id === request.kind)
  if (!owner || !choice || !context.id || !request.confirmed || (context.roll.success === undefined && !context.roll.crit && !request.hitConfirmed)) return { problem: t('Conferma il colpo riuscito con la posa già attiva e ancora disponibile.') }
  if (context.combatId && context.combatId !== combat?.id) return { problem: t('Lo scontro dell’attacco non è più attivo.') }
  const eventId = `moment:${context.id}:${owner.id}:${request.kind}`
  if (combat?.resolvedEventIds?.includes(eventId)) return { problem: t('La posa è già stata risolta per questo attacco.') }
  let paid = owner, nextCombat = combat, note: string, next: AttackMomentContext = context
  const rolls = [...context.damage.rolls]
  if (request.kind === 'stance-favored') {
    const trait = request.trait, value = trait && TRAIT_KEYS.includes(trait) ? pcStats(owner).traits[trait] : undefined
    if (!trait || !Number.isSafeInteger(value) || value! < 1) return { problem: t('Scegli un tratto con valore positivo per la Posa Favorita.') }
    next = { ...context, damage: { ...context.damage, expr: `${context.damage.expr}+${value}`, modifier: context.damage.modifier + value! } }
    note = t('+{value} ai danni ({TRAIT_NAME})', { value, TRAIT_NAME: TRAIT_NAME[trait] })
  } else if (request.kind === 'stance-aggressive') {
    const sides = choice.die!, weapon = rolls.slice(0, context.weaponDice)
    if (request.values && (request.values.length !== 1 || !Number.isInteger(request.values[0]) || request.values[0] < 1 || request.values[0] > sides)) return { problem: t('Inserisci un solo d{sides} valido per la Posa Aggressiva.', { sides }) }
    if (!weapon.length || weapon.some((n) => !Number.isInteger(n) || n < 1 || n > sides)) return { problem: t('I dadi dell’arma non sono ricostruibili: risolvi al tavolo.') }
    const extra = request.values?.[0] ?? rollDie(sides, rng), low = weapon.indexOf(Math.min(...weapon)), dropped = Math.min(rolls[low], extra)
    rolls[low] = Math.max(rolls[low], extra)
    next = { ...context, damage: { ...context.damage, rolls } }
    note = t('d{sides} aggiuntivo {extra}, scartato {dropped}', { sides, extra, dropped })
  } else if (request.kind === 'stance-exacting') {
    const sides = diceSides(context.damage.expr)
    if (sides.length !== rolls.length) return { problem: t('I dadi del danno non sono ricostruibili: risolvi al tavolo.') }
    const indices = request.indices?.length ? request.indices : rolls.flatMap((n, i) => n === 1 && sides[i] > 0 ? [i] : [])
    if (!indices.length || new Set(indices).size !== indices.length || indices.some((i) => !Number.isInteger(i) || rolls[i] !== 1 || !(sides[i] > 0))) return { problem: t('Scegli soltanto dadi di danno con risultato 1.') }
    for (const i of indices) rolls[i] = sides[i]
    next = { ...context, damage: { ...context.damage, rolls } }
    note = t('{indicesCount} risultati 1 contati come massimo del dado', { indicesCount: indices.length })
  } else if (request.kind === 'stance-otherworldly') {
    if (request.damageType !== 'phy' && request.damageType !== 'mag') return { problem: t('Scegli danni fisici o magici.') }
    next = { ...context, damageType: request.damageType, magic: request.damageType === 'mag' }
    note = t('danni {damageType}', { damageType: request.damageType === 'mag' ? 'magici' : 'fisici' })
  } else if (request.kind === 'stance-invigorating') {
    const focus = hfOf(owner).focus
    if (!Number.isSafeInteger(focus) || focus < 0 || focus > MAX_FOCUS) return { problem: t('Riserva Focus non valida: verifica la scheda prima del d4.') }
    if (request.values && (request.values.length !== 1 || !Number.isInteger(request.values[0]) || request.values[0] < 1 || request.values[0] > 4)) return { problem: t('Inserisci un solo d4 valido per Rinvigorente.') }
    const die = request.values?.[0] ?? rollDie(4, rng), next = Math.min(MAX_FOCUS, focus + Number(die === 4))
    paid = { ...owner, hf: { ...owner.hf, focus: next } }
    note = t('d4 {die}, Focus {focus} → {next}', { die, focus, next })
  } else {
    const targetId = context.targetId || request.primaryId, target = combat?.adversaries.find((a) => a.id === targetId)
    if (!combat || context.combatId !== combat.id || !target || target.defeated || (context.targetId && request.primaryId && context.targetId !== request.primaryId)) return { problem: t('Scegli il bersaglio originario ancora attivo nello scontro dell’attacco.') }
    if (![target.stressMarked, target.template.stress, target.hpMarked, target.template.hp].every((n) => Number.isSafeInteger(n) && n >= 0) || target.stressMarked > target.template.stress || target.hpMarked >= target.template.hp) return { problem: t('Caselle del bersaglio non valide: nessuna conseguenza applicata.') }
    let marked = target
    if (request.kind === 'stance-grappling') {
      if (request.grapple !== 'restrained' && request.grapple !== 'thrown') return { problem: t('Scegli se Immobilizzare o gettare il bersaglio.') }
      const focus = hfOf(owner).focus
      if (request.comboFocus) {
        if (!Number.isSafeInteger(focus) || focus < 1) return { problem: t('Serve 1 Focus per la Posa Uncinante.') }
        paid = { ...owner, hf: { ...owner.hf, focus: focus - 1 } }
      } else {
        const payment = spendPcCosts(owner, choice.costs, 0)
        if (!payment.pc) return { problem: payment.problem }
        paid = payment.pc
      }
      if (request.grapple === 'restrained') marked = withAdversaryEffect(target, { id: `stance:grappling:${encodeURIComponent(owner.id)}:${encodeURIComponent(context.id)}`, name: t('Immobilizzato · Posa Uncinante'), source: owner.name, conditions: ['restrained'] })
      note = `${request.comboFocus ? t('1 Focus') : t('1 Stress')}; ${request.grapple === 'restrained' ? t('bersaglio Immobilizzato temporaneamente') : t('bersaglio gettato fino a Ravvicinata: posizione confermata al tavolo')}`
    } else if (request.kind === 'stance-crushing') {
      if (request.severeConfirmed !== true || !Number.isSafeInteger(context.damage.total) || context.damage.total <= 0) return { problem: t('Conferma danno almeno Grave effettivamente inflitto, dopo resistenze ed effetti.') }
      const payment = spendPcCosts(owner, choice.costs, 0)
      if (!payment.pc) return { problem: payment.problem }
      paid = payment.pc
      marked = { ...target, hpMarked: target.hpMarked + 1, defeated: target.hpMarked + 1 >= target.template.hp }
      note = t('1 PF aggiuntivo, senza danno ordinario ripetuto')
    } else {
      marked = markAdversaryStress(target, 1)
      note = t('1 Stress forzato{hpMarked}; nessun danno ordinario ripetuto', { hpMarked: marked.hpMarked > target.hpMarked ? t(', 1 PF da traboccamento') : '' })
    }
    nextCombat = { ...combat, adversaries: combat.adversaries.map((a) => a.id === target.id ? marked : a) }
  }
  if (nextCombat) nextCombat = { ...nextCombat, resolvedEventIds: [...(nextCombat.resolvedEventIds ?? []), eventId].slice(-200) }
  const damageOnly = request.kind === 'stance-favored' || request.kind === 'stance-aggressive' || request.kind === 'stance-exacting' || request.kind === 'stance-otherworldly'
  return { pcs: pcs.map((p) => p.id === paid.id ? paid : p), ...(nextCombat ? { combat: nextCombat } : {}), context: { ...next, targetId: request.kind !== 'stance-invigorating' && !damageOnly ? context.targetId || request.primaryId : context.targetId, used: [...context.used, request.kind], committed: context.committed || (request.kind !== 'stance-invigorating' && !damageOnly), notes: [...(context.notes ?? []), `${choice.name}: ${note}`] }, note: t('{name}: {name2} — {note}; nessun nuovo evento di tiro', { name: owner.name, name2: choice.name, note }) }
}
