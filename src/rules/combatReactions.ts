import { cursedActionProblem } from './pcAction.ts'
import type { Campaign, Combat, PC, RollRequest, TraitKey } from '../types.ts'
import { hasClass } from './classAccess.ts'
import { challengeAvailable, classRollAdvantage } from './classRoll.ts'
import { pcStats, weaponAttack } from './equipment.ts'
import { rollD20, rollDamage, rollDuality, type D20Result, type DualityInput, type DualityResult, type Rng } from './dice.ts'
import { effectiveDifficulty, effectiveThresholds, hasMark } from './hopeFear.ts'
import { applyPcEvent } from './effects.ts'
import { minionsDefeated, resolveDamage, type Resistance } from './damage.ts'
import { isUnstoppable } from './classState.ts'
import { addDamageBonus } from './beastform.ts'
import { resolveAdversaryAction } from './adversaryActions.ts'
import { moveTo, setDistance } from './stage.ts'
import { prepareUmbraScarDamage } from './umbraScars.ts'
import { t } from '../i18n/i18n.ts'

export const combatReactionSignature = (pcs: PC[], combat: Combat, campaign?: Campaign) => JSON.stringify({ pcs, combat, campaign })
export interface OpportunityRequest { eventId: string; pcId: string; enemyId: string; trait: TraitKey; modifier: number; advantage: number; disadvantage: number; confirmed: boolean; challenge?: boolean; table?: DualityInput['table'] }
export interface OpportunityDraft { request: OpportunityRequest; roll: DualityResult; signature: string; damage: string | null; umbraScars?: number }
export type OpportunityBenefit = 'stop' | 'damage' | 'follow'
/** damage è la base dell'arma, prima delle Cicatrici conservate nel draft e delle resistenze. */
export interface OpportunityResolution { benefits: OpportunityBenefit[]; damage?: number; resistance: Resistance; additionalMinions?: string[]; followZone?: string }

export function prepareOpportunity(pcs: PC[], combat: Combat, request: OpportunityRequest, rng: Rng = Math.random, campaign?: Campaign): { draft?: OpportunityDraft; problem?: string } {
  const pc = pcs.find((p) => p.id === request.pcId), enemy = combat.adversaries.find((a) => a.id === request.enemyId && !a.defeated)
  if (!request.eventId || combat.resolvedEventIds?.includes(request.eventId)) return { problem: t('Evento già risolto o non valido.') }
  if (!pc || pc.dead || pc.unconscious || !hasClass(pc, 'warrior') || !enemy) return { problem: t('Guerriero o avversario non disponibile.') }
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!request.confirmed) return { problem: t('Conferma che l’avversario stia tentando di uscire dalla Mischia.') }
  if (!Object.hasOwn(pc.traits, request.trait) || !Number.isSafeInteger(request.modifier) || Math.abs(request.modifier) > 100 || [request.advantage, request.disadvantage].some((n) => !Number.isSafeInteger(n) || n < 0 || n > 10)) return { problem: t('Tratto o modificatori non validi.') }
  const sides = request.challenge && challengeAvailable(pc) ? 20 : 12
  const advantage = request.advantage + classRollAdvantage(pc, request.trait, { attack: true, target: enemy }).length
  const tbl = request.table
  if (tbl && (!Number.isInteger(tbl.hope) || tbl.hope < 1 || tbl.hope > sides || !Number.isInteger(tbl.fear) || tbl.fear < 1 || tbl.fear > 12 || (advantage !== request.disadvantage && (!Number.isInteger(tbl.advantageDie) || tbl.advantageDie! < 1 || tbl.advantageDie! > 6)))) return { problem: t('Valori dei dadi non validi per questa reazione.') }
  const weapon = !pc.beastform && pc.primaryWeapon ? weaponAttack(pc, pc.primaryWeapon) : null
  const damage = weapon ? addDamageBonus(weapon.damage, isUnstoppable(pc) ? pc.classState!.unstoppable!.value : 0) : null
  const umbra = campaign && damage ? prepareUmbraScarDamage(pc, campaign, '0') : { bonus: 0 }
  if (umbra.problem) return { problem: umbra.problem }
  const roll = rollDuality({ modifier: pcStats(pc).traits[request.trait] + request.modifier, advantage, disadvantage: request.disadvantage, difficulty: effectiveDifficulty(enemy), hopeDie: sides, table: tbl }, rng)
  return { draft: { request, roll, signature: combatReactionSignature(pcs, combat, campaign), damage, umbraScars: umbra.bonus } }
}

/** L'opportunità è una reazione, non un nuovo tiro azione o un tiro attacco. */
export function resolveOpportunity(pcs: PC[], combat: Combat, draft: OpportunityDraft, resolution: OpportunityResolution, campaign?: Campaign): { pcs?: PC[]; combat?: Combat; note?: string; problem?: string } {
  const { eventId, enemyId, pcId } = draft.request, pc = pcs.find((p) => p.id === pcId), enemy = combat.adversaries.find((a) => a.id === enemyId)
  if (combat.resolvedEventIds?.includes(eventId)) return { problem: t('Questa opportunità è già stata risolta.') }
  if (combatReactionSignature(pcs, combat, campaign) !== draft.signature || !pc || !enemy) return { problem: t('La situazione è cambiata: prepara nuovamente la reazione.') }
  const benefits = resolution.benefits, max = !draft.roll.success ? 0 : draft.roll.crit ? 2 : 1
  if (benefits.length !== max || new Set(benefits).size !== benefits.length || benefits.some((b) => !['stop', 'damage', 'follow'].includes(b))) return { problem: t('Scegli {max} effetti diversi per questo risultato.', { max }) }
  if (!['none', 'resistant', 'immune'].includes(resolution.resistance)) return { problem: t('Resistenza non valida.') }
  const damage = benefits.includes('damage')
  if (damage && (!draft.damage || !Number.isSafeInteger(resolution.damage) || resolution.damage! < 0 || resolution.damage! > 100000)) return { problem: t('Servono arma primaria utilizzabile e danno valido.') }
  const scarBonus = damage ? draft.umbraScars ?? 0 : 0
  if (!Number.isSafeInteger(scarBonus) || scarBonus < 0 || scarBonus > 6) return { problem: t('Bonus Cicatrici non valido: prepara nuovamente la reazione.') }
  const th = effectiveThresholds(enemy), result = resolveDamage({ amount: damage ? resolution.damage! + scarBonus : 0, ...th, resistance: resolution.resistance })
  const maxMinions = damage && enemy.template.type === 'Minion' ? Math.max(0, minionsDefeated(result.effectiveDamage, enemy.template.minionThreshold) - 1) : 0
  const extra = resolution.additionalMinions ?? []
  if (new Set(extra).size !== extra.length || extra.length > maxMinions || extra.some((id) => !combat.adversaries.some((a) => a.id === id && a.id !== enemyId && !a.defeated && a.template.id === enemy.template.id))) return { problem: t('Gregari aggiuntivi non validi o troppi per il danno.') }
  let stage = combat.stage
  if (stage && benefits.includes('follow')) {
    const zone = resolution.followZone ?? stage.where[enemyId]
    if (benefits.includes('stop') && zone !== stage.where[enemyId]) return { problem: t('Non puoi fermare il nemico e spostarlo altrove con lo stesso esito.') }
    if (!stage.zones.some((z) => z.id === zone)) return { problem: t('Scegli la zona di destinazione del movimento seguito.') }
    stage = moveTo(stage, enemyId, zone)
    stage = moveTo(stage, pcId, zone)
    stage = setDistance(stage, pcId, enemyId, 'Melee')
  }
  const adversaries = combat.adversaries.map((a) => {
    if (extra.includes(a.id)) return { ...a, hpMarked: a.template.hp, defeated: true }
    if (a.id !== enemyId || !damage) return a
    const hpMarked = Math.min(a.template.hp, a.hpMarked + (a.template.type === 'Minion' && result.effectiveDamage > 0 ? a.template.hp : result.hp))
    return { ...a, hpMarked, defeated: hpMarked >= a.template.hp }
  })
  const next = draft.roll.withHope ? pc : applyPcEvent(pc, 'rollFear')
  return { pcs: pcs.map((p) => p.id === pcId ? next : p), combat: { ...combat, adversaries, stage, resolvedEventIds: [...(combat.resolvedEventIds ?? []), eventId].slice(-200) }, note: t('{name}: opportunità {total} vs {effectiveDifficulty}, {success}.{scarBonus} Reazione: nessuna Speranza, Paura o rimozione Stress ordinaria.', { name: pc.name, total: draft.roll.total, effectiveDifficulty: effectiveDifficulty(enemy), success: draft.roll.success ? benefits.map((b) => b === 'stop' ? t('impedisce lo spostamento (GM)') : b === 'follow' ? t('segue il movimento') : t('{effectiveDamage} danni dall’arma primaria', { effectiveDamage: result.effectiveDamage })).join(' e ') : 'fallita', scarBonus: scarBonus ? t(' La Forza dell’Odio: +{scarBonus} dalle Cicatrici incluso prima delle resistenze.', { scarBonus }) : '' }) }
}

export interface EnemyExperienceRequest { eventId: string; enemyId: string; experienceIndex: number; purpose: 'difficulty' | 'reaction'; confirmed: boolean; pcId?: string; trait?: TraitKey | null; publicReason?: string; difficulty?: number; modifier?: number; tableDie?: number; tableSecondDie?: number }
export interface EnemyExperienceResult { combat?: Combat; fear?: number; request?: RollRequest; roll?: D20Result; note?: string; problem?: string }
export function resolveEnemyExperience(pcs: PC[], combat: Combat, fear: number, input: EnemyExperienceRequest, rng: Rng = Math.random): EnemyExperienceResult {
  const enemy = combat.adversaries.find((a) => a.id === input.enemyId && !a.defeated), exp = enemy?.template.experiences[input.experienceIndex]
  if (!input.confirmed || !input.eventId || combat.resolvedEventIds?.includes(input.eventId) || !enemy || !Number.isInteger(input.experienceIndex) || !exp) return { problem: t('Conferma un’Esperienza pertinente e un evento non ancora risolto.') }
  const pc = pcs.find((p) => p.id === input.pcId && !p.dead)
  if (input.purpose === 'difficulty' && (!pc || (input.trait && !Object.hasOwn(pc.traits, input.trait)))) return { problem: t('Scegli il PG che effettuerà il tiro e un tratto valido.') }
  if (!['difficulty', 'reaction'].includes(input.purpose) || (input.purpose === 'reaction' && (!Number.isSafeInteger(input.difficulty) || input.difficulty! < 1 || !Number.isSafeInteger(input.modifier ?? 0) || Math.abs(input.modifier ?? 0) > 100 || (input.tableDie !== undefined && (!Number.isInteger(input.tableDie) || input.tableDie < 1 || input.tableDie > 20))))) return { problem: t('Difficoltà, modificatore o d20 della reazione non validi.') }
  const poisoned = hasMark(enemy, 'reactionPoison')
  if (input.purpose === 'reaction' && ((input.tableDie !== undefined && poisoned && (!Number.isInteger(input.tableSecondDie) || input.tableSecondDie! < 1 || input.tableSecondDie! > 20)) || (input.tableSecondDie !== undefined && (!poisoned || input.tableDie === undefined)))) return { problem: t('Spina Cadaverica: inserisci due d20 validi per lo svantaggio, oppure usa i dadi dell’app.') }
  const paid = resolveAdversaryAction(combat, fear, input.enemyId, { mode: input.purpose === 'difficulty' ? 'passive' : 'reaction', fear: 1, featureName: t('Esperienza: {name}', { name: exp.name }) })
  if (!paid.combat) return { problem: paid.problem }
  const nextCombat = { ...paid.combat, resolvedEventIds: [...(combat.resolvedEventIds ?? []), input.eventId].slice(-200) }
  if (input.purpose === 'difficulty') return { combat: nextCombat, fear: paid.fear, request: { id: input.eventId, pcId: pc!.id, pcName: pc!.name, trait: input.trait ?? null, reason: (input.publicReason ?? '').slice(0, 500), advantage: 'none', difficulty: effectiveDifficulty(enemy) + exp.bonus, showDifficulty: false, reaction: false, rolled: [], ts: Date.now() }, note: t('{label}: {name}, Difficoltà {effectiveDifficulty} + {bonus} per un solo tiro di {name2}; 1 Paura.', { label: enemy.label, name: exp.name, effectiveDifficulty: effectiveDifficulty(enemy), bonus: exp.bonus, name2: pc!.name }) }
  const dice = input.tableDie === undefined ? [] : [input.tableDie, ...(poisoned ? [input.tableSecondDie!] : [])]
  let index = 0
  const roll = rollD20({ modifier: (input.modifier ?? 0) + exp.bonus, advantage: poisoned ? -1 : 0, target: input.difficulty }, () => index < dice.length ? (dice[index++] - 0.5) / 20 : rng())
  return { combat: nextCombat, fear: paid.fear, roll, note: t('{label}: reazione {total} vs {difficulty}, {success}; {name}, 1 Paura. Il modificatore d’attacco non viene sommato.', { label: enemy.label, total: roll.total, difficulty: input.difficulty, success: roll.success ? 'riuscita' : 'fallita', name: exp.name }) }
}

export const rollOpportunityDamage = (draft: OpportunityDraft, rng: Rng = Math.random) => draft.damage ? rollDamage(draft.damage, false, rng) : null
