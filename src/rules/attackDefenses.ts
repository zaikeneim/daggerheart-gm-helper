import type { Campaign } from '../types.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import type { AdversaryInstance, Combat, PC } from '../types.ts'
import { classStage } from './classState.ts'
import { subclassOf } from './classAccess.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { rollD20, rollDie, rollDamage, type D20Result, type DamageRoll, type Rng } from './dice.ts'
import { activeCoreCard, coreMasteryActive } from './coreCardRules.ts'
import { hfWeaponProperty, resolveHfParry } from './hfEquipment.ts'
import { resolveDamage } from './damage.ts'
import { effectiveThresholds } from './hopeFear.ts'
import { hfOf, hopeFearStage, isMartialArtist } from './hopeFear.ts'
import { tierOfLevel } from './constants.ts'
import { cursedActionProblem } from './pcAction.ts'
import { spendHfCosts, type HfCosts } from './hopeFearCosts.ts'
import { withAdversaryEffect } from './adversaryEffects.ts'
import { attackEvasion } from './attackDefenseMath.ts'
import { painfulStress, timeslowingAvailable } from './armorProperties.ts'
import { applyShadowBlight } from './shadowBlight.ts'
import { applyUmbraHatred } from './umbraHatred.ts'
import { dreadStateActive, dreadStateTokens, reduceLiminalAttack } from './dreadStates.ts'
import { rollAdversaryAttackDamage } from './dreadAttack.ts'
import { hasBeastFeature } from './beastformFeatures.ts'
import { summonAttackTargets } from './summonTargets.ts'
import { t } from '../i18n/i18n.ts'

export type AttackDefenseKind = 'nature-shield' | 'vendetta' | 'water-guard' | 'wizard-attack' | 'wizard-damage' | 'martial-guard' | 'vigilant' | 'timeslowing' | 'liminal-veil' | 'beast-elusive' | 'core-incoming' | 'core-bone' | 'core-riposte' | 'hf-parry'
export interface AttackDefenseContext {
  id: string; combatId: string; enemyId: string; roll: D20Result
  targets: { id: string; name: string; evasion: number; hit: boolean }[]
  damage?: DamageRoll; damageNotes?: string[]; damageExpr: string; damageInst: AdversaryInstance
  /** Parata modifica soltanto i dadi del danno destinato al suo possessore. */
  damageByTarget?: Record<string, DamageRoll>
  forcedMisses?: string[]
  /** Attacco in Massa: ciascun gregario conserva il proprio danno e le proprie fonti. */
  groupDamage?: { instance: AdversaryInstance; amount: number }[]
  advantage: -1 | 0 | 1; attackSides: 12 | 20; attackDice?: string
  focusDefenses?: Record<string, boolean>; companionEngagedTargets?: string[]
  scorpionDefenses?: Record<string, boolean>
  shieldBonuses?: Record<string, number>; meleeTargets: string[]; appliedIds: string[]
  /** Penalità al tiro solo contro il destinatario che ha speso gettoni di Velo. */
  attackPenalties?: Record<string, number>
  shadowBlight?: boolean
  umbraTouched?: boolean
}
export interface AttackDefenseChoice { ownerId: string; kind: AttackDefenseKind; name: string; costs: HfCosts; hint: string }
export function availableAttackDefenses(pcs: PC[], context: AttackDefenseContext): AttackDefenseChoice[] {
  const choices: AttackDefenseChoice[] = []
  for (const p of pcs.filter((pc) => !pc.dead && !pc.unconscious && pc.hpMarked < pc.hpMax && !cursedActionProblem(pc))) {
    const hit = context.targets.some((t) => t.id === p.id && t.hit && !context.appliedIds.includes(t.id))
    const add = (kind: AttackDefenseKind, name: string, costs: HfCosts, hint: string) => choices.push({ ownerId: p.id, kind, name, costs, hint })
    if (hit && !context.meleeTargets.includes(p.id) && activeCoreCard(p, 'iSeeItComing')) add('core-incoming', t('In Arrivo'), { stress: 1 }, t('1 Stress: un d4 di Evasione solo contro questo attacco da oltre Mischia.'))
    const bone = activeCoreCard(p, 'boneTouched')
    if (hit && bone && !bone.exhausted && coreMasteryActive(p, 'Bone') && (p.resources?.find((r) => r.id === 'core:bone-touched:cancel')?.current ?? 1) > 0) add('core-bone', t('Padronanza delle Ossa'), { hope: 3 }, t('3 Speranze: questo attacco fallisce contro di te, una volta per riposo.'))
    if (context.targets.some((t) => t.id === p.id && !t.hit) && !context.appliedIds.includes(p.id) && context.meleeTargets.includes(p.id) && activeCoreCard(p, 'rapidRiposte') && (p.primaryWeapon || p.secondaryWeapon)) add('core-riposte', t('Botta e Risposta'), { stress: 1 }, t('Attacco in Mischia fallito: 1 Stress, infliggi il danno di una tua arma all’attaccante.'))
    if (hit && context.damage && [p.primaryWeapon, p.secondaryWeapon].some((w) => hfWeaponProperty(w) === 'parry')) add('hf-parry', t('Parata'), {}, t('Tira i dadi dell’arma: scarta dal solo danno che ricevi i dadi avversari con risultati coincidenti. Risolvi prima gli eventuali rilanci condivisi.'))
    if (hit && hasBeastFeature(p, 'elusive')) add('beast-elusive', t('Preda Sfuggente'), { stress: 1 }, t('1 Stress: aggiungi un d4 all’Evasione soltanto contro questo attacco. Il critico naturale resta.'))
    if (hit && dreadStateActive(p, 'dread-liminal-veil') && dreadStateTokens(p, 'dread-liminal-veil') > 0) add('liminal-veil', t('Velo Liminale'), {}, t('Spendi fino a {dreadStateTokens} gettoni: −1 al risultato contro di te per gettone. Gli altri bersagli e il dado naturale restano invariati.', { dreadStateTokens: dreadStateTokens(p, 'dread-liminal-veil') }))
    if (hit && isMartialArtist(p)) {
      if (hopeFearStage(p, 'brawler') !== 'foundation') add('martial-guard', t('Guardia Alta'), { focus: 1 }, t('Evasione +{tierOfLevel} contro questo attacco, pagando 1 Focus; non modifica la scheda permanente.', { tierOfLevel: tierOfLevel(p.level) }))
      if (tierOfLevel(p.level) >= 3 && hfOf(p).activeStance === 'vigilant' && hfOf(p).stances.includes('vigilant')) add('vigilant', t('Posa Vigilante'), { stress: 1 }, t('Un d6 all’Evasione del solo attacco corrente: 1 Stress, posa attiva e conosciuta.'))
    }
    if (hit && timeslowingAvailable(p, pcStats(p).armorScore)) add('timeslowing', t('Fermatempo ({name})', { name: p.armor!.name }), { armor: 1 }, t('Segna una Casella Armatura e tira un d4: bonus all’Evasione solo contro questo attacco{part}.', { part: painfulStress(p, 1) ? t(', più 1 Stress') : '' }))
    if (hit && subclassOf(p, 'sorcerer') === 'Potere Elementale' && classStage(p, 'sorcerer') !== 'foundation') add('nature-shield', t('Scudo della Natura'), { stress: 1 }, t('D6 all’Evasione contro questo attacco, non alla scheda permanente.'))
    if (hit && context.meleeTargets.includes(p.id) && subclassOf(p, 'guardian') === 'Vendicatore') add('vendetta', t('Vendetta'), { stress: 2 }, t('Il colpo in Mischia è riuscito: l’attaccante segna 1 PF, anche se l’armatura impedirà i tuoi PF.'))
    if (hit && subclassOf(p, 'druid') === 'Custode degli Elementi' && classStage(p, 'druid') === 'mastery' && p.classState?.channel?.element === 'water') add('water-guard', t('Dominio di Acqua'), { stress: 1 }, t('L’attaccante diventa temporaneamente Vulnerabile, con una fonte separata.'))
    if (p.classId === 'wizard' && context.appliedIds.length === 0 && !Object.keys(context.damageByTarget ?? {}).length) {
      add('wizard-attack', t('Non Questa Volta · attacco'), { hope: 3 }, t('Conferma l’avversario entro distanza Lontana: si ripete il tiro attacco, non una nuova attivazione.'))
      if (context.damage) add('wizard-damage', t('Non Questa Volta · danni'), { hope: 3 }, t('Ripete il danno condiviso prima di applicarlo a qualsiasi bersaglio.'))
    }
  }
  return choices
}
export interface AttackDefenseRequest { ownerId: string; kind: AttackDefenseKind; confirmed: boolean; value?: number; tableAttack?: number[]; weaponId?: string }
export interface AttackDefenseResult { pcs?: PC[]; combat?: Combat; context?: AttackDefenseContext; note?: string; problem?: string }

/** Le reazioni non emettono un tiro azione. Costo e conseguenza composti prima della scrittura. */
export function resolveAttackDefense(pcs: PC[], combat: Combat, context: AttackDefenseContext, request: AttackDefenseRequest, rng: Rng = Math.random, campaign?: Campaign): AttackDefenseResult {
  const choice = availableAttackDefenses(pcs, context).find((c) => c.ownerId === request.ownerId && c.kind === request.kind)
  const owner = pcs.find((p) => p.id === request.ownerId), enemy = combat.adversaries.find((a) => a.id === context.enemyId && !a.defeated)
  if (!context.id || context.combatId !== combat.id || !choice || !owner || !enemy) return { problem: t('Reazione non disponibile per questo attacco o personaggio.') }
  if (!request.confirmed) return { problem: t('Conferma il colpo e i presupposti narrativi, compresa la portata.') }
  const eventId = `defense:${context.id}:${owner.id}:${request.kind}`
  if (combat.resolvedEventIds?.includes(eventId)) return { problem: t('Questa reazione è già stata risolta su questo attacco.') }
  const constructs = summonAttackTargets(pcs).filter((s) => s.kind === 'construct')
  if (context.targets.some((t) => !pcs.some((p) => p.id === t.id) && !constructs.some((s) => s.id === t.id))) return { problem: t('Un bersaglio non è più disponibile.') }
  if ((request.kind === 'nature-shield' || request.kind === 'vigilant') && request.value !== undefined && (!Number.isInteger(request.value) || request.value < 1 || request.value > 6)) return { problem: t('Inserisci un d6 valido prima di pagare Stress.') }
  if (request.kind === 'timeslowing' && request.value !== undefined && (!Number.isInteger(request.value) || request.value < 1 || request.value > 4)) return { problem: t('Inserisci un d4 valido prima di segnare la Casella Armatura.') }
  if (request.kind === 'beast-elusive' && request.value !== undefined && (!Number.isInteger(request.value) || request.value < 1 || request.value > 4)) return { problem: t('Preda Sfuggente richiede un d4 valido.') }
  if (request.kind === 'core-incoming' && request.value !== undefined && (!Number.isInteger(request.value) || request.value < 1 || request.value > 4)) return { problem: t('In Arrivo richiede un d4 valido.') }
  if (request.kind === 'core-riposte' && request.value !== undefined && (!Number.isSafeInteger(request.value) || request.value < 0 || request.value > 100000)) return { problem: t('Danno dell’arma non valido.') }
  if (request.kind === 'core-bone' && !owner.resources?.some((r) => r.id === 'core:bone-touched:cancel') && (owner.resources?.length ?? 0) >= 100) return { problem: t('Serve spazio nelle risorse per conservare l’utilizzo della Padronanza.') }
  if (request.kind === 'liminal-veil' && (!Number.isSafeInteger(request.value) || request.value! < 1 || request.value! > dreadStateTokens(owner, 'dread-liminal-veil'))) return { problem: t('Scegli un numero intero di gettoni di Velo disponibili.') }
  if (request.kind === 'wizard-attack' && request.tableAttack && (request.tableAttack.length !== (context.advantage === 0 ? 1 : 2) || request.tableAttack.some((n) => !Number.isInteger(n) || n < 1 || n > context.attackSides))) return { problem: t('Inserisci tutti i dadi attacco validi per il rilancio.') }
  const payment = spendHfCosts(owner, choice.costs, pcStats(owner).armorScore)
  if (!payment.pc) return { problem: payment.problem }
  const scars = prepareFuryBonus(payment.pc, campaign, !!owner.hf?.wolfForm && payment.pc.stressMarked > owner.stressMarked && payment.pc.stressMarked >= payment.pc.stressMax)
  if (scars.problem) return { problem: scars.problem }
  let paid = payment.pc, next = { ...context }, nextCombat = combat
  const notes: string[] = []
  if (paid.stressMarked > owner.stressMarked && paid.stressMarked >= paid.stressMax && paid.hf?.wolfForm) {
    const fury = rollFuryDamage(paid, scars.bonus, rng)
    paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
    notes.push(fury.note)
  }
  let nextPcs = pcs.map((p) => p.id === paid.id ? paid : p)
  if (request.kind === 'core-incoming') {
    const value = request.value ?? rollDie(4, rng)
    next.shieldBonuses = { ...context.shieldBonuses, [owner.id]: (context.shieldBonuses?.[owner.id] ?? 0) + value }
    notes.push(t('+{value} Evasione soltanto contro questo attacco', { value }))
  }
  if (request.kind === 'core-bone') {
    const id = 'core:bone-touched:cancel'
    paid = { ...paid, resources: [...(paid.resources ?? []).filter((r) => r.id !== id), { id, name: t('Padronanza delle Ossa'), source: 'Carta dominio', max: 1, current: 0, refresh: 'rest' }] }
    nextPcs = nextPcs.map((p) => p.id === paid.id ? paid : p)
    next.forcedMisses = [...(context.forcedMisses ?? []), owner.id]
    notes.push(t('attacco annullato soltanto contro il possessore'))
  }
  if (request.kind === 'hf-parry') {
    const weapon = [paid.primaryWeapon, paid.secondaryWeapon].find((w) => w && hfWeaponProperty(w) === 'parry' && (!request.weaponId || w.id === request.weaponId))
    if (!weapon || !context.damage) return { problem: t('Arma con Parata o dadi di danno non disponibili.') }
    const parry = resolveHfParry(paid, { weaponId: weapon.id, eventId: context.id, confirmed: true, damage: context.damage, values: request.tableAttack }, rng)
    if (!parry.pc || !parry.damage) return { problem: parry.problem }
    nextPcs = nextPcs.map((p) => p.id === paid.id ? parry.pc! : p)
    next.damageByTarget = { ...context.damageByTarget, [owner.id]: parry.damage }
    notes.push(parry.note!)
  }
  if (request.kind === 'core-riposte') {
    const weapon = [paid.primaryWeapon, paid.secondaryWeapon].find((w) => w && (!request.weaponId || w.id === request.weaponId))
    if (!weapon) return { problem: t('Scegli un’arma attualmente impugnata.') }
    const rolled = request.value === undefined ? rollDamage(weaponAttack(paid, weapon).damage, false, rng) : undefined
    const amount = request.value ?? rolled?.total
    if (amount === undefined) return { problem: t('Danno dell’arma non valido: nessun costo applicato.') }
    const damage = resolveDamage({ amount, ...effectiveThresholds(enemy), resistance: 'none' })
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((a) => a.id === enemy.id ? { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + damage.hp), defeated: a.defeated || a.hpMarked + damage.hp >= a.template.hp } : a) }
    notes.push(t('{amount} danni a {label}, {hp} PF', { amount, label: enemy.label, hp: damage.hp }))
  }
  if (request.kind === 'liminal-veil') {
    const reduced = reduceLiminalAttack(nextPcs, nextPcs, owner.id, { eventId: context.id, tokens: request.value!, confirmed: true })
    if (!reduced.pcs) return { problem: reduced.problem }
    nextPcs = reduced.pcs
    next.attackPenalties = { ...context.attackPenalties, [owner.id]: (context.attackPenalties?.[owner.id] ?? 0) + reduced.penalty! }
    notes.push(reduced.note!)
  }
  if (request.kind === 'nature-shield' || request.kind === 'vigilant' || request.kind === 'martial-guard' || request.kind === 'timeslowing' || request.kind === 'beast-elusive') {
    const value = request.kind === 'martial-guard' ? tierOfLevel(owner.level) : request.value ?? rollDie(request.kind === 'timeslowing' || request.kind === 'beast-elusive' ? 4 : 6, rng)
    next.shieldBonuses = { ...context.shieldBonuses, [owner.id]: (context.shieldBonuses?.[owner.id] ?? 0) + value }
    notes.push(t('{name}: +{value} Evasione solo contro questo attacco', { name: choice.name, value }))
  }
  if (request.kind === 'vendetta') nextCombat = { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + 1), defeated: a.hpMarked + 1 >= a.template.hp } : a) }
  if (request.kind === 'water-guard') nextCombat = { ...combat, adversaries: combat.adversaries.map((a) => a.id === enemy.id ? withAdversaryEffect(a, { id: `core:water-guard:${owner.id}`, name: t('Dominio di Acqua'), source: owner.name, conditions: ['vulnerable'] }) : a) }
  if (request.kind === 'wizard-attack') {
    let index = 0
    next.roll = applyUmbraHatred(applyShadowBlight(rollD20({ modifier: context.roll.modifier, advantage: context.advantage, die: context.attackSides, extraDice: context.attackDice }, () => request.tableAttack && index < request.tableAttack.length ? (request.tableAttack[index++] - 0.5) / context.attackSides : rng()), context.shadowBlight === true), context.umbraTouched === true)
    next.damage = undefined
    notes.push(t('nuovo attacco {total}; nessuna nuova Paura o attivazione', { total: next.roll.total }))
  }
  if (request.kind === 'wizard-damage') {
    const rolled = rollAdversaryAttackDamage(context, rng)
    if (!rolled) return { problem: t('Espressione dei danni non valida: nessuna risorsa spesa.') }
    next.damage = rolled.damage
    next.damageNotes = rolled.notes
    notes.push(t('nuovo danno condiviso {total}{v}', { total: rolled.damage.total, v: rolled.notes.length ? ` (${rolled.notes.join(', ')})` : '' }))
  }
  if (request.kind !== 'wizard-damage') next.targets = context.targets.map((t) => {
    if (context.appliedIds.includes(t.id)) return t
    const construct = summonAttackTargets(nextPcs).find((s) => s.id === t.id && s.kind === 'construct')
    if (construct) return { ...t, evasion: construct.evasion!, hit: next.roll.crit || next.roll.total >= construct.evasion! }
    const p = nextPcs.find((pc) => pc.id === t.id)!, defense = attackEvasion(p, enemy.id, { focus: context.focusDefenses?.[p.id], companion: context.companionEngagedTargets?.includes(p.id), shield: next.shieldBonuses?.[p.id], scorpion: context.scorpionDefenses?.[p.id] ?? false, enemy })
    return { ...t, evasion: defense.evasion, hit: !next.forcedMisses?.includes(p.id) && (next.roll.crit || next.roll.total - (next.attackPenalties?.[p.id] ?? 0) >= defense.evasion) }
  })
  next.roll = { ...next.roll, success: next.targets.some((t) => t.hit) }
  if (!next.roll.success) next.damage = undefined
  nextCombat = { ...nextCombat, resolvedEventIds: [...(nextCombat.resolvedEventIds ?? []), eventId].slice(-200) }
  return { pcs: nextPcs, combat: nextCombat, context: next, note: t('{name}: {name2}, {hope} Speranza e {stress} Stress{focus}{armor}{v}', { name: owner.name, name2: choice.name, hope: choice.costs.hope ?? 0, stress: (choice.costs.stress ?? 0) + painfulStress(owner, choice.costs.armor ?? 0), focus: choice.costs.focus ? t(', {focus} Focus', { focus: choice.costs.focus }) : '', armor: choice.costs.armor ? t(', {armor} Casella Armatura', { armor: choice.costs.armor }) : '', v: notes.length ? ` · ${notes.join('; ')}` : '' }) }
}
