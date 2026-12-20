import { DREAD_ADVANCED_SPELLS, dreadSpellStateProblem, type DreadAdvancedMechanic, type DreadSpellState, type DreadSpellPending } from './dreadSpellState.ts'
export { DREAD_ADVANCED_SPELLS, dreadSpellStateProblem, safeDreadSpellState, copyDreadSpellState, type DreadAdvancedMechanic, type DreadSpellState, type DreadSpellPending } from './dreadSpellState.ts'

import type { AdversaryInstance, Campaign, Combat, LastRoll, PC, TraitKey } from '../types.ts'
import { activeDomainMechanic } from './domainMechanics.ts'
import { spellcastChoices } from './classAccess.ts'
import { classRollAdvantage, experiencePlan } from './classRoll.ts'
import { pcStats } from './equipment.ts'
import { rollDie, rollDuality, type Rng } from './dice.ts'
import { resolveDamage, type Resistance } from './damage.ts'
import { effectiveDifficulty, effectiveThresholds } from './hopeFear.ts'
import { markAdversaryStress, withAdversaryEffect } from './adversaryEffects.ts'
import { spendPcCosts } from './effects.ts'
import { hfUseAvailable, spendHfUse } from './hopeFearCosts.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { dreadDamageContribution, prepareDreadAction, suppressDreadFear } from './dreadStates.ts'
import { cursedActionProblem } from './pcAction.ts'
import { demigodBurdenDue, transformationRoll } from './transformationRoll.ts'
import { markStress } from './damage.ts'
import { t } from '../i18n/i18n.ts'

export interface DreadSpellStart {
  id: string; pcId: string; mechanic: DreadAdvancedMechanic; targetIds: string[]
  confirmed: boolean; rangeConfirmed: boolean; visibleConfirmed?: boolean; allyId?: string; allyDamageConfirmed?: boolean
  trait: TraitKey; modifier: number; advantage: number; disadvantage: number; experiences: number[]
  table?: { hope: number; fear: number; advantageDie?: number }
  useMasteryBonus?: boolean
}
export interface DreadSpellResolution {
  confirmed: boolean; failurePayment?: 'hope' | 'stress'; spend: number; applyEffect: boolean
  manual?: boolean
  /** Fardello della Divinità sul tiro fallito del Semidio */
  burden?: 'stress' | 'fear'
  suppressFear?: boolean
  damageDice?: number[]
  avatarDice?: number[]
  targets: { id: string; resistance: Resistance; reactionPassed?: boolean }[]
  splashIds: string[]; splashConfirmed: boolean
}
export interface DreadSpellChange {
  pcs?: PC[]; combat?: Combat; fearDelta?: number; note?: string; problem?: string; lastRoll?: LastRoll
  hits?: { targetId: string; hp: number; severity: string; effectiveDamage: number; defeated: boolean }[]
}
const integer = (value: unknown, min = 0): value is number => Number.isSafeInteger(value) && (value as number) >= min
const capable = (pc: PC) => !pc.dead && !pc.unconscious && integer(pc.hpMax, 1) && integer(pc.hpMarked) && pc.hpMarked < pc.hpMax
const validEnemy = (a: AdversaryInstance) => !a.defeated && integer(a.template.hp, 1) && integer(a.hpMarked) && a.hpMarked < a.template.hp && integer(a.template.stress) && integer(a.stressMarked) && a.stressMarked <= a.template.stress && integer(a.template.difficulty, 1) && [a.template.major, a.template.severe].every((threshold) => threshold === null || integer(threshold, 1)) && (a.marks === undefined || Array.isArray(a.marks) && Array.from(a.marks).every((mark) => !!mark && typeof mark.kind === 'string')) && (a.effects === undefined || Array.isArray(a.effects) && Array.from(a.effects).every((effect) => !!effect && typeof effect.id === 'string' && Array.isArray(effect.conditions)))
const cleanSignature = (pc: PC) => JSON.stringify({ ...pc, classState: { ...pc.classState, dreadSpells: { ...pc.classState?.dreadSpells, pending: undefined } } })
const targetSignature = (combat: Combat, ids: string[]) => JSON.stringify(ids.map((id) => combat.adversaries.filter((a) => a.id === id)))
const receipt = (pcId: string, id: string, stage: string) => `dread:spell:${encodeURIComponent(pcId)}:${encodeURIComponent(id)}:${stage}`
const used = (combat: Combat, pcId: string, id: string, stage: string) => combat.resolvedEventIds?.includes(receipt(pcId, id, stage))
const withReceipt = (combat: Combat, pcId: string, id: string, stage: string): Combat => ({ ...combat, resolvedEventIds: [...combat.resolvedEventIds ?? [], receipt(pcId, id, stage)].slice(-200) })
const withState = (pc: PC, state: DreadSpellState): PC => ({ ...pc, classState: { ...pc.classState, dreadSpells: state } })
const cardFor = (pc: PC, mechanic: DreadAdvancedMechanic, id?: string) => activeDomainMechanic(id ? { domainCards: pc.domainCards.filter((card) => card.id === id) } : pc, mechanic)
function baseProblem(pcs: PC[], party: PC[], combat: Combat | null, pcId: string, mechanic: DreadAdvancedMechanic): string | undefined {
  const matches = pcs.filter((pc) => pc.id === pcId), pc = matches[0]
  if (matches.length !== 1 || !capable(pc) || !party.some((entry) => entry.id === pc.id) || !cardFor(pc, mechanic)) return t('Serve la carta attiva in dotazione e un incantatore capace nel gruppo dell’avventura.')
  if (!integer(pc.hope) || !integer(pc.stressMax, 1) || !integer(pc.stressMarked) || pc.stressMarked > pc.stressMax || !integer(pc.scars) || !integer(pcStats(pc).proficiency, 1)) return t('Tracce, Speranza, Cicatrici o Competenza del personaggio non valide.')
  if (!combat?.id || !Array.isArray(combat.adversaries) || combat.resolvedEventIds !== undefined && (!Array.isArray(combat.resolvedEventIds) || combat.resolvedEventIds.some((id) => typeof id !== 'string'))) return t('Serve uno scontro valido con ricevute coerenti.')
}
function payment(pc: PC, hope: number, stress: number, rng: Rng, campaign?: Campaign): { pc?: PC; note?: string; problem?: string } {
  const paid = spendPcCosts(pc, { hope, stress }, pcStats(pc).armorScore)
  if (!paid.pc) return paid
  const endsWolf = stress > 0 && pc.hf?.transformation === 'werewolf' && !!pc.hf.wolfForm && paid.pc.stressMarked >= paid.pc.stressMax
  const fury = prepareFuryBonus(pc, campaign, endsWolf)
  if (fury.problem) return { problem: fury.problem }
  return endsWolf ? { pc: { ...paid.pc, hf: { ...paid.pc.hf, wolfForm: false } }, note: rollFuryDamage(pc, fury.bonus, rng).note } : { pc: paid.pc }
}

/** Verifica tutto prima di costi e RNG. Il risultato e i costi iniziali vengono conservati insieme. */
export function payAndRollDreadSpell(pcs: PC[], party: PC[], combat: Combat | null, request: DreadSpellStart, rng: Rng = Math.random, campaign?: Campaign, fear = 0): DreadSpellChange {
  if (!request || !Object.hasOwn(DREAD_ADVANCED_SPELLS, request.mechanic) || request.mechanic === 'dread-fear-jolt') return { problem: t('Scegli un incantesimo con un tiro dedicato; Sobbalzo segue un danno magico già inflitto.') }
  const issue = baseProblem(pcs, party, combat, request.pcId, request.mechanic)
  if (issue || !combat) return { problem: issue }
  const pc = pcs.find((entry) => entry.id === request.pcId)!, card = cardFor(pc, request.mechanic)!
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (pc.classState?.dreadSpells?.pending) return { problem: t('Risolvi prima l’incantesimo già tirato: i costi non vengono restituiti.') }
  if (!request.id?.trim() || request.id.length > 160 || used(combat, pc.id, request.id, 'begin') || request.confirmed !== true || request.rangeConfirmed !== true) return { problem: t('Conferma portata, presupposti e una nuova attivazione non ancora registrata.') }
  const multi = ['dread-dark-fire', 'dread-hungry-wall'].includes(request.mechanic)
  if (!Array.isArray(request.targetIds) || new Set(request.targetIds).size !== request.targetIds.length || (!multi && request.targetIds.length !== 1) || (request.mechanic === 'dread-dark-fire' && !request.targetIds.length) || Array.from(request.targetIds).some((id) => typeof id !== 'string' || combat.adversaries.filter((a) => a.id === id).length !== 1 || !validEnemy(combat.adversaries.find((a) => a.id === id)!))) return { problem: t('Scegli bersagli distinti e disponibili nello scontro.') }
  const reaction = request.mechanic === 'dread-horrid-retribution', noRoll = request.mechanic === 'dread-dark-fire'
  if (reaction && (request.visibleConfirmed !== true || request.allyDamageConfirmed !== true || !party.some((p) => p.id === request.allyId && p.id !== pc.id))) return { problem: t('Conferma un alleato Ravvicinato che ha subito danni da questo aggressore visibile.') }
  if (!spellcastChoices(pc).includes(request.trait) || !integer(pc.proficiency, 1) || !Number.isSafeInteger(pcStats(pc).traits[request.trait]) || !Number.isSafeInteger(pcStats(pc).spellcastBonus) || !Number.isSafeInteger(request.modifier) || Math.abs(request.modifier) > 100 || ![request.advantage, request.disadvantage].every((value) => integer(value) && value <= 10)) return { problem: t('Tratto da Incantatore, Competenza o modificatori non validi.') }
  const traitDice = pcStats(pc).traits[request.trait]
  if (['dread-summon-horror', 'dread-dark-fire'].includes(request.mechanic) && (!integer(traitDice, 1) || traitDice > 100)) return { problem: t('Per questi danni serve un Tratto da Incantatore effettivo positivo: il Tratto determina il numero di d8.') }
  if (!Array.isArray(request.experiences) || Array.from(request.experiences).some((index) => !integer(index)) || request.useMasteryBonus !== undefined && typeof request.useMasteryBonus !== 'boolean') return { problem: t('Seleziona Esperienze e opzioni valide della scheda.') }
  const experience = experiencePlan(pc, request.experiences, [])
  if (experience.problem || noRoll && request.experiences.length) return { problem: experience.problem ?? t('Fuoco Oscuro richiede le reazioni dei bersagli, non Esperienze su un proprio tiro.') }
  const hexTarget = request.targetIds.length && request.targetIds.every((id) => combat.adversaries.find((a) => a.id === id)?.marks?.some((m) => m.kind === 'hexed' && m.pcId === pc.id)) ? combat.adversaries.find((a) => a.id === request.targetIds[0]) : null
  const advantage = request.advantage + classRollAdvantage(pc, request.trait, { attack: !reaction && !noRoll, target: hexTarget }).length
  // Semidio e Vampiro senza gettoni come nel tiro individuale; senza tiro (Fuoco Oscuro) non c'è nulla da preparare
  const transformation = noRoll ? null : transformationRoll(pc, reaction ? 'reaction' : 'action')
  const disadvantage = request.disadvantage + (transformation?.disadvantage ?? 0)
  if (request.table && (!integer(request.table.hope, 1) || request.table.hope > 12 || !integer(request.table.fear, 1) || request.table.fear > 12 || advantage !== disadvantage && (!integer(request.table.advantageDie, 1) || request.table.advantageDie! > 6))) return { problem: t('Completa Speranza e Paura d12 e il d6 del vantaggio o svantaggio effettivo.') }
  const limited = ['dread-essence-drain', 'dread-summon-horror', 'dread-dark-fire'].includes(request.mechanic)
  if (limited && !hfUseAvailable(pc, request.mechanic)) return { problem: t('Questo incantesimo ha già consumato il suo utilizzo.') }
  if ((reaction || noRoll) && request.useMasteryBonus) return { problem: t('Il bonus di Padronanza richiede il proprio tiro azione, non una reazione o le reazioni degli avversari.') }
  const action = !reaction && !noRoll ? prepareDreadAction(pcs, party, pc.id, request.id, fear, !!request.useMasteryBonus, campaign, () => 0) : { pcs, modifier: 0, note: '' }
  if (!action.pcs) return { problem: action.problem }
  const preparedOwner = action.pcs.find((entry) => entry.id === pc.id)!
  if (reaction && preparedOwner.stressMarked >= preparedOwner.stressMax || request.mechanic === 'dread-withering-bolt' && preparedOwner.hope <= experience.hope && preparedOwner.stressMarked >= preparedOwner.stressMax) return { problem: t('Servono risorse disponibili per la conseguenza obbligatoria di questo tiro.') }
  const initialHope = experience.hope + (noRoll ? request.targetIds.length : 0), initialStress = request.mechanic === 'dread-summon-horror' ? 1 : 0
  const paid = payment(preparedOwner, initialHope, initialStress, rng, campaign)
  if (!paid.pc) return { problem: paid.problem }
  let owner = paid.pc
  if (request.mechanic === 'dread-hungry-wall') owner = withState(owner, { ...owner.classState?.dreadSpells, wall: undefined })
  if (request.mechanic === 'dread-summon-horror' || noRoll) owner = spendHfUse(owner, request.mechanic, DREAD_ADVANCED_SPELLS[request.mechanic].name, 'scene')
  const difficulty = request.mechanic === 'dread-hungry-wall' ? 10 : request.targetIds[0] ? effectiveDifficulty(combat.adversaries.find((a) => a.id === request.targetIds[0])!) : undefined
  const roll = noRoll ? null : rollDuality({ modifier: pcStats(owner).traits[request.trait] + pcStats(owner).spellcastBonus + request.modifier + experience.bonus + (action.modifier ?? 0) + (transformation?.modifier ?? 0), advantage, disadvantage, difficulty, table: request.table }, rng)
  const notes = [t('Costi iniziali: {initialHope} Speranze, {initialStress} Stress.', { initialHope, initialStress }), ...(action.note ? [action.note] : []), ...(paid.note ? [paid.note] : []), ...(transformation?.notes ?? [])]
  const pending: DreadSpellPending = { id: request.id, mechanic: request.mechanic, cardId: card.id, combatId: combat.id, targetIds: [...request.targetIds], roll, trait: request.trait, traitDice, paidSignature: cleanSignature(owner), targetSignature: targetSignature(combat, request.targetIds), notes }
  owner = withState(owner, { ...owner.classState?.dreadSpells, pending })
  return { pcs: pcs.map((entry) => entry.id === owner.id ? owner : entry), combat: withReceipt(combat, owner.id, pending.id, 'begin'), note: t('{name}: {name2}, costi iniziali e risultato salvati. {v}', { name: owner.name, name2: DREAD_ADVANCED_SPELLS[request.mechanic].name, v: notes.join(' ') }) }
}

/** Piano del danno dalla carta verificata: nessuna espressione libera viene interpretata. */
export function dreadSpellDamage(pc: PC, pending: DreadSpellPending, spend: number): { count: number; sides: number; bonus: number; crit: boolean } {
  const proficiency = pcStats(pc).proficiency, fear = pending.roll && !pending.roll.withHope && !pending.roll.crit
  switch (pending.mechanic) {
    case 'dread-withering-bolt': return { count: proficiency, sides: fear ? 10 : 6, bonus: 1, crit: !!pending.roll?.crit }
    case 'dread-horrid-retribution': return { count: proficiency, sides: 6, bonus: 0, crit: false }
    case 'dread-essence-drain': return { count: proficiency + (fear ? 1 : 0), sides: 12, bonus: 4, crit: !!pending.roll?.crit }
    case 'dread-summon-horror': return { count: pending.traitDice, sides: 8, bonus: 1, crit: !!pending.roll?.crit }
    case 'dread-dark-fire': return { count: pending.traitDice, sides: 8, bonus: 6, crit: false }
    case 'dread-damnation': return { count: spend, sides: 20, bonus: 0, crit: !!pending.roll?.crit }
    default: return { count: 0, sides: 0, bonus: 0, crit: false }
  }
}

/** Costi successivi, danno, recupero effettivo e premi ordinari sono una sola risoluzione. */
export function resolveDreadSpell(pcs: PC[], party: PC[], combat: Combat | null, pcId: string, request: DreadSpellResolution, rng: Rng = Math.random, campaign?: Campaign, fear = 0): DreadSpellChange {
  if (!request || typeof request !== 'object') return { problem: t('Risoluzione dell’incantesimo non valida.') }
  const pc = pcs.find((entry) => entry.id === pcId), pending = pc?.classState?.dreadSpells?.pending
  if (!pc || !pending) return { problem: t('Nessun risultato salvato da risolvere.') }
  const stateIssue = dreadSpellStateProblem(pc.classState?.dreadSpells)
  if (stateIssue) return { problem: stateIssue }
  if (request.manual === true) {
    if (request.confirmed !== true || pcs.filter((entry) => entry.id === pcId).length !== 1) return { problem: t('Conferma che tutti i costi successivi, danni ed effetti ordinari siano già stati risolti dal GM.') }
    const owner = withState(pc, { ...pc.classState?.dreadSpells, pending: undefined })
    return { pcs: pcs.map((entry) => entry.id === pcId ? owner : entry), ...(combat?.id === pending.combatId ? { combat: withReceipt(combat, pcId, pending.id, 'resolve') } : {}), note: t('{name}: {name2}, risoluzione già gestita al tavolo. Cancellato soltanto il risultato in attesa; nessun altro costo, dado, danno, effetto o premio automatico.', { name: pc.name, name2: DREAD_ADVANCED_SPELLS[pending.mechanic].name }) }
  }
  const issue = baseProblem(pcs, party, combat, pcId, pending.mechanic)
  if (issue || !combat || combat.id !== pending.combatId || !cardFor(pc, pending.mechanic, pending.cardId)) return { problem: issue ?? t('Scontro o carta originari non più disponibili.') }
  if (request.confirmed !== true || cleanSignature(pc) !== pending.paidSignature || targetSignature(combat, pending.targetIds) !== pending.targetSignature || used(combat, pcId, pending.id, 'resolve')) return { problem: t('Scheda o bersagli cambiati, oppure risoluzione già registrata: verifica il risultato al tavolo.') }
  if (!integer(request.spend) || request.spend > 100 || typeof request.applyEffect !== 'boolean' || !Array.isArray(request.targets) || request.targets.length !== pending.targetIds.length || Array.from(request.targets).some((entry) => !entry || !pending.targetIds.includes(entry.id) || !['none', 'resistant', 'immune'].includes(entry.resistance)) || new Set(request.targets.map((entry) => entry.id)).size !== request.targets.length) return { problem: t('Quantità, resistenze o bersagli della risoluzione non validi.') }
  const success = !pending.roll || pending.roll.crit || pending.roll.success === true, mechanic = pending.mechanic
  if (mechanic === 'dread-dark-fire' && request.targets.some((entry) => typeof entry.reactionPassed !== 'boolean')) return { problem: t('Risolvi la Reazione 15 di ogni bersaglio.') }
  if (success && mechanic === 'dread-summon-horror' && request.targets[0]?.resistance !== 'immune' && typeof request.targets[0]?.reactionPassed !== 'boolean') return { problem: t('Conferma la Reazione 12: si applica soltanto se il bersaglio segna PF; sul fallimento segna altrettanto Stress.') }
  if (!success && mechanic === 'dread-withering-bolt' && !['hope', 'stress'].includes(request.failurePayment ?? '')) return { problem: t('Scegli il pagamento del fallimento: 1 Speranza oppure 1 Stress.') }
  const burdenDue = !!pending.roll && demigodBurdenDue(pc, pending.roll)
  if (burdenDue && request.burden !== 'stress' && request.burden !== 'fear') return { problem: t('Fardello della Divinità: scegli uno Stress oppure una Paura per il GM.') }
  if (mechanic === 'dread-damnation' && (!Array.isArray(request.splashIds) || new Set(request.splashIds).size !== request.splashIds.length || request.splashIds.some((id) => pending.targetIds.includes(id) || combat.adversaries.filter((a) => a.id === id).length !== 1 || !validEnemy(combat.adversaries.find((a) => a.id === id)!)) || request.splashIds.length > 0 && !request.splashConfirmed)) return { problem: t('Conferma gli altri avversari entro Lontana dal bersaglio per l’eventuale sconfitta.') }
  const damage = success ? dreadSpellDamage(pc, pending, request.spend) : { count: 0, sides: 0, bonus: 0, crit: false }
  const contribution = dreadDamageContribution(pc, null, fear)
  if (contribution.problem) return { problem: contribution.problem }
  const extraCount = damage.count > 0 ? contribution.avatarDice : 0
  if (damage.count > 100 || request.damageDice !== undefined && (!Array.isArray(request.damageDice) || request.damageDice.length !== damage.count || Array.from(request.damageDice).some((value) => !integer(value, 1) || value > damage.sides))) return { problem: t('Servono esattamente {count} risultati d{sides}, oppure lascia il campo vuoto per l’app.', { count: damage.count, sides: damage.sides }) }
  if (request.avatarDice !== undefined && (!Array.isArray(request.avatarDice) || request.avatarDice.length !== extraCount || Array.from(request.avatarDice).some((die) => !integer(die, 1) || die > 6))) return { problem: t('Servono esattamente {extraCount} d6 Avatar validi, oppure lascia vuoto per l’app.', { extraCount }) }
  if (success && mechanic === 'dread-essence-drain' && !hfUseAvailable(pc, mechanic)) return { problem: t('Risucchio d’Essenza ha già consumato il suo successo per riposo lungo.') }
  for (const id of pending.targetIds) {
    const targetContribution = dreadDamageContribution(pc, combat.adversaries.find((enemy) => enemy.id === id), fear)
    if (targetContribution.problem) return { problem: targetContribution.problem }
  }
  const hope = !success && mechanic === 'dread-withering-bolt' && request.failurePayment === 'hope' || success && mechanic === 'dread-hungry-wall' && request.applyEffect ? 1 : 0
  const stress = !success && mechanic === 'dread-withering-bolt' && request.failurePayment === 'stress' || success && mechanic === 'dread-horrid-retribution' ? 1 : success && mechanic === 'dread-damnation' ? request.spend : 0
  if (request.suppressFear !== undefined && typeof request.suppressFear !== 'boolean') return { problem: t('Conferma esplicitamente la soppressione della Paura.') }
  if (request.suppressFear) {
    if (!pending.roll || !success || pending.roll.withHope || pending.roll.crit || mechanic === 'dread-horrid-retribution') return { problem: t('Padronanza impedisce la Paura soltanto sul proprio successo di azione con Paura.') }
    const combined = spendPcCosts(pc, { hope, stress: stress + 2 }, pcStats(pc).armorScore)
    if (!combined.pc) return { problem: combined.problem }
    const dry = spendPcCosts(pc, { hope, stress }, pcStats(pc).armorScore)
    const checked = suppressDreadFear([dry.pc!], [dry.pc!], pcId, { eventId: pending.id, success: true, withHope: false, confirmed: true }, campaign, () => 0)
    if (!checked.pcs) return { problem: checked.problem }
  }
  const furyIssue = prepareFuryBonus(pc, campaign, !!pc.hf?.wolfForm).problem
  if (furyIssue) return { problem: furyIssue }
  const paid = payment(pc, hope, stress, rng, campaign)
  if (!paid.pc) return { problem: paid.problem }
  let owner = paid.pc, nextCombat = combat
  const suppressionNotes: string[] = []
  if (request.suppressFear) {
    const suppressed = suppressDreadFear([owner], [owner], pcId, { eventId: pending.id, success: true, withHope: false, confirmed: true }, campaign, rng)
    if (!suppressed.pcs) return { problem: suppressed.problem }
    owner = suppressed.pcs[0]
    if (suppressed.note) suppressionNotes.push(suppressed.note)
  }
  if (success && mechanic === 'dread-essence-drain') {
    owner = spendHfUse(owner, mechanic, DREAD_ADVANCED_SPELLS[mechanic].name, 'longRest')
  }
  const dice = request.damageDice ?? Array.from({ length: damage.count }, () => rollDie(damage.sides, rng))
  const avatarDice = request.avatarDice ?? Array.from({ length: extraCount }, () => rollDie(6, rng))
  const amount = dice.reduce((sum, value) => sum + value, 0) + avatarDice.reduce((sum, value) => sum + value, 0) + damage.bonus + (damage.crit ? damage.count * damage.sides + extraCount * 6 : 0)
  const hits: NonNullable<DreadSpellChange['hits']> = []
  if (success && damage.count > 0) {
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((enemy) => {
      const chosen = request.targets.find((entry) => entry.id === enemy.id)
      if (!chosen) return enemy
      const multiplier = dreadDamageContribution(pc, enemy, fear).tormentMultiplier
      const incoming = mechanic === 'dread-dark-fire' && chosen.reactionPassed ? Math.ceil(amount * multiplier / 2) : amount * multiplier
      const dealt = resolveDamage({ amount: incoming, ...effectiveThresholds(enemy), resistance: chosen.resistance })
      const hp = Math.min(dealt.hp, enemy.template.hp - enemy.hpMarked)
      let next = { ...enemy, hpMarked: enemy.hpMarked + hp, defeated: enemy.hpMarked + hp >= enemy.template.hp }
      if (hp > 0) next = clearJoltEnemy(next)
      if (mechanic === 'dread-withering-bolt' && !next.defeated) next = withAdversaryEffect({ ...next, effects: next.effects?.filter((e) => !e.id.startsWith(`dread:withering:${encodeURIComponent(owner.id)}:`) && e.id !== `dread:withering:${encodeURIComponent(owner.id)}`) }, { id: `dread:withering:${encodeURIComponent(owner.id)}:${encodeURIComponent(pending.id)}`, name: t('Folgore Avvizzente · prossimo attacco riuscito dimezzato'), source: `${owner.name} · Carta dominio`, conditions: [] })
      if (mechanic === 'dread-summon-horror' && hp > 0 && chosen.reactionPassed === false) next = markAdversaryStress(next, hp)
      hits.push({ targetId: enemy.id, hp, severity: dealt.severity, effectiveDamage: dealt.effectiveDamage, defeated: next.defeated })
      return next
    }) }
    if (mechanic === 'dread-essence-drain') owner = { ...owner, hpMarked: Math.max(0, owner.hpMarked - hits.reduce((sum, hit) => sum + hit.hp, 0)) }
    if (mechanic === 'dread-damnation' && hits.some((hit) => hit.defeated)) nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((enemy) => request.splashIds.includes(enemy.id) ? markAdversaryStress(enemy, 1) : enemy) }
  }
  const state: DreadSpellState = { ...owner.classState?.dreadSpells, pending: undefined }
  if (success && mechanic === 'dread-hungry-wall' && request.applyEffect) {
    state.wall = { id: pending.id, cardId: pending.cardId, combatId: combat.id }
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((enemy) => pending.targetIds.includes(enemy.id) ? markAdversaryStress(enemy, 2) : enemy) }
  }
  owner = withState(owner, state)
  let nextPcs = pcs.map((entry) => entry.id === owner.id ? owner : entry), fearDelta = 0
  const notes = [...pending.notes, ...(paid.note ? [paid.note] : []), ...suppressionNotes]
  if (pending.roll) {
    const reaction = mechanic === 'dread-horrid-retribution'
    const ordinary = settleActionOutcome(nextPcs, reaction ? [] : [owner.id], reaction ? [{ id: owner.id, roll: pending.roll }] : [], pending.roll, rng, campaign)
    if (!ordinary.pcs) return { problem: ordinary.problem }
    nextPcs = ordinary.pcs; fearDelta = ordinary.fear ?? 0; notes.push(...ordinary.notes ?? [])
  }
  if (request.suppressFear) fearDelta = Math.max(0, fearDelta - 1)
  if (burdenDue && request.burden === 'fear') { fearDelta++; notes.push(t('Fardello della Divinità: 1 Paura al GM.')) }
  if (burdenDue && request.burden === 'stress') {
    nextPcs = nextPcs.map((entry) => { if (entry.id !== pcId) return entry; const stress = markStress({ marked: entry.stressMarked, max: entry.stressMax }, 1); return { ...entry, stressMarked: stress.stressMarked, hpMarked: Math.min(entry.hpMax, entry.hpMarked + stress.hpOverflow) } })
    notes.push(t('Fardello della Divinità: 1 Stress.'))
  }
  nextPcs = nextPcs.map((entry) => entry.id === pcId ? dreadSpellOnHpLoss(entry, entry.hpMarked - pc.hpMarked) : entry)
  nextCombat = withReceipt(nextCombat, pcId, pending.id, 'resolve')
  const note = t('{name}: {name2}, {success}; {hope} Speranze e {stress} Stress successivi{count}. {v}. {v2}', { name: pc.name, name2: DREAD_ADVANCED_SPELLS[mechanic].name, success: success ? 'riuscito' : 'fallito', hope, stress, count: damage.count ? t('; danno magico {amount} ({v})', { amount, v: dice.join(' + ') }) : '', v: hits.map((hit) => `${combat.adversaries.find((enemy) => enemy.id === hit.targetId)?.label}: ${hit.hp} PF`).join('; '), v2: notes.join(' ') })
  return { pcs: nextPcs, combat: nextCombat, fearDelta, note, hits, ...(pending.roll ? { lastRoll: { who: pc.name, total: pending.roll.total, hope: pending.roll.hope, fear: pending.roll.fear, kind: pending.roll.crit ? 'crit' : pending.roll.withHope ? 'hope' : 'fear', label: DREAD_ADVANCED_SPELLS[mechanic].name, reaction: mechanic === 'dread-horrid-retribution', ts: Date.now() } satisfies LastRoll } : {}) }
}

const clearJoltEnemy = (enemy: AdversaryInstance): AdversaryInstance => ({ ...enemy, effects: enemy.effects?.filter((effect) => !effect.id.startsWith('dread:jolt:')) })
export function clearDreadJoltOnHpLoss(combat: Combat, targetId: string, hpLost: number): Combat {
  return hpLost > 0 ? { ...combat, adversaries: combat.adversaries.map((enemy) => enemy.id === targetId ? clearJoltEnemy(enemy) : enemy) } : combat
}
export function dreadSpellOnHpLoss(pc: PC, hpLost: number): PC {
  return hpLost > 0 && pc.classState?.dreadSpells?.wall ? withState(pc, { ...pc.classState.dreadSpells, wall: undefined }) : pc
}
/** Consuma il prossimo attacco riuscito, anche se l’immunità ridurrà poi il danno a zero. */
export function consumeDreadWithering(combat: Combat, enemyId: string, amount: number, hit: boolean, effectIds?: string[]): { combat: Combat; amount: number } {
  const enemy = combat.adversaries.find((entry) => entry.id === enemyId)
  const matches = (id: string) => id.startsWith('dread:withering:') && (effectIds === undefined || effectIds.includes(id))
  if (!hit || !enemy?.effects?.some((effect) => matches(effect.id))) return { combat, amount }
  return { amount: Math.ceil(amount / 2), combat: { ...combat, adversaries: combat.adversaries.map((entry) => entry.id === enemyId ? { ...entry, effects: entry.effects?.filter((effect) => !matches(effect.id)) } : entry) } }
}
export function resolveDreadJolt(pcs: PC[], party: PC[], combat: Combat | null, pcId: string, targetId: string, eventId: string, magicalDamageConfirmed: boolean, teleportConfirmed: boolean, rng: Rng = Math.random, campaign?: Campaign): DreadSpellChange {
  const issue = baseProblem(pcs, party, combat, pcId, 'dread-fear-jolt')
  if (issue || !combat) return { problem: issue }
  const pc = pcs.find((entry) => entry.id === pcId)!, target = combat.adversaries.find((entry) => entry.id === targetId)
  if (!eventId?.trim() || used(combat, pcId, eventId, 'jolt') || magicalDamageConfirmed !== true || teleportConfirmed !== true || !target || !validEnemy(target)) return { problem: t('Conferma un danno magico effettivo al bersaglio e il teletrasporto in Mischia, non ancora risolti.') }
  const paid = payment(pc, 0, 1, rng, campaign)
  if (!paid.pc) return { problem: paid.problem }
  const enemy = withAdversaryEffect(target, { id: `dread:jolt:${encodeURIComponent(pcId)}`, name: t('Sobbalzo di Paura · fino al prossimo PF subito'), source: `${pc.name} · Carta dominio`, conditions: ['vulnerable'] })
  return { pcs: pcs.map((entry) => entry.id === pcId ? paid.pc! : entry), combat: withReceipt({ ...combat, adversaries: combat.adversaries.map((entry) => entry.id === targetId ? enemy : entry) }, pcId, eventId, 'jolt'), note: t('{name}: Sobbalzo di Paura, 1 Stress e teletrasporto in Mischia confermato; {label} Vulnerabile fino al prossimo PF subito. {note}', { name: pc.name, label: target.label, note: paid.note ?? '' }) }
}
export function resolveDreadWallCrossing(pcs: PC[], combat: Combat | null, ownerId: string, targetIds: string[], eventId: string, confirmed: boolean): DreadSpellChange {
  const owner = pcs.find((pc) => pc.id === ownerId), wall = owner?.classState?.dreadSpells?.wall
  if (!owner || !wall || !combat || wall.combatId !== combat.id || !eventId?.trim() || used(combat, ownerId, eventId, 'wall') || confirmed !== true || !targetIds.length || new Set(targetIds).size !== targetIds.length || targetIds.some((id) => !combat.adversaries.some((enemy) => enemy.id === id && validEnemy(enemy)))) return { problem: t('Conferma un nuovo attraversamento del Muro attivo e le creature coinvolte.') }
  return { combat: withReceipt({ ...combat, adversaries: combat.adversaries.map((enemy) => targetIds.includes(enemy.id) ? markAdversaryStress(enemy, 2) : enemy) }, ownerId, eventId, 'wall'), note: t('{name}: Muro della Fame, 2 Stress a ogni creatura confermata nel muro o in attraversamento.', { name: owner.name }) }
}
export function endDreadWall(pcs: PC[], ownerId: string): PC[] {
  return pcs.map((pc) => pc.id === ownerId && pc.classState?.dreadSpells?.wall ? withState(pc, { ...pc.classState.dreadSpells, wall: undefined }) : pc)
}
