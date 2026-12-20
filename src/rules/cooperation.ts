import type { AdversaryInstance, Campaign, Combat, PC, TraitKey } from '../types.ts'
import { classStage } from './classState.ts'
import { subclassOf } from './classAccess.ts'
import { CORE_COUNTER, classAction, classUses } from './classActions.ts'
import { outcomeOf, parseDice, rollDie, rollDuality, rollDamage, type DamageRoll, type DualityResult, type Rng } from './dice.ts'
import { applyPcEvent, spendPcCosts } from './effects.ts'
import { handsUsed, pcStats, weaponAttack } from './equipment.ts'
import { prepareFuryBonus } from './umbraFury.ts'
import { prepareUmbraScarDamage } from './umbraScars.ts'
import { challengeAvailable, classRollAdvantage, experiencePlan, type ExperienceModes } from './classRoll.ts'
import { prepareEntryExitRoll } from './entryExit.ts'
import { settleCooperativeConversions, type CooperationSettlementOptions } from './cooperationConversion.ts'
import { colossusDefeated, colossusProblem } from './colossusCombat.ts'
import { colossusOf } from './colossusCombat.ts'
import { colossusAttackBonus } from './colossusSpace.ts'
import { spendSixShots } from './sixShots.ts'
import { prepareLineOfSight } from './lineOfSight.ts'
import { settleActionOutcome } from './actionOutcome.ts'
import { prepareQuickFire } from './quickFire.ts'
import { dreadDamageContribution, dreadStateActive, prepareDreadAction, suppressDreadFear } from './dreadStates.ts'
import { fightEuphoriaDamage } from './fightEuphoria.ts'
import { addDamageBonus } from './beastform.ts'
import { companionHopeBonus } from './companion.ts'
import { MAX_HOPE } from './constants.ts'
import { ignoresBurden } from './coreBonuses.ts'
import { victoryKeyBonus, victoryWeapon } from './weredragon.ts'
import { cursedActionProblem } from './pcAction.ts'
import { preparePairedWeapon } from './pairedWeapon.ts'
import { demigodBurdenDue, transformationRoll, type TransformationRollKind } from './transformationRoll.ts'
import { markStress } from './damage.ts'
import { hasFirstStrike, trackFirstStrike } from './firstStrike.ts'
import { resolveTrueStrike } from './trueStrike.ts'
import { hfOf } from './hopeFear.ts'
import { queuedClassRoll } from './classBenefits.ts'
import { adjustCooperativeRolls, type CooperativeAdjustments } from './cooperativeResources.ts'
import { finishTacticRoll, NO_TACTICS, prepareTacticRoll, type TacticOptions } from './tacticRoll.ts'
import { beastformActionProblem } from './beastformFeatures.ts'
import { consumeWitchCircle, hfSpellcastAuraBonus, patronFuryDamage } from './witchWarlock.ts'
import { t } from '../i18n/i18n.ts'

export type CooperationMode = 'help' | 'group' | 'tag'
export interface CooperativeActor {
  /** Attacco con l’arma Chiave contro la Forlorne collegata alla scena. */
  victoryKey?: { weaponId: string; targetId: string }
  /** Vero attacco da Mischia dichiarato prima dei dadi; mai Aiuto o reazione alleata. */
  euphoriaWeapon?: 'primary' | 'secondary' | 'brawler'
  /** Vero attacco della primaria contro un bersaglio confermato entro Mischia. */
  pairedWeaponId?: string
  quickFire?: { secondaryId: string; primaryId: string }
  id: string; trait: TraitKey; modifier: number; advantage: number; disadvantage: number
  spell?: boolean; freeHelp?: boolean; helpValue?: number; challenge?: boolean
  /** Scelta facoltativa del d20 Speranza di Tattiche, solo nel Tiro Combinato. */
  tactician?: boolean
  /** Bonus pari alla Paura, una volta per riposo, solo per il proprio tiro azione. */
  useMasteryBonus?: boolean
  /** Disattivabile se il GM ha già contato il beneficio fra le fonti manuali. */
  classAdvantage?: boolean
  /** Solo sul tiro realmente basato sull’informazione, non sul dado Aiuto. */
  entryExitId?: string | string[]
  /** Dichiara un attacco del PG contro questo segmento; assente per reazioni e dadi Aiuto. */
  colossusTargetId?: string
  /** Conferma esplicita di un vero attacco con il Revolver, esclusi dadi Aiuto e reazioni alleate. */
  sixShotsWeaponId?: string
  /** Il partecipante conferma Linea di Tiro su questo Fucile per il proprio attacco. */
  lineOfSightWeaponId?: string
  table?: { hope: number; fear: number; advantageDie?: number; /** d10 della Forma di Lupo all'attacco, tirato al tavolo */ extra?: number }
  /** Il tiro è un attacco: Forma di Lupo +1d10 al tiro e al danno */
  attack?: boolean
  /** Vampiro: un gettone Nutrirsi per il Dado Paura d20, solo per un tiro azione */
  feed?: boolean
  /** Esperienze del partecipante che tira (indici della sua scheda): 1 Speranza ciascuna, pagata da lui */
  experiences?: number[]
  experienceModes?: ExperienceModes
  /** Tattiche durante Aiuto: Esperienza del helper, Speranza del beneficiario. */
  tacticianExperience?: number
  targetId?: string
  nemesisSwap?: boolean
  conversationD20?: boolean
  tactics?: TacticOptions
  /** Dado A Raccolta del partecipante che tira, aggiunto al suo tiro */
  rallyDieId?: string
  /** Arma equipaggiata usata nel vero attacco dichiarato (veleni e privilegi legati all'arma) */
  weaponId?: string
}
export interface CooperationRequest { mode: CooperationMode; actors: CooperativeActor[]; difficulty: number; confirmed: boolean; /** Radice degli identificativi degli attacchi: Primo Colpo, Colpo Preciso e capacità sul danno */ id?: string }
export interface CooperativeEuphoria { pcId: string; damage: string; type: string }
export interface CooperationDraft { request: CooperationRequest; pcs: PC[]; rolls: DualityResult[]; notes: string[]; costs: string[]; signature: string; fear?: number; dreadEventId?: string; euphoria?: CooperativeEuphoria[]; keyDamage?: CooperativeEuphoria[]; pairedDamage?: CooperativeEuphoria[] }
const braveMaster = (p: PC) => subclassOf(p, 'warrior') === 'Chiamata del Coraggio' && classStage(p, 'warrior') === 'mastery'
export const cooperationSignature = (pcs: PC[], campaign?: Campaign, combat?: Combat | null) => JSON.stringify(combat ? [pcs, campaign, combat] : campaign ? [pcs, campaign] : pcs)
export const unlimitedColossusTags = (combat?: Combat | null) => Array.isArray(combat?.colossi) && combat.colossi.some((g) => !colossusProblem(combat, g) && !colossusDefeated(combat, g))
export function tacticianAvailable(pc: Pick<PC, 'domainCards'>): boolean {
  return pc.domainCards.some((entry) => entry.inLoadout && !entry.exhausted && !entry.permanentVault
    && entry.card.level === 3 && entry.card.type === 'Ability'
    && ['bone', 'ossa'].includes(entry.card.domain.trim().toLowerCase())
    && ['tattiche', 'tactician'].includes(entry.card.name.trim().toLowerCase()))
}

/** La stessa fonte determina il dado fisico, quello dell'app e i limiti dell'interfaccia. */
export function cooperationHopeDie(pc: PC, actor: CooperativeActor, mode: CooperationMode): 12 | 20 {
  return actor.challenge && challengeAvailable(pc) || mode === 'tag' && actor.tactician === true && tacticianAvailable(pc) || actor.conversationD20 === true && pc.effects?.some((e) => e.id.startsWith('core:benefit:contact-conversation:')) ? 20 : 12
}

export function helpSides(helper: PC, spell: boolean): number {
  if (subclassOf(helper, 'bard') === 'Oratore' && classStage(helper, 'bard') === 'mastery') return 10
  if (helper.beastform?.features.some((feature) => /^(compagno|companion)$/i.test(feature.name.trim()))) return 8
  return spell && subclassOf(helper, 'sorcerer') === 'Potere Primordiale' && classStage(helper, 'sorcerer') !== 'foundation' ? 8 : 6
}
export function tagCost(initiator: PC, partner: PC) { return initiator.id !== partner.id && braveMaster(partner) ? 2 : 3 }
export const ENCHANTED_HELP = 'core:enchanted-help'
export const canEnchantHelp = (pc: PC) => subclassOf(pc, 'sorcerer') === 'Potere Primordiale' && classStage(pc, 'sorcerer') !== 'foundation'
export function swapCooperativeDice(roll: DualityResult): DualityResult {
  const withHope = roll.crit || roll.fear > roll.hope
  return { ...roll, hope: roll.fear, fear: roll.hope, withHope, outcome: roll.success === undefined ? undefined : outcomeOf(roll.success, withHope, roll.crit) }
}
export function tagUses(pc: PC) {
  const max = braveMaster(pc) ? 2 : 1, old = pc.resources?.find((r) => r.id === 'core:tag-team')
  return Math.max(0, max - (old ? old.max - old.current : 0))
}
function consumeCounter(pc: PC, id: string, name: string, max = 1): PC {
  const old = pc.resources?.find((r) => r.id === id), used = old ? old.max - old.current : 0
  return { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== id), { id, name, source: 'Privilegio core', max, current: max - used - 1, refresh: 'session' }] }
}

/** Nessuna scrittura: tutti i partecipanti e i costi sono verificati prima del primo dado. */
/** Aiuto: solo il beneficiario fa un tiro azione. Gruppo: gli alleati fanno reazioni. Combinato: due tiri azione. */
export function cooperationRollKind(mode: CooperationMode, index: number): TransformationRollKind {
  return index === 0 || mode === 'tag' ? 'action' : mode === 'group' ? 'reaction' : 'help'
}
const declaresAttack = (a: CooperativeActor) => [a.euphoriaWeapon, a.victoryKey, a.pairedWeaponId, a.quickFire, a.sixShotsWeaponId, a.lineOfSightWeaponId, a.colossusTargetId].some((x) => x !== undefined && x !== '')

/** Chi fa davvero un attacco: il tiro azione dichiarato come attacco, mai un dado Aiuto o una reazione alleata. */
export function cooperativeAttackers(draft: Pick<CooperationDraft, 'request'>): { id: string; index: number }[] {
  return draft.request.actors.flatMap((a, index) => (index === 0 || draft.request.mode === 'tag') && (a.attack === true || declaresAttack(a)) ? [{ id: a.id, index }] : [])
}
export const cooperativeAttackId = (draft: Pick<CooperationDraft, 'request'>, pcId: string): string => draft.request.id ? `${draft.request.id}:${pcId}` : ''
/** Arma dichiarata per l'attacco, esplicita o ricavata dalle altre dichiarazioni sulla stessa arma */
export function cooperativeWeaponId(a: CooperativeActor, pc: PC): string | undefined {
  const euphoria = a.euphoriaWeapon === 'primary' ? pc.primaryWeapon?.id : a.euphoriaWeapon === 'secondary' ? pc.secondaryWeapon?.id : undefined
  return a.weaponId ?? euphoria ?? a.pairedWeaponId ?? a.victoryKey?.weaponId ?? a.quickFire?.primaryId ?? a.sixShotsWeaponId ?? a.lineOfSightWeaponId
}

/** Semidi che hanno fallito il proprio tiro: nel Combinato conta l’esito scelto, nel Gruppo ciascuna reazione. */
export function cooperationBurdenIds(draft: Pick<CooperationDraft, 'request' | 'rolls' | 'pcs'>, chosen = 0): string[] {
  const { mode, actors } = draft.request
  const rolled = mode === 'tag' ? actors.map((a) => ({ id: a.id, roll: draft.rolls[chosen] })) : mode === 'group' ? actors.map((a, i) => ({ id: a.id, roll: draft.rolls[i] })) : [{ id: actors[0].id, roll: draft.rolls[0] }]
  return rolled.filter(({ id, roll }) => { const pc = draft.pcs.find((p) => p.id === id); return !!pc && !!roll && demigodBurdenDue(pc, roll) }).map(({ id }) => id)
}

export function prepareCooperation(pcs: PC[], request: CooperationRequest, rng: Rng = Math.random, campaign?: Campaign, combat?: Combat | null, fear = 0): { draft?: CooperationDraft; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const { actors, mode } = request
  const unlimited = unlimitedColossusTags(combat)
  if (!Number.isSafeInteger(fear) || fear < 0 || fear > 12) return fail(t('Paura corrente non valida per i bonus Terrore.'))
  if (!request.confirmed) return fail(t('Conferma che la collaborazione sia possibile nella situazione narrata.'))
  if (!['help', 'group', 'tag'].includes(mode) || !Number.isSafeInteger(request.difficulty) || request.difficulty < 1) return fail(t('Modalità o Difficoltà non valida.'))
  if (actors.length < 2 || (mode === 'tag' && actors.length !== 2) || new Set(actors.map((a) => a.id)).size !== actors.length) return fail(t('Scegli partecipanti diversi: almeno due, esattamente due per il Combinato.'))
  const participants = actors.map((a) => pcs.find((p) => p.id === a.id))
  if (participants.some((p) => !p || p.dead || p.unconscious)) return fail(t('Un partecipante non è disponibile.'))
  for (const [index, participant] of participants.entries()) {
    const blocked = cursedActionProblem(participant!) || (cooperationRollKind(mode, index) === 'action' ? beastformActionProblem(participant!) : null)
    if (blocked) return fail(blocked)
  }
  for (const [i, a] of actors.entries()) {
    const action = cooperationRollKind(mode, i) === 'action', attack = a.attack === true || declaresAttack(a)
    if (a.targetId !== undefined && (typeof a.targetId !== 'string' || !combat?.adversaries.some((e) => e.id === a.targetId && !e.defeated))) return fail(t('Bersaglio del tiro cooperativo non disponibile.'))
    if (a.nemesisSwap !== undefined && typeof a.nemesisSwap !== 'boolean' || a.nemesisSwap && (!action || !attack || !a.targetId || !participants[i]!.effects?.some((e) => e.id === `core:benefit:nemesis:${a.targetId}`))) return fail(t('Nemesi richiede il vero attacco azione contro il proprio bersaglio prioritario.'))
    if (a.conversationD20 !== undefined && typeof a.conversationD20 !== 'boolean' || a.conversationD20 && (!action || !participants[i]!.effects?.some((e) => e.id.startsWith('core:benefit:contact-conversation:')))) return fail(t('Contatti Affidabili richiede una conversazione pertinente e il beneficio ancora disponibile.'))
    if (a.experienceModes !== undefined && (!a.experienceModes || !Array.isArray(a.experienceModes.stressKeys) || !a.experienceModes.mastery || typeof a.experienceModes.mastery !== 'object' || Array.isArray(a.experienceModes.mastery))) return fail(t('Scelte di Iniziato e Padronanza Affinata non valide.'))
  }
  // Trasformazioni con la stessa preparazione del tiro individuale: azione, reazione o semplice dado Aiuto
  const transforms = actors.map((a, i) => {
    if (a.attack !== undefined && typeof a.attack !== 'boolean' || a.feed !== undefined && typeof a.feed !== 'boolean') return { ...transformationRoll(participants[i]!, 'help'), problem: t('Dichiarazione di attacco o Nutrirsi non valida.') }
    if (a.attack && i > 0 && mode !== 'tag') return { ...transformationRoll(participants[i]!, 'help'), problem: t('L’attacco è il tiro dell’iniziatore o dei partecipanti del Combinato, non un dado Aiuto o una reazione alleata.') }
    return transformationRoll(participants[i]!, cooperationRollKind(mode, i), { attack: a.attack === true || declaresAttack(a), feed: a.feed === true })
  })
  if (transforms.some((t) => t.problem)) return fail(transforms.find((t) => t.problem)!.problem!)
  const disadvantages = actors.map((a, i) => a.disadvantage + transforms[i].disadvantage)
  for (const [i, a] of actors.entries()) if (a.weaponId !== undefined) {
    const pc = participants[i]!
    if (typeof a.weaponId !== 'string' || ![pc.primaryWeapon?.id, pc.secondaryWeapon?.id].includes(a.weaponId) || !(a.attack === true || declaresAttack(a)) || cooperationRollKind(mode, i) !== 'action') return fail(t('Arma dell’attacco non valida: dev’essere equipaggiata e usata nel vero attacco del partecipante, non in un dado Aiuto o in una reazione.'))
  }
  // Esperienze e A Raccolta: risolutori del tiro singolo, per il solo partecipante che tira e con le sue risorse
  const experiencePlans = actors.map((a, i) => {
    if (a.experiences === undefined) return { hope: 0, stress: 0, bonus: 0 }
    if (!Array.isArray(a.experiences) || a.experiences.some((n) => !Number.isSafeInteger(n) || n < 0)) return { hope: 0, stress: 0, bonus: 0, problem: t('Esperienze non valide.') }
    if (a.experiences.length && cooperationRollKind(mode, i) === 'help') return { hope: 0, stress: 0, bonus: 0, problem: t('Le Esperienze si aggiungono a un tiro azione o di reazione, non al dado Aiuto.') }
    return experiencePlan(participants[i]!, a.experiences, [], a.experienceModes)
  })
  if (experiencePlans.some((e) => e.problem)) return fail(experiencePlans.find((e) => e.problem)!.problem!)
  let tacticianBonus = 0, tacticianHope = 0
  for (const [i, a] of actors.entries()) if (a.tacticianExperience !== undefined) {
    const experience = participants[i]!.experiences[a.tacticianExperience]
    if (mode !== 'help' || i === 0 || !tacticianAvailable(participants[i]!) || !Number.isSafeInteger(a.tacticianExperience) || a.tacticianExperience < 0 || !experience?.name || !Number.isSafeInteger(experience.bonus)) return fail(t('Tattiche Aiuto richiede una sola Esperienza valida dell’aiutante e la sua carta disponibile.'))
    tacticianBonus += experience.bonus; tacticianHope++
  }
  const rallies = actors.map((a, i) => {
    if (a.rallyDieId === undefined) return null
    const die = participants[i]!.classState?.rallyDice?.find((d) => d.id === a.rallyDieId)
    return die && cooperationRollKind(mode, i) !== 'help' ? die : undefined
  })
  if (rallies.some((r) => r === undefined)) return fail(t('Il Dado A Raccolta non è più disponibile o non si aggiunge al dado Aiuto.'))
  const extraDice = actors.map((_, i) => [transforms[i].rollDice, rallies[i] ? `1d${rallies[i]!.sides}` : ''].filter(Boolean).join('+'))
  const extraRange = actors.map((_, i) => ({ min: (transforms[i].rollDice ? 1 : 0) + (rallies[i] ? 1 : 0), max: (transforms[i].rollDice ? 10 : 0) + (rallies[i]?.sides ?? 0) }))
  const pairedBonuses = actors.map(() => 0), pairedDamage: CooperativeEuphoria[] = []
  for (const [i, a] of actors.entries()) if (a.pairedWeaponId !== undefined) {
    if ((i > 0 && mode !== 'tag') || a.spell || (a.euphoriaWeapon !== undefined && a.euphoriaWeapon !== 'primary')
      || (a.victoryKey !== undefined && a.victoryKey?.weaponId !== a.pairedWeaponId)
      || (a.quickFire !== undefined && a.quickFire?.primaryId !== a.pairedWeaponId)
      || (a.sixShotsWeaponId !== undefined && a.sixShotsWeaponId !== a.pairedWeaponId)
      || (a.lineOfSightWeaponId !== undefined && a.lineOfSightWeaponId !== a.pairedWeaponId)) return fail(t('Accoppiato richiede il vero attacco della stessa primaria contro un bersaglio entro Mischia, non Aiuto, reazioni alleate o incantesimi.'))
    const pc = participants[i]!, prepared = preparePairedWeapon(pc, a.pairedWeaponId, true)
    if (prepared.problem) return fail(prepared.problem)
    pairedBonuses[i] = prepared.bonus
    pairedDamage.push({ pcId: pc.id, damage: addDamageBonus(weaponAttack(pc, pc.primaryWeapon!).damage, prepared.bonus), type: pc.primaryWeapon!.damageType })
  }
  const keyDamage: CooperativeEuphoria[] = []
  for (const [i, a] of actors.entries()) if (a.victoryKey !== undefined) {
    const pc = participants[i]!, key = a.victoryKey, weapon = key && victoryWeapon(pc, key.weaponId)
    if (!campaign || !key || !weapon || a.spell || (i > 0 && mode !== 'tag')) return fail(t('La Chiave richiede il vero attacco del partecipante, non Aiuto o reazione alleata.'))
    const bonus = victoryKeyBonus(pc, campaign, combat ?? null, key.weaponId, key.targetId)
    if (bonus.problem || bonus.bonus !== 1) return fail(bonus.problem ?? t('Collega arma Chiave e Forlorne alla scena corrente prima del tiro.'))
    if (a.euphoriaWeapon && (a.euphoriaWeapon === 'primary' ? pc.primaryWeapon?.id : a.euphoriaWeapon === 'secondary' ? pc.secondaryWeapon?.id : '') !== key.weaponId || a.quickFire && a.quickFire.primaryId !== key.weaponId || a.sixShotsWeaponId !== undefined && a.sixShotsWeaponId !== key.weaponId || a.lineOfSightWeaponId !== undefined && a.lineOfSightWeaponId !== key.weaponId) return fail(t('Le dichiarazioni devono riguardare la stessa arma Chiave.'))
    const stats = pcStats(pc)
    keyDamage.push({ pcId: pc.id, damage: addDamageBonus(weaponAttack(pc, weapon, { ...stats, proficiency: stats.proficiency + 1 }).damage, pairedBonuses[i]), type: weapon.damageType })
  }
  const euphoria: CooperativeEuphoria[] = []
  for (const [i, a] of actors.entries()) {
    if (a.euphoriaWeapon === undefined) continue
    const p = participants[i]!, slot = a.euphoriaWeapon, baseStats = pcStats(p), stats = { ...baseStats, proficiency: baseStats.proficiency + Number(keyDamage.some((k) => k.pcId === p.id)) }
    const weapon = slot === 'primary' ? p.primaryWeapon : slot === 'secondary' ? p.secondaryWeapon : null
    const boosted = fightEuphoriaDamage(p, slot, stats, true, true)
    if ((i > 0 && mode !== 'tag') || a.spell || p.beastform || !boosted || (slot === 'secondary' && !ignoresBurden(p) && handsUsed(p) > 2)
      || ![p.hope, p.scars, p.stressMarked, p.stressMax].every(Number.isSafeInteger) || p.hope < 0 || p.scars < 0 || p.scars > MAX_HOPE || p.stressMarked < 0 || p.stressMax < 1 || p.stressMarked > p.stressMax
      || (a.quickFire !== undefined && slot !== 'primary') || (a.sixShotsWeaponId !== undefined && a.sixShotsWeaponId !== weapon?.id) || (a.lineOfSightWeaponId !== undefined && a.lineOfSightWeaponId !== weapon?.id)) return fail(t('Ebrezza della Lotta richiede Maestria, risorse valide e il vero attacco con un’arma da Mischia equipaggiata o il Colpo del Lottatore. Controlla le altre dichiarazioni dello stesso attacco.'))
    euphoria.push({ pcId: p.id, damage: addDamageBonus(boosted.damage, (slot === 'brawler' ? stats.damageBonus : 0) + pairedBonuses[i]), type: weapon?.damageType ?? 'phy' })
  }
  for (const pc of participants) {
    const prepared = prepareFuryBonus(pc!, campaign, mode === 'tag' || !!pc!.hf?.wolfForm)
    if (prepared.problem) return fail(prepared.problem)
  }
  const information = actors.map((a, i) => prepareEntryExitRoll(participants[i]!, a.entryExitId))
  if (information.some((p) => p.problem)) return fail(information.find((p) => p.problem)!.problem!)
  if (mode === 'help' && information.slice(1).some((p) => p.advantage)) return fail(t('L’informazione dà vantaggio al tiro pertinente, non al dado Aiuto.'))
  for (const [i, a] of actors.entries()) if (a.colossusTargetId) {
    if (i > 0 && mode !== 'tag') return fail(t('La posizione sul colosso dà vantaggio agli attacchi, non ai dadi Aiuto o alle reazioni alleate.'))
    if (!combat || !colossusOf(combat, a.colossusTargetId) || !combat.adversaries.some((enemy) => enemy.id === a.colossusTargetId && !enemy.defeated)) return fail(t('Segmento bersaglio non disponibile per l’attacco cooperativo.'))
  }
  const positionAdvantages = actors.map((a) => colossusAttackBonus(combat, a.id, a.colossusTargetId ?? ''))
  const sights = actors.map((a, i): ReturnType<typeof prepareLineOfSight> => {
    if (a.lineOfSightWeaponId === undefined) return { hopeCost: 0, advantage: 0 }
    if (!campaign || typeof a.lineOfSightWeaponId !== 'string' || !a.lineOfSightWeaponId || (i > 0 && mode !== 'tag')) return { hopeCost: 0, advantage: 0, problem: t('Linea di Tiro richiede il vero attacco del partecipante, non un dado Aiuto o una reazione alleata.') }
    return prepareLineOfSight(participants[i]!, campaign, a.lineOfSightWeaponId, true)
  })
  if (sights.some((s) => s.problem)) return fail(sights.find((s) => s.problem)!.problem!)
  const advantages = actors.map((a, i) => a.advantage + information[i].advantage + positionAdvantages[i] + sights[i].advantage + (a.classAdvantage === false ? 0 : classRollAdvantage(participants[i]!, a.trait, { attack: a.attack === true || declaresAttack(a), target: combat?.adversaries.find((e) => e.id === (a.targetId ?? a.tactics?.targetId)) }).length))
  const rollModifiers: number[] = []
  const tacticInputs: (PC | undefined)[] = []
  const tacticOptions = actors.map((a) => ({ ...NO_TACTICS, ...a.tactics, targetId: a.targetId ?? a.tactics?.targetId ?? '' }))
  let next = [...pcs]
  const costs: string[] = [], notes: string[] = []
  const dreadEventId = `cooperation:${request.id ?? crypto.randomUUID()}`
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i], p = participants[i]!
    const rolls = mode !== 'help' || i === 0
    if (a.useMasteryBonus !== undefined && typeof a.useMasteryBonus !== 'boolean' || a.useMasteryBonus && cooperationRollKind(mode, i) !== 'action') return fail(t('Padronanza del Terrore richiede il proprio tiro azione, non Aiuto o una reazione alleata.'))
    if (a.tactician !== undefined && typeof a.tactician !== 'boolean') return fail(t('Conferma esplicitamente la scelta di Tattiche.'))
    if (a.tactician) {
      if (mode !== 'tag') return fail(t('Il d20 Speranza di Tattiche è disponibile soltanto nel Tiro Combinato.'))
      if (!tacticianAvailable(p)) return fail(t('Tattiche richiede la carta Ossa di livello 3 disponibile in dotazione.'))
      if (a.challenge) return fail(t('Scegli una sola fonte per il d20 Speranza: Tattiche oppure Raccogliere la Sfida.'))
      notes.push(t('{name}: Tattiche · Dado Speranza d20 nel Combinato', { name: p.name }))
    }
    if (rolls && a.challenge && !challengeAvailable(p)) return fail(t('Raccogliere la Sfida richiede Specializzazione del Coraggio e al massimo 2 PF liberi.'))
    const sides = cooperationHopeDie(p, a, mode)
    if (!Object.hasOwn(p.traits, a.trait) || !Number.isSafeInteger(a.modifier) || Math.abs(a.modifier) > 100 || ![a.advantage, a.disadvantage].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 10)) return fail(t('Tratto o modificatori non validi.'))
    if (rolls) {
      const stats = pcStats(p), trait = stats.traits[a.trait], spellcast = a.spell ? stats.spellcastBonus + hfSpellcastAuraBonus(p) : 0
      const modifier = trait + a.modifier + spellcast + transforms[i].modifier + experiencePlans[i].bonus + (i === 0 ? tacticianBonus : 0) + (a.attack === true || declaresAttack(a) ? stats.attackBonus : 0)
      if (a.spell !== undefined && typeof a.spell !== 'boolean' || ![trait, spellcast, modifier].every(Number.isSafeInteger)) return fail(t('Tratto effettivo o bonus Incantesimo non valido: nessun dado tirato.'))
      rollModifiers[i] = modifier
    }
    const ordinaryNet = advantages[i] - disadvantages[i]
    const needsD6 = mode === 'help' ? ordinaryNet > 0 || ordinaryNet + actors.length - 1 < 0 : ordinaryNet !== 0
    if (a.table && rolls && (!Number.isInteger(a.table.hope) || a.table.hope < 1 || a.table.hope > sides || !Number.isInteger(a.table.fear) || a.table.fear < 1 || a.table.fear > transforms[i].fearSides || (needsD6 && (!Number.isInteger(a.table.advantageDie) || a.table.advantageDie! < 1 || a.table.advantageDie! > 6)) || (extraDice[i] && (!Number.isInteger(a.table.extra) || a.table.extra! < extraRange[i].min || a.table.extra! > extraRange[i].max)))) return fail(t('Controlla i valori dei dadi al tavolo, compreso il d6 del vantaggio effettivo, il Dado Paura d20 di Nutrirsi e i dadi extra (d10 della Forma di Lupo, A Raccolta).'))
    notes.push(...transforms[i].notes)
    if (rolls && a.classAdvantage !== false) for (const source of classRollAdvantage(p, a.trait)) notes.push(t('{name}: vantaggio da {source}', { name: p.name, source }))
    let paid = information[i].pc!
    if (a.conversationD20) paid = { ...paid, effects: paid.effects?.filter((e) => !e.id.startsWith('core:benefit:contact-conversation:')) }
    if (cooperationRollKind(mode, i) === 'action' && (dreadStateActive(paid, 'dread-dread-avatar') || a.useMasteryBonus)) {
      const dread = prepareDreadAction([paid], [paid], paid.id, `${dreadEventId}:${paid.id}`, fear, !!a.useMasteryBonus, campaign)
      if (!dread.pcs) return fail(dread.problem ?? t('Terrore non disponibile per l’azione cooperativa.'))
      paid = dread.pcs[0]
      rollModifiers[i] += dread.modifier ?? 0
      if (dread.note) costs.push(`${p.name}: ${dread.note}`)
    }
    if (i === 0 && tacticianHope) {
      const payment = spendPcCosts(paid, { hope: tacticianHope }, pcStats(paid).armorScore)
      if (!payment.pc) return fail(`${p.name}: ${payment.problem}`)
      paid = payment.pc; costs.push(t('{name}: {tacticianHope} Speranze per le Esperienze degli aiutanti con Tattiche, +{tacticianBonus} al proprio tiro', { name: p.name, tacticianHope, tacticianBonus }))
    }
    if (a.tactics) {
      const tactic = tacticOptions[i], action = cooperationRollKind(mode, i) === 'action'
      if ([tactic.focusNew, tactic.focusRetry, tactic.dominant, tactic.storeSlayer, tactic.rerollOnes].some((flag) => typeof flag !== 'boolean') || !Number.isSafeInteger(tactic.slayerAttack) || tactic.slayerAttack < 0) return fail(t('Scelte Focus/Sterminatore non valide.'))
      if (!action && [tactic.focusNew, tactic.focusRetry, tactic.dominant, tactic.storeSlayer, tactic.slayerAttack, tactic.rerollOnes].some(Boolean)) return fail(t('Focus e Sterminatore richiedono il proprio tiro azione, non Aiuto o reazioni alleate.'))
      if (a.table && (tactic.focusRetry && !tactic.retryValues || tactic.slayerAttack > 0 && !tactic.slayerValues)) return fail(t('Completa i dadi fisici del possibile rilancio Focus e dello Sterminatore.'))
      tacticInputs[i] = paid
      const prepared = prepareTacticRoll(paid, tactic, combat ?? null, a.attack === true || declaresAttack(a), !action, 0, () => 0, { hope: cooperationHopeDie(p, a, mode), fear: transforms[i].fearSides })
      if (!prepared.pc) return fail(`${p.name}: ${prepared.problem}`)
      paid = prepared.pc
      if (tactic.focusNew || tactic.dominant) costs.push(t('{name}: {part} Speranza per Focus/Predatore Dominante', { name: p.name, part: Number(tactic.focusNew) + Number(tactic.dominant) }))
      if (tactic.slayerAttack) costs.push(t('{name}: {slayerAttack} Dadi dello Sterminatore sul proprio attacco', { name: p.name, slayerAttack: tactic.slayerAttack }))
    }
    if (transforms[i].feed) {
      paid = { ...paid, hf: { ...hfOf(paid), feedTokens: hfOf(paid).feedTokens - 1 } }
      costs.push(t('{name}: 1 gettone Nutrirsi', { name: p.name }))
    }
    if (experiencePlans[i].hope || experiencePlans[i].stress) {
      const payment = spendPcCosts(paid, { hope: experiencePlans[i].hope, stress: experiencePlans[i].stress }, pcStats(p).armorScore)
      if (!payment.pc) return fail(`${p.name}: ${payment.problem}`)
      paid = payment.pc
      costs.push(t('{name}: Esperienze {v}, {hope} Speranza, +{bonus} al proprio tiro', { name: p.name, v: a.experiences!.map((n) => p.experiences[n].name).join(', '), hope: experiencePlans[i].hope, bonus: experiencePlans[i].bonus }))
    }
    if (rallies[i]) {
      const spent = classAction([paid], p.id, { kind: 'rallySpend', dieId: rallies[i]!.id, purpose: 'roll', hopeCost: 0 }, () => 'unused')
      if (!spent.pcs) return fail(spent.problem ?? t('Dado A Raccolta non disponibile.'))
      paid = spent.pcs[0]
      costs.push(t('{name}: Dado A Raccolta d{sides} sul proprio tiro', { name: p.name, sides: rallies[i]!.sides }))
    }
    if (a.quickFire !== undefined) {
      if (!campaign || (i > 0 && mode !== 'tag') || !a.quickFire) return fail(t('Tiro Rapido richiede il vero attacco primario, non dadi Aiuto o reazioni alleate.'))
      const quick = prepareQuickFire(paid, campaign, a.quickFire.secondaryId, a.quickFire.primaryId, true)
      if (quick.problem) return fail(quick.problem)
      const payment = spendPcCosts(paid, { hope: quick.hopeCost }, pcStats(p).armorScore)
      if (!payment.pc) return fail(`${p.name}: ${payment.problem}`)
      paid = payment.pc; costs.push(t('{name}: 2 Speranze per Tiro Rapido, +4 al solo danno primario di questo attacco', { name: p.name }))
    }
    if (sights[i].hopeCost) {
      const payment = spendPcCosts(paid, { hope: sights[i].hopeCost }, pcStats(p).armorScore)
      if (!payment.pc) return fail(`${p.name}: ${payment.problem}`)
      paid = payment.pc; costs.push(t('{name}: 2 Speranze per Linea di Tiro', { name: p.name }))
      notes.push(t('{name}: vantaggio da Linea di Tiro già incluso', { name: p.name }))
    }
    if (a.sixShotsWeaponId !== undefined) {
      if (!campaign || typeof a.sixShotsWeaponId !== 'string' || !a.sixShotsWeaponId || (i > 0 && mode !== 'tag')) return fail(t('Sei Colpi richiede un vero attacco del partecipante, non un dado Aiuto o una reazione alleata.'))
      const ammunition = spendSixShots(paid, campaign, a.sixShotsWeaponId)
      if (!ammunition.pc || ammunition.spent !== 1) return fail(ammunition.problem ?? t('Conferma un Revolver con gestione Sei Colpi attiva.'))
      paid = ammunition.pc; costs.push(t('{name}: 1 Munizione per Sei Colpi', { name: p.name }))
    }
    if (information[i].advantage) notes.push(t('{name}: vantaggio da Entra & Esci, informazione pertinente confermata', { name: p.name }))
    if (positionAdvantages[i]) notes.push(t('{name}: vantaggio contro il segmento occupato', { name: p.name }))
    if (mode === 'help' && i > 0) {
      const die = helpSides(p, !!actors[0].spell)
      if (a.helpValue !== undefined && (!Number.isInteger(a.helpValue) || a.helpValue < 1 || a.helpValue > die)) return fail(t('Il dado Aiuto di {name} deve essere fra 1 e {die}.', { name: p.name, die }))
      if (a.freeHelp) {
        if (subclassOf(p, 'bard') !== 'Oratore' || classStage(p, 'bard') === 'foundation' || classUses(p, CORE_COUNTER.eloquent) < 1) return fail(t('Aiuto gratuito di Eloquente non disponibile.'))
        paid = consumeCounter(p, CORE_COUNTER.eloquent, t('Eloquente'))
        costs.push(t('{name}: Eloquente (sessione)', { name: p.name }))
      } else {
        const payment = spendPcCosts(p, { hope: 1 }, pcStats(p).armorScore)
        if (!payment.pc) return fail(`${p.name}: ${payment.problem}`)
        paid = payment.pc; costs.push(t('{name}: 1 Speranza', { name: p.name }))
      }
    }
    if (mode === 'tag' && i === 0) {
      if (!unlimited && tagUses(p) < 1) return fail(t('L’iniziatore ha esaurito i propri Tiri Combinati per questa sessione.'))
      const cost = tagCost(p, participants[1]!), payment = spendPcCosts(paid, { hope: cost }, pcStats(p).armorScore)
      if (!payment.pc) return fail(`${p.name}: ${payment.problem}`)
      paid = unlimited ? payment.pc : consumeCounter(payment.pc, 'core:tag-team', t('Tiro Combinato'), braveMaster(p) ? 2 : 1)
      costs.push(t('{name}: {cost} Speranze{unlimited}', { name: p.name, cost, unlimited: unlimited ? t('; Colosso: nessun uso per sessione consumato') : t(' e 1 uso Combinato') }))
    }
    next = next.map((pc) => pc.id === p.id ? paid : pc)
  }
  const rolls = actors.map((a, i) => {
    const pc = participants[i]!
    if (mode === 'help' && i > 0) return null
    // In Aiuto le fonti si compongono una sola volta sotto, insieme ai dadi degli aiutanti.
    const tacticBonus = tacticInputs[i] ? prepareTacticRoll(tacticInputs[i]!, tacticOptions[i], combat ?? null, a.attack === true || declaresAttack(a), cooperationRollKind(mode, i) !== 'action', 0, rng, { hope: cooperationHopeDie(pc, a, mode), fear: transforms[i].fearSides }).bonus : 0
    const rolled = rollDuality({ modifier: rollModifiers[i] + tacticBonus, advantage: mode === 'help' ? 0 : advantages[i], disadvantage: mode === 'help' ? 0 : disadvantages[i], difficulty: request.difficulty, hopeDie: cooperationHopeDie(pc, a, mode), fearDie: transforms[i].fearSides, ...(extraDice[i] ? { extraDice: extraDice[i] } : {}), table: a.table && { ...a.table, extra: extraDice[i] ? a.table.extra : 0 } }, rng)
    const queued = queuedClassRoll(next.find((p) => p.id === a.id)!, rolled, a.attack === true || declaresAttack(a), a.targetId ?? a.tactics?.targetId ?? '', !!a.nemesisSwap, cooperationRollKind(mode, i) !== 'action')
    next = next.map((p) => p.id === a.id ? queued.pc : p)
    return queued.roll
  })
  let lead = rolls[0]!
  if (mode === 'group') {
    const bonus = rolls.slice(1).reduce((n, r, i) => { const value = r!.success ? 1 : -1; notes.push(t('{name}: reazione {total}, {value}', { name: participants[i + 1]!.name, total: r!.total, value: value > 0 ? '+1' : '−1' })); return n + value }, 0)
    lead = { ...lead, modifier: lead.modifier + bonus, total: lead.total + bonus }
  }
  if (mode === 'help') {
    const net = advantages[0] + actors.length - 1 - disadvantages[0]
    // Gli Aiuti non si sommano. Le fonti ordinarie si annullano con lo svantaggio.
    const dice: number[] = []
    if (net > 0) {
      const ordinary = Math.max(0, advantages[0] - disadvantages[0])
      for (let i = 0; i < ordinary; i++) dice.push(actors[0].table?.advantageDie ?? rollDie(6, rng))
      const cancelled = Math.max(0, disadvantages[0] - advantages[0])
      for (let i = 1; i < actors.length; i++) {
        const sides = helpSides(participants[i]!, !!actors[0].spell), value = actors[i].helpValue ?? rollDie(sides, rng)
        notes.push(t('{name}: Aiuto d{sides} = {value}{i}', { name: participants[i]!.name, sides, value, i: i <= cancelled ? t(' (fonte annullata)') : '' }))
        if (i > cancelled) dice.push(value)
      }
    } else if (net < 0) dice.push(actors[0].table?.advantageDie ?? rollDie(6, rng))
    const applied = net > 0 ? Math.max(...dice) : net < 0 ? -dice[0] : 0
    lead = { ...lead, total: lead.total - lead.advantageApplied + applied, advantageDice: dice, advantageApplied: applied }
  }
  const finalRolls = [lead, ...rolls.slice(1).filter((r): r is DualityResult => !!r)].map((r) => { const success = r.crit || r.total >= request.difficulty; return { ...r, success, outcome: outcomeOf(success, r.withHope, r.crit) } })
  // Benedetto e Forma di Lupo si aggiungono al danno degli attacchi dichiarati, una sola volta per attaccante
  const withExtras = (list: CooperativeEuphoria[]) => list.map((attack) => { const extras = transforms[actors.findIndex((a) => a.id === attack.pcId)]?.damageExtras ?? []; return extras.length ? { ...attack, damage: [attack.damage, ...extras].join('+') } : attack })
  return { draft: { request, pcs: next, rolls: finalRolls, notes, costs, fear, dreadEventId, signature: cooperationSignature(pcs, campaign, combat), ...(euphoria.length ? { euphoria: withExtras(euphoria) } : {}), ...(keyDamage.length ? { keyDamage: withExtras(keyDamage) } : {}), ...(pairedDamage.length ? { pairedDamage: withExtras(pairedDamage) } : {}) } }
}

/** Un solo evento tavolo; il Combinato applica l'esito scelto a entrambi, non entrambi i tiri. */
export function settleCooperation(draft: CooperationDraft, current: PC[], chosen = 0, rng: Rng = Math.random, options: CooperationSettlementOptions & CooperativeAdjustments & { suppressFearIds?: string[] } = {}, campaign?: Campaign, combat?: Combat | null, fear = 0): { pcs?: PC[]; fear?: number; roll?: DualityResult; rolls?: DualityResult[]; problem?: string; notes?: string[]; euphoria?: CooperativeEuphoria[]; keyDamage?: CooperativeEuphoria[]; pairedDamage?: CooperativeEuphoria[] } {
  if (cooperationSignature(current, campaign, combat) !== draft.signature) return { problem: t('Schede, campagna o condizioni dello scontro cambiate: prepara nuovamente il tiro, senza consumare risorse.') }
  if (draft.fear !== undefined && draft.fear !== fear) return { problem: t('Paura cambiata: prepara nuovamente il tiro e i bonus Terrore.') }
  if (!Number.isInteger(chosen) || chosen < 0 || chosen >= (draft.request.mode === 'tag' ? 2 : 1)) return { problem: t('Scegli l’esito completo da tenere.') }
  let roll = draft.rolls[chosen], paidPcs = draft.pcs
  const notes = [...draft.notes]
  if (options.swapHelperId) {
    const helper = paidPcs.find((p) => p.id === options.swapHelperId)
    if (draft.request.mode !== 'help' || !draft.request.actors[0].spell || !draft.request.actors.slice(1).some((a) => a.id === helper?.id) || !helper || !canEnchantHelp(helper) || classUses(helper, ENCHANTED_HELP) < 1) return { problem: t('Aiuto Incantato non disponibile: serve un aiutante del Primordiale, un incantesimo e l’uso per riposo lungo.') }
    paidPcs = paidPcs.map((p) => p.id === helper.id ? { ...p, resources: [...(p.resources ?? []).filter((r) => r.id !== ENCHANTED_HELP), { id: ENCHANTED_HELP, name: t('Aiuto Incantato'), source: 'Potere Primordiale', max: 1, current: 0, refresh: 'longRest' }] } : p)
    roll = swapCooperativeDice(roll)
    notes.push(t('{name}: Aiuto Incantato, scambia i risultati dei Dualità dopo il tiro; uso per riposo lungo', { name: helper.name }))
  }
  const adjusted = adjustCooperativeRolls(paidPcs, draft.request.actors, draft.request.mode, draft.rolls.map((r, i) => i === chosen ? roll : r), options, options.eligibleIds)
  if (!adjusted.pcs || !adjusted.rolls) return { problem: adjusted.problem }
  paidPcs = adjusted.pcs; roll = adjusted.rolls[chosen]; notes.push(...adjusted.notes ?? [])
  const rolls = adjusted.rolls
  for (const [index, actor] of draft.request.actors.entries()) if (cooperationRollKind(draft.request.mode, index) === 'action' && actor.tactics?.focusRetry) {
    const owner = paidPcs.find((p) => p.id === actor.id)!, tactic = { ...actor.tactics, targetId: actor.targetId ?? actor.tactics.targetId, storeSlayer: false, focusNew: false, dominant: false }
    const retry = finishTacticRoll(owner, tactic, combat ?? null, roll, `${draft.dreadEventId}:${owner.id}`, false, rng)
    paidPcs = paidPcs.map((p) => p.id === owner.id ? retry.pc : p); roll = retry.roll; rolls[chosen] = roll
    if (retry.retried) notes.push(t('{name}: Focus termina e rilancia soltanto i Dualità del tiro tenuto, senza ripetere Aiuti o risorse', { name: owner.name }))
  }
  const converted = settleCooperativeConversions(paidPcs, draft.request.mode, draft.request.actors.map((a) => a.id), rolls, chosen, options)
  if (!converted.pcs || !converted.rolls) return { problem: converted.problem }
  paidPcs = converted.pcs; roll = converted.rolls[chosen]; notes.push(...converted.notes ?? [])
  let finalRolls = converted.rolls
  if (options.trueStrikeId !== undefined) {
    // Colpo Preciso rettifica soltanto l'attacco fallito dell'Assassino che ha effettuato il tiro tenuto
    const counted = draft.request.mode === 'tag' ? draft.request.actors[chosen].id : draft.request.actors[0].id
    const owner = paidPcs.find((p) => p.id === options.trueStrikeId), attackId = cooperativeAttackId(draft, options.trueStrikeId)
    if (!owner || owner.id !== counted || !attackId || !cooperativeAttackers(draft).some((a) => a.id === owner.id)) return { problem: t('Colpo Preciso vale solo per il vero attacco fallito dell’Assassino che ha effettuato il tiro tenuto.') }
    const precise = resolveTrueStrike(owner, { id: attackId, ownerId: owner.id, acquiredAtRoll: true, roll }, { confirmed: true })
    if (!precise.pc || !precise.roll) return { problem: precise.problem ?? t('Colpo Preciso non disponibile.') }
    paidPcs = paidPcs.map((p) => p.id === owner.id ? precise.pc! : p); roll = precise.roll
    finalRolls = finalRolls.map((r, i) => i === chosen ? roll : r)
    notes.push(t('{name}: Colpo Preciso, 1 Speranza: l’attacco fallito diventa un successo; uso per riposo lungo', { name: owner.name }))
  }
  const actionIds = draft.request.mode === 'tag' ? draft.request.actors.map((a) => a.id) : [draft.request.actors[0].id]
  const replaceHope = new Map<string, number>()
  let tacticFearReduction = 0
  for (const actor of draft.request.actors.filter((a) => actionIds.includes(a.id) && a.tactics)) {
    const owner = paidPcs.find((p) => p.id === actor.id)!, tactic = { ...actor.tactics!, targetId: actor.targetId ?? actor.tactics!.targetId, focusRetry: false }
    const final = finishTacticRoll(owner, tactic, combat ?? null, roll, `${draft.dreadEventId}:${owner.id}`, false, rng)
    paidPcs = paidPcs.map((p) => p.id === owner.id ? final.pc : p)
    if (final.replaceHope) replaceHope.set(owner.id, owner.hope)
    tacticFearReduction += final.fearReduction
  }
  const reactionIds = draft.request.mode === 'group' ? draft.request.actors.slice(1).map((a) => a.id) : []
  const reactionRolls = reactionIds.map((id) => ({ id, roll: finalRolls[draft.request.actors.findIndex((a) => a.id === id)] }))
  const burdens = cooperationBurdenIds({ request: draft.request, rolls: finalRolls, pcs: paidPcs }, chosen)
  const burdenChoices = options.burdens ?? {}
  const undecided = burdens.find((id) => burdenChoices[id] !== 'stress' && burdenChoices[id] !== 'fear')
  if (undecided) return { problem: t('Fardello della Divinità: scegli uno Stress oppure una Paura per {name}.', { name: paidPcs.find((p) => p.id === undecided)?.name }) }
  let suppressedFear = 0
  const suppressions = options.suppressFearIds ?? []
  if (!Array.isArray(suppressions) || new Set(suppressions).size !== suppressions.length || suppressions.some((id) => !actionIds.includes(id))) return { problem: t('Padronanza può impedire una sola Paura per possessore che condivide il tiro azione tenuto.') }
  const suppressionContext = { eventId: draft.dreadEventId ?? `cooperation:${draft.request.id ?? crypto.randomUUID()}`, success: roll.success === true, withHope: roll.withHope, confirmed: true }
  // Con più possessori, convalida tutti i costi e le ricevute prima di eventuali dadi di Furia.
  let suppressionPreview = paidPcs
  for (const id of suppressions) {
    const preview = suppressDreadFear(suppressionPreview, suppressionPreview, id, suppressionContext, campaign, () => 0)
    if (!preview.pcs) return { problem: preview.problem }
    suppressionPreview = preview.pcs
  }
  for (const id of suppressions) {
    const suppression = suppressDreadFear(paidPcs, paidPcs, id, suppressionContext, campaign, rng)
    if (!suppression.pcs) return { problem: suppression.problem }
    paidPcs = suppression.pcs; suppressedFear++
    if (suppression.note) notes.push(suppression.note)
  }
  const settled = settleActionOutcome(paidPcs, actionIds, reactionRolls, roll, rng, campaign)
  if (!settled.pcs) return { problem: settled.problem }
  let burdenFear = 0
  for (const id of burdens) {
    const owner = settled.pcs.find((p) => p.id === id)!
    if (burdenChoices[id] === 'fear') { burdenFear++; notes.push(t('{name}: Fardello della Divinità, 1 Paura al GM', { name: owner.name })); continue }
    const stress = markStress({ marked: owner.stressMarked, max: owner.stressMax }, 1)
    settled.pcs = settled.pcs.map((p) => p.id === id ? { ...p, stressMarked: stress.stressMarked, hpMarked: Math.min(p.hpMax, p.hpMarked + stress.hpOverflow) } : p)
    notes.push(t('{name}: Fardello della Divinità, 1 Stress{hpOverflow}', { name: owner.name, hpOverflow: stress.hpOverflow ? t(' (Stress pieno: 1 PF)') : '' }))
  }
  settled.fear = Math.max(0, (settled.fear ?? 0) - suppressedFear - tacticFearReduction) + burdenFear
  const euphoria = roll.crit ? draft.euphoria ?? [] : []
  const pcs = settled.pcs.map((original) => {
    const declaredAttack = [...draft.euphoria ?? [], ...draft.keyDamage ?? [], ...draft.pairedDamage ?? []].some((attack) => attack.pcId === original.id)
    let p = declaredAttack ? applyPcEvent(original, 'attack') : original
    if (replaceHope.has(p.id)) p = { ...p, hope: replaceHope.get(p.id)! }
    if (declaredAttack && roll.success) p = applyPcEvent(p, 'hit')
    // Primo Colpo: la scena ricorda il primo attacco dell'Assassino, riuscito o da confermare, come nel tiro singolo
    if (hasFirstStrike(p) && cooperativeAttackers(draft).some((a) => a.id === p.id)) p = trackFirstStrike(p, cooperativeAttackId(draft, p.id), roll.success === true || roll.crit)
    if (!euphoria.some((attack) => attack.pcId === p.id)) return p
    const hope = Math.min(Math.max(0, MAX_HOPE - p.scars) + companionHopeBonus(p), p.hope + 1), stressMarked = Math.max(0, p.stressMarked - 1)
    notes.push(t('{name}: Ebrezza della Lotta, {hope} Speranza aggiuntiva e {stressMarked} Stress rimosso; +1 Competenza già inclusa nella base dei danni di questo attacco', { name: p.name, hope: hope - p.hope, stressMarked: p.stressMarked - stressMarked }))
    return { ...p, hope, stressMarked }
  })
  // Cerchio di Potere: il tiro cooperativo con un vero attacco consuma un solo gettone
  const attackers = cooperativeAttackers(draft).map((a) => a.id)
  return { pcs: attackers.length ? consumeWitchCircle(pcs, attackers, draft.dreadEventId ?? `cooperation:${draft.request.id ?? crypto.randomUUID()}`, 'attack') : pcs, fear: settled.fear, roll, rolls: finalRolls, notes: [...notes, ...settled.notes ?? []], ...(euphoria.length ? { euphoria } : {}), ...(draft.keyDamage?.length ? { keyDamage: draft.keyDamage } : {}), ...(draft.pairedDamage?.length ? { pairedDamage: draft.pairedDamage } : {}) }
}

/** Moltiplicatori per autore e bersaglio, dopo tutti i bonus e prima delle resistenze. */
export function cooperativeDamageForTarget(rolls: DamageRoll[], owners: PC[], target?: AdversaryInstance | null): { total: number; multipliers: number[] } | null {
  if (rolls.length !== owners.length || !rolls.length || rolls.some((r) => !Number.isSafeInteger(r.total) || r.total < 0)) return null
  const parts = owners.map((pc) => dreadDamageContribution(pc, target, 0))
  if (parts.some((p) => p.problem)) return null
  const multipliers = parts.map((p) => p.tormentMultiplier)
  return { total: rolls.reduce((sum, r, i) => sum + r.total * multipliers[i], 0), multipliers }
}

export function combinedDamage(expressions: [string, string] | [string], crit: boolean, type: 'phy' | 'mag', rng: Rng = Math.random, owners?: [PC, PC] | [PC], campaign?: Campaign, dread?: { fear: number; target?: AdversaryInstance | null }) {
  if (expressions.length < 1 || expressions.length > 2) return null
  if (!expressions.every((s) => s.trim() && s.length < 80)) return null
  if (expressions.some((s) => { const parsed = parseDice(s); return !parsed || parsed.dice.some((d) => Math.abs(d.count) > 100 || d.sides > 1000) })) return null
  if ((campaign && !owners) || (owners && (owners.length !== expressions.length || new Set(owners.map((p) => p.id)).size !== owners.length))) return null
  if (dread && !owners) return null
  const parts = dread && owners ? owners.map((pc) => dreadDamageContribution(pc, dread.target, dread.fear)) : undefined
  if (parts?.some((p) => p.problem)) return null
  const avatarDice = parts?.map((p) => dread ? p.avatarDice : 0) ?? expressions.map(() => 0)
  const prepared = expressions.map((base, i) => {
    const expression = [base, ...(avatarDice[i] ? [`${avatarDice[i]}d6`] : []), ...(owners && patronFuryDamage(owners[i]) ? [patronFuryDamage(owners[i])] : [])].join('+')
    return campaign && owners ? prepareUmbraScarDamage(owners[i], campaign, expression) : { expression, bonus: 0 }
  })
  if (prepared.some((p) => p.problem || !p.expression)) return null
  const rolls = prepared.map((p) => rollDamage(p.expression!, crit, rng))
  if (rolls.some((r) => !r)) return null
  const scaled = dread && owners ? cooperativeDamageForTarget(rolls as DamageRoll[], owners, dread.target) : { total: rolls.reduce((n, r) => n + r!.total, 0), multipliers: rolls.map(() => 1) }
  return scaled ? { total: scaled.total, rolls, type, scarBonuses: prepared.map((p) => p.bonus ?? 0), avatarDice, dreadMultipliers: scaled.multipliers } : null
}
