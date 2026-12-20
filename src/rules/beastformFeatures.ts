import type { AdversaryInstance, Combat, LastRoll, PC } from '../types.ts'
import type { AttackMomentChoice, AttackMomentContext, AttackMomentRequest, AttackMomentResult } from './attackMoments.ts'
import { parseDice, rollDamage, rollDie, rollDuality, withProficiency, type Rng } from './dice.ts'
import { pcStats } from './equipment.ts'
import { spendPcCosts, withEffects } from './effects.ts'
import { effectiveDifficulty, effectiveThresholds } from './hopeFear.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { resolveDamage, type Resistance } from './damage.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { prepareDreadAction, dreadDamageContribution } from './dreadStates.ts'
import { transformationRoll } from './transformationRoll.ts'
import { cursedActionProblem } from './pcAction.ts'
import { t } from '../i18n/i18n.ts'

const names = {
  move: ['agilità', 'agile', 'fuga', 'fleet'], elusive: ['preda sfuggente', 'elusive prey'], hobble: ['colpo azzoppante', 'hobbling strike'], pack: ['caccia del branco', 'pack hunting'],
  bite: ['morso velenoso', 'venomous bite'], web: ['ragnatele', 'lanciatore di ragnatele', 'webslinger'], shell: ['guscio corazzato', 'armored shell'], cannon: ['palla di cannone', 'cannonball'],
  rampage: ['furia belluina', 'rampage'], trample: ['travolgere', 'trample'], venom: ['colpo velenoso', 'venomous strike'], hiss: ['sibilo minaccioso', 'warning hiss'],
  takedown: ['bloccare la fuga', 'takedown'], bird: ['vista a volo d’uccello', 'vista a volo d\'uccello', 'bird’s-eye view', 'bird\'s-eye view'],
  maul: ['mazzata feroce', 'vicious maul'], snap: ['azzannare', 'snapping strike'], demolish: ['demolire', 'demolish'], crushing: ['colpi devastanti', 'devastating strikes'],
  raptor: ['rapace letale', 'deadly raptor'], ocean: ['signore dell’oceano', 'signore dell\'oceano', 'ocean master'], unyielding: ['inflessibile', 'unyielding'],
} as const
export type BeastFeature = keyof typeof names
const normalized = (s: string) => s.trim().toLowerCase().replaceAll('’', "'")
// Schede importate o vecchie possono avere una forma incompleta: nessun privilegio, nessuna eccezione.
export const hasBeastFeature = (pc: Pick<PC, 'beastform'>, key: BeastFeature) => Array.isArray(pc.beastform?.features) && pc.beastform.features.some((f) => typeof f?.name === 'string' && names[key].some((n) => normalized(n) === normalized(f.name)))
export const BEAST_INFO_PREFIX = 'beast:bird-info:'
const shellId = (pc: PC) => `beast:shell:${pc.beastform?.since}`
export const beastShellActive = (pc: PC) => hasBeastFeature(pc, 'shell') && !!pc.effects?.some((e) => e.id === shellId(pc))
export const beastformActionProblem = (pc: PC): string | null => beastShellActive(pc) ? t('Guscio Corazzato: abbandona la Forma Bestiale prima di compiere un’altra azione.') : null
const valid = (n: unknown, min = 0): n is number => Number.isSafeInteger(n) && (n as number) >= min
const poisonPrefix = 'beast:poison:'
function poison(enemy: AdversaryInstance, pc: PC, event: string): AdversaryInstance {
  return withAdversaryEffect(enemy, { id: `${poisonPrefix}${encodeURIComponent(pc.id)}:${encodeURIComponent(event)}`, name: t('Avvelenato · 1d10 fisici diretti quando agisce'), source: `${pc.name} · Forma Bestiale`, conditions: [] })
}

export function beastformHitChoices(pc: PC, context: AttackMomentContext): AttackMomentChoice[] {
  if (!pc.beastform || context.beastformSince !== pc.beastform.since || context.roll.success === false) return []
  const out: AttackMomentChoice[] = []
  const add = (key: BeastFeature, id: AttackMomentChoice['id'], name: string, costs: AttackMomentChoice['costs'], hint: string, target = true, die?: number) => {
    if (hasBeastFeature(pc, key) && !context.used.includes(id) && (!context.committed || key === 'crushing')) out.push({ id, name, costs, hint, target, die })
  }
  add('hobble', 'beast-hobble', t('Colpo Azzoppante'), { stress: 1 }, t('Colpo in Mischia: 1 Stress per rendere temporaneamente Vulnerabile il bersaglio.'))
  add('pack', 'beast-pack', t('Caccia del Branco'), {}, t('Conferma che un alleato abbia attaccato lo stesso bersaglio immediatamente prima: +1d8 al tuo danno.'), false, 8)
  add('bite', 'beast-bite', t('Morso Velenoso'), {}, t('Colpo in Mischia: Avvelenato temporaneo. L’avversario subirà 1d10 fisici diretti ogni volta che agisce.'))
  add('maul', 'beast-maul', t('Mazzata Feroce'), { hope: 1 }, t('1 Speranza: Vulnerabile e +1 Competenza per questo solo danno.'), true, pc.beastform.attack ? parseDice(pc.beastform.attack.damage)?.dice[0]?.sides : undefined)
  add('snap', 'beast-snap', t('Azzannare'), { hope: 1 }, t('Colpo in Mischia: 1 Speranza per rendere temporaneamente Trattenuto e Vulnerabile il bersaglio.'))
  add('ocean', 'beast-ocean', t('Signore dell’Oceano'), {}, t('Colpo in Mischia: il bersaglio diventa temporaneamente Trattenuto.'))
  add('crushing', 'beast-crushing', t('Colpi Devastanti'), { stress: 1 }, t('Dopo danno Grave effettivo in Mischia: 1 Stress, 1 PF aggiuntivo. Non ripete il danno ordinario.'))
  if (context.damage.rolls.some((n) => n === 1)) add('rampage', 'beast-rampage', t('Furia Belluina · risultati 1'), {}, t('Aggiungi un d10 per ciascun risultato 1 del danno già tirato.'), false, 10)
  if (context.damage.rolls.slice(0, context.weaponDice).some((n) => n < pcStats(pc).proficiency)) add('raptor', 'beast-raptor', t('Rapace Letale'), {}, t('Conferma carica in linea da almeno Ravvicinata a Mischia: ripeti i dadi dell’attacco inferiori alla Competenza.'), false, pc.beastform.attack ? parseDice(pc.beastform.attack.damage)?.dice[0]?.sides : undefined)
  return out
}

export function resolveBeastformHit(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest, rng: Rng): AttackMomentResult {
  const pc = pcs.find((p) => p.id === context.ownerId), choice = pc && beastformHitChoices(pc, context).find((c) => c.id === request.kind)
  if (!pc || !choice || !request.confirmed || !context.id || context.combatId !== combat?.id) return { problem: t('Conferma forma, colpo e scontro originari ancora disponibili.') }
  const event = `moment:${context.id}:${pc.id}:${request.kind}`
  if (combat?.resolvedEventIds?.includes(event)) return { problem: t('Privilegio già risolto per questo attacco.') }
  const id = context.targetId || request.primaryId, target = combat?.adversaries.find((a) => a.id === id && !a.defeated)
  if (choice.target && (!target || context.targetId && request.primaryId && context.targetId !== request.primaryId)) return { problem: t('Seleziona il bersaglio originario ancora disponibile.') }
  if (choice.target && !context.meleeWeapon) return { problem: t('Questo privilegio richiede il colpo della forma in Mischia.') }
  if (request.kind === 'beast-crushing' && request.severeConfirmed !== true) return { problem: t('Conferma danno Grave effettivo, dopo protezioni e resistenze.') }
  const count = request.kind === 'beast-rampage' ? context.damage.rolls.filter((n) => n === 1).length : request.kind === 'beast-raptor' ? context.damage.rolls.slice(0, context.weaponDice).filter((n) => n < pcStats(pc).proficiency).length : choice.die ? 1 : 0
  if (request.values && (request.values.length !== count || request.values.some((n) => !valid(n, 1) || n > (choice.die ?? 0)))) return { problem: t('Inserisci {count} risultati d{die} validi.', { count, die: choice.die }) }
  const paid = spendPcCosts(pc, choice.costs, pcStats(pc).armorScore)
  if (!paid.pc) return { problem: paid.problem }
  const values = request.values ?? Array.from({ length: count }, () => rollDie(choice.die!, rng))
  let damage = context.damage, nextCombat = combat!
  if (count) {
    if (request.kind === 'beast-raptor') {
      let index = 0
      const rolls = damage.rolls.map((n, i) => i < context.weaponDice && n < pcStats(pc).proficiency ? values[index++] : n)
      damage = { ...damage, rolls, total: Math.max(0, rolls.reduce((s, n) => s + n, 0) + damage.bonusFromCrit + damage.modifier) }
    } else {
      const extra = values.reduce((s, n) => s + n, 0), max = context.roll.crit ? count * choice.die! : 0
      damage = { ...damage, expr: `${damage.expr}+${count}d${choice.die}`, rolls: [...damage.rolls, ...values], bonusFromCrit: damage.bonusFromCrit + max, total: damage.total + extra + max }
    }
  }
  if (target) {
    let next = target
    if (request.kind === 'beast-bite') next = poison(next, pc, context.id)
    else if (request.kind === 'beast-crushing') next = { ...next, hpMarked: Math.min(next.template.hp, next.hpMarked + 1), defeated: next.hpMarked + 1 >= next.template.hp }
    else next = withAdversaryEffect(next, { id: `beast:hit:${request.kind}:${encodeURIComponent(pc.id)}:${encodeURIComponent(context.id)}`, name: choice.name, source: pc.name, conditions: request.kind === 'beast-snap' ? ['restrained', 'vulnerable'] : request.kind === 'beast-ocean' ? ['restrained'] : ['vulnerable'] })
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((a) => a.id === target.id ? next : a) }
  }
  nextCombat = { ...nextCombat, resolvedEventIds: [...nextCombat.resolvedEventIds ?? [], event].slice(-200) }
  const note = t('{name}: {name2}{v}; costo ed effetto registrati una sola volta.', { name: pc.name, name2: choice.name, v: values.length ? ` (${values.join(' + ')})` : '' })
  return { pcs: pcs.map((p) => p.id === pc.id ? paid.pc! : p), combat: nextCombat, context: { ...context, damage, used: [...context.used, request.kind], committed: context.committed || request.kind === 'beast-crushing', notes: [...context.notes ?? [], note] }, note }
}

export interface BeastformFeatureRequest {
  id: string; pcId: string; key: BeastFeature; confirmed: boolean; targetIds: string[]; allyId?: string; trait?: 'agility' | 'strength'
  modifier?: number; table?: { hope: number; fear: number; advantageDie?: number }; damageDice?: number[]; resistance?: Record<string, Resistance>
}
export interface BeastformFeatureResult { pcs?: PC[]; combat?: Combat; fearDelta?: number; note?: string; lastRoll?: LastRoll; problem?: string }
/** Azioni proprie della forma: presupposti, pagamento, tiro ed effetti nella stessa transazione. */
export function resolveBeastformFeature(pcs: PC[], combat: Combat | null, fear: number, request: BeastformFeatureRequest, rng: Rng = Math.random): BeastformFeatureResult {
  const fail = (problem: string): BeastformFeatureResult => ({ problem })
  const pc = pcs.find((p) => p.id === request.pcId), key = request.key
  if (!pc?.beastform || pc.dead || pc.unconscious || pc.hpMarked >= pc.hpMax || !hasBeastFeature(pc, key) || !request.confirmed || !request.id?.trim()) return fail(t('Conferma privilegio presente nella forma attiva, portata e presupposti.'))
  if (!['move', 'shell', 'rampage', 'bird', 'hiss', 'cannon', 'trample', 'venom', 'takedown', 'demolish', 'web'].includes(key)) return fail(t('Usa il comando del colpo o della reazione per questo privilegio.'))
  const curse = cursedActionProblem(pc)
  if (curse) return fail(curse)
  const blocked = beastformActionProblem(pc)
  if (blocked) return fail(blocked)
  const event = `beast:action:${encodeURIComponent(pc.id)}:${encodeURIComponent(request.id)}`
  if (combat?.resolvedEventIds?.includes(event) || pc.effects?.some((e) => e.id === event)) return fail(t('Questo evento della forma è già risolto.'))
  if (!valid(fear) || fear > 12 || !Number.isSafeInteger(request.modifier ?? 0) || !Array.isArray(request.targetIds) || new Set(request.targetIds).size !== request.targetIds.length) return fail(t('Paura, modificatore o bersagli non validi.'))
  const attacks = ['cannon', 'trample', 'venom', 'takedown', 'demolish', 'web'].includes(key)
  const targets = request.targetIds.map((id) => combat?.adversaries.find((a) => a.id === id && !a.defeated))
  if ((attacks || key === 'hiss') && (!combat || !targets.length || targets.some((a) => !a))) return fail(t('Scegli bersagli disponibili nello scontro.'))
  if (['takedown', 'web'].includes(key) && targets.length !== 1 || key === 'cannon' && (targets.length > 2 || !request.allyId || request.allyId === pc.id || !['agility', 'strength'].includes(request.trait ?? ''))) return fail(t('Configura il lanciatore e uno o due bersagli della Palla di Cannone, oppure un solo bersaglio del privilegio.'))
  const actor = key === 'cannon' ? pcs.find((p) => p.id === request.allyId && !p.dead && !p.unconscious && p.hpMarked < p.hpMax) : pc
  if (!actor || beastformActionProblem(actor)) return fail(t('Serve un alleato disponibile a effettuare il vero attacco.'))
  const actorCurse = cursedActionProblem(actor)
  if (actorCurse) return fail(actorCurse)
  const once = 'beast:bird:use'
  if (key === 'bird' && pc.resources?.find((r) => r.id === once)?.current === 0) return fail(t('Vista a Volo d’Uccello già usata: serve un riposo.'))
  const beneficiary = key === 'bird' ? pcs.find((p) => p.id === request.allyId) ?? pc : pc
  const hope = key === 'move' || key === 'demolish' ? 1 : key === 'cannon' && targets.length === 2 ? 1 : 0
  const stress = ['cannon', 'trample', 'takedown', 'hiss', 'rampage'].includes(key) ? 1 : 0
  const cost = spendPcCosts(pc, { hope, stress, armor: key === 'shell' ? 1 : 0 }, pcStats(pc).armorScore)
  if (!cost.pc) return fail(cost.problem ?? t('Costo non pagabile.'))
  const trait = key === 'cannon' ? request.trait! : key === 'web' ? 'finesse' : pc.beastform.attack?.trait
  if (attacks && !trait) return fail(t('La forma non possiede un profilo di attacco valido.'))
  const stats = pcStats(actor), transform = transformationRoll(actor, 'action', { attack: key !== 'web' })
  const extra = dreadDamageContribution(actor, null, fear)
  if (extra.problem) return fail(extra.problem)
  const base = key === 'cannon' ? 'd12+2' : key === 'trample' ? 'd8+1' : key === 'demolish' ? 'd8+10' : pc.beastform.attack?.damage ?? ''
  const expression = attacks && key !== 'web' ? `${withProficiency(base, stats.proficiency + (key === 'takedown' ? 2 : 0))}${key === 'cannon' ? '' : `+${pc.beastform.damageBonus}`}${extra.avatarDice ? `+${extra.avatarDice}d6` : ''}` : ''
  const dice = expression ? parseDice(expression)?.dice : []
  const sides = dice?.flatMap((d) => Array.from({ length: Math.abs(d.count) }, () => d.sides)) ?? []
  if (expression && !dice || request.damageDice && (request.damageDice.length !== sides.length || request.damageDice.some((n, i) => !valid(n, 1) || n > sides[i]))) return fail(t('Dadi del danno non validi: nessuna spesa o tiro.'))
  if (request.table && (![request.table.hope, request.table.fear].every((n) => valid(n, 1) && n <= 12) || transform.disadvantage > 0 && (!valid(request.table.advantageDie, 1) || request.table.advantageDie! > 6))) return fail(t('Completa i dadi Dualità e lo svantaggio effettivo.'))
  let nextPcs = pcs.map((p) => p.id === pc.id ? cost.pc! : p), owner = cost.pc!
  let nextCombat = combat, fearDelta = 0, roll
  if (attacks) {
    const prepared = prepareDreadAction(nextPcs, nextPcs, actor.id, event, fear, false)
    if (!prepared.pcs) return fail(prepared.problem ?? t('Azione non disponibile.'))
    nextPcs = prepared.pcs
    roll = rollDuality({ modifier: stats.traits[trait!] + (key === 'web' ? 0 : stats.attackBonus) + (request.modifier ?? 0) + transform.modifier, advantage: 0, disadvantage: transform.disadvantage, difficulty: effectiveDifficulty(targets[0]!), table: request.table }, rng)
    const rolled = expression ? rollDamage(expression, roll.crit, request.damageDice ? (() => { let i = 0; return () => (request.damageDice![i] - 0.5) / sides[i++] })() : rng) : null
    if (expression && !rolled) return fail(t('Profilo del danno non valido.'))
    nextCombat = { ...combat!, adversaries: combat!.adversaries.map((a) => {
      const index = request.targetIds.indexOf(a.id)
      if (index < 0) return a
      if (key === 'cannon' && index === 1) { if (!roll!.success) return a }
      else if (!roll!.crit && roll!.total < effectiveDifficulty(a)) return a
      let next = a
      if (key === 'web') next = withAdversaryEffect(next, { id: `beast:web:${pc.id}:${request.id}`, name: t('Ragnatele temporanee'), source: pc.name, conditions: ['restrained'] })
      else {
        const contribution = dreadDamageContribution(actor, a, fear)
        const amount = (key === 'cannon' && index === 1 ? Math.ceil(rolled!.total / 2) : rolled!.total) * contribution.tormentMultiplier
        const hit = resolveDamage({ amount, ...effectiveThresholds(a), resistance: request.resistance?.[a.id] ?? 'none' })
        next = { ...next, hpMarked: Math.min(a.template.hp, a.hpMarked + hit.hp), defeated: a.hpMarked + hit.hp >= a.template.hp }
        if (key === 'trample' || key === 'demolish') next = withAdversaryEffect(next, { id: `beast:trample:${pc.id}:${request.id}`, name: t('Travolto temporaneamente'), source: pc.name, conditions: ['vulnerable'] })
        if (key === 'venom') next = poison(next, pc, request.id)
        if (key === 'takedown') next = markAdversaryStress(next, 1)
      }
      return next
    }) }
    const settled = settleActionOutcome(nextPcs, [actor.id], [], roll, rng)
    if (!settled.pcs) return fail(settled.problem ?? t('Esito non applicabile.'))
    nextPcs = settled.pcs; fearDelta = settled.fear ?? 0
  } else {
    if (key === 'shell') owner = withEffects(owner, [{ id: shellId(pc), name: t('Ritratto nel Guscio'), source: 'Forma Bestiale', expires: 'manual', conditions: [] }])
    if (key === 'rampage') owner = withEffects(owner, [{ id: `beast:rampage:${pc.beastform.since}`, name: t('Furia Belluina · prossimo attacco'), source: 'Forma Bestiale', expires: 'attack', conditions: [], modifiers: { proficiency: 1 } }])
    if (key === 'bird') {
      owner = { ...owner, resources: [...owner.resources?.filter((r) => r.id !== once) ?? [], { id: once, name: t('Vista a Volo d’Uccello'), source: 'Forma Bestiale', current: 0, max: 1, refresh: 'rest' }] }
      const info = { id: `${BEAST_INFO_PREFIX}${pc.id}:${request.id}`, name: t('Vista a Volo d’Uccello · informazione confermata'), source: pc.name, expires: 'manual' as const, conditions: [] }
      if (beneficiary.id === pc.id) owner = withEffects(owner, [info])
      else nextPcs = nextPcs.map((p) => p.id === beneficiary.id ? withEffects(p, [info]) : p)
    }
    nextPcs = nextPcs.map((p) => p.id === pc.id ? owner : p)
  }
  nextPcs = nextPcs.map((p) => p.id === pc.id ? withEffects(p, [{ id: event, name: t('Privilegio della forma già risolto'), source: 'Forma Bestiale', expires: 'scene', conditions: [] }]) : p)
  if (nextCombat) nextCombat = { ...nextCombat, resolvedEventIds: [...nextCombat.resolvedEventIds ?? [], event].slice(-200) }
  const note = t('{name}: {v}, {hope} Speranza, {stress} Stress{key}{roll}.', { name: pc.name, v: names[key][0], hope, stress, key: key === 'shell' ? t(', 1 Casella Armatura; resistenza fisica e riduzione nel Guscio') : '', roll: roll ? t('; tiro {total}', { total: roll.total }) : t('; movimento, volo o spinta confermati al tavolo') })
  return { pcs: nextPcs, ...(nextCombat ? { combat: nextCombat } : {}), fearDelta, note, ...(roll ? { lastRoll: { who: actor.name, total: roll.total, hope: roll.hope, fear: roll.fear, kind: roll.crit ? 'crit' as const : roll.withHope ? 'hope' as const : 'fear' as const, label: t('Privilegio Forma Bestiale'), reaction: false, ts: Date.now() } } : {}) }
}

/** Avvelenato non si somma a sé stesso: una sola attivazione, un solo d10 diretto. */
export function tickBeastPoison(enemy: AdversaryInstance, rng: Rng = Math.random): AdversaryInstance {
  if (enemy.defeated || !enemy.effects?.some((e) => e.id.startsWith(poisonPrefix))) return enemy
  const damage = rollDie(10, rng), hit = resolveDamage({ amount: damage, ...effectiveThresholds(enemy), direct: true })
  return { ...enemy, hpMarked: Math.min(enemy.template.hp, enemy.hpMarked + hit.hp), defeated: enemy.hpMarked + hit.hp >= enemy.template.hp }
}
