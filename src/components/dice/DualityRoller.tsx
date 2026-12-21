import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react'
import { allyHopePool, allyHopeProblem, spendAllyHope } from '../../rules/weredragon.ts'
import { terraWindDisadvantage } from '../../rules/terranamancer.ts'
import { shadowCloudAvailable, shadowCloudCastProblem, shadowCloudCloaked } from '../../rules/shadowCloud.ts'
import { DIFFICULTY_LADDER, TRAITS } from '../../rules/constants.ts'
import { outcomeOf, parseDice, rollDuality, type DamageRoll, type DualityResult } from '../../rules/dice.ts'
import { pcStats, weaponAttack, isZero, parseItemModifiers } from '../../rules/equipment.ts'
import { prepareFuryBonus, rollFuryDamage } from '../../rules/umbraFury.ts'
import { brawlerStrike, effectiveDifficulty, hfOf, isMartialArtist, markedForDeathBonus, markedTarget, patronDieSides } from '../../rules/hopeFear.ts'
import { hopeMax, PERSIST_KEY, uid, useStore } from '../../store/useStore.ts'
import { readPersistedFields } from '../../store/layeredStorage.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { colossusOf } from '../../rules/colossusCombat.ts'
import { colossusAttackBonus } from '../../rules/colossusSpace.ts'
import type { MartialStanceId, RollRequest, TraitKey } from '../../types.ts'
import { requestTitle } from '../../rules/rollRequest.ts'
import { beastformAttack } from '../../rules/beastform.ts'
import { beastformActionProblem } from '../../rules/beastformFeatures.ts'
import { hfOutcomeTracks, type HfFailureContext } from '../../rules/hfHopeFeatures.ts'
import { martialStanceActive } from '../../rules/martialHit.ts'
import { versatileProfile, weaponPropertyStatus } from '../../rules/weaponProperties.ts'
import { emberBlazeDamage, newFamilyAvailable, newFamilyExperience, spendNewFamily } from '../../rules/hfHeritage.ts'
import { consumeWitchCircle, finishPatronWeaponHit, hfSpellcastAuraBonus, patronFuryDamage, recordHfOutgoingDamage } from '../../rules/witchWarlock.ts'
import { companionDamage, companionSpellcast, isBeastbound } from '../../rules/companion.ts'
import { corePhysicalDamageBonus, ignoresBurden } from '../../rules/coreBonuses.ts'
import { umbraHatredAvailable } from '../../rules/umbraHatred.ts'
import { prepareUmbraScarDamage } from '../../rules/umbraScars.ts'

import { signed } from '../../utils.ts'
import { DamageTotal, DualityDice, OutcomeCountdowns, OutcomeGuide } from './DualityResultParts.tsx'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { SixShotsControls } from '../pc/SixShotsControls.tsx'
import { sixShotsResourceId, spendSixShots } from '../../rules/sixShots.ts'
import { temporaryConsumableRollBonus, temporaryConsumableWeaponBonus } from '../../rules/temporaryConsumables.ts'
import { addOilDamage, applyOilCorrosion } from '../../rules/greenOoze.ts'
import { settleRollAftermath } from '../../rules/rollAftermath.ts'
import { hfWeaponProperty, prepareHfWeaponAttack } from '../../rules/hfEquipment.ts'
import { HfWeaponControls } from '../pc/HfEquipmentControls.tsx'
import { lineOfSightAvailable, prepareLineOfSight } from '../../rules/lineOfSight.ts'
import { prepareQuickFire, quickFireAvailable } from '../../rules/quickFire.ts'
import { dreadDamageContribution, dreadMasteryAvailable, dreadStateActive, prepareDreadAction } from '../../rules/dreadStates.ts'
import { applyRollResources } from '../../rules/rollResources.ts'
import { applyPcEvent, spendPcCosts } from '../../rules/effects.ts'
import { addDamageBonus } from '../../rules/beastform.ts'
import { hasClass, spellcastChoices, subclassOf } from '../../rules/classAccess.ts'
import { isUnstoppable } from '../../rules/classState.ts'
import { PrayerToRoll } from '../pc/CoreClassQuick.tsx'
import { MysteryReward } from '../pc/ClassIdentityTools.tsx'
import { tierOfLevel } from '../../rules/constants.ts'
import { classAction } from '../../rules/classActions.ts'
import { focusTarget, isSlayer, slayerPool } from '../../rules/coreTactics.ts'
import { finishTacticRoll, NO_TACTICS, prepareTacticRoll, rollTacticDamage, type TacticOptions } from '../../rules/tacticRoll.ts'
import { CoreTacticsOptions } from '../pc/CoreTacticsOptions.tsx'
import { challengeAvailable, classRollAdvantage, experiencePlan, knowledgeExperience, NO_EXPERIENCE_MODES, warMagicDice, type ExperienceModes } from '../../rules/classRoll.ts'
import { cursedActionProblem } from '../../rules/pcAction.ts'
import { pairedWeaponAvailable, preparePairedWeapon } from '../../rules/pairedWeapon.ts'
import { ExperiencePrivileges } from '../pc/ExperiencePrivileges.tsx'
import { availableAttackMoments, resolveAttackMoment, type AttackMomentContext, type AttackMomentRequest } from '../../rules/attackMoments.ts'
import { AttackMomentDialog } from '../AttackMomentDialog.tsx'
import { afterClassRoll, queuedClassDamage, queuedClassRoll, type RollBenefit } from '../../rules/classBenefits.ts'
import { AfterRollBenefits } from '../pc/AfterRollBenefits.tsx'
import { FearConversionOptions } from '../pc/FearConversionOptions.tsx'
import { consumeFearConversion, fearConversionProblem, type FearConversionChoice } from '../../rules/fearConversion.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { canHumiliate, humiliateUsed } from '../../rules/humiliate.ts'
import { activeDomainMechanic } from '../../rules/domainMechanics.ts'
import { dreadRecoveryUsed } from '../../rules/dreadRecovery.ts'
import { dreadStrikeApplied, dreadStrikeUsed } from '../../rules/dreadStrike.ts'
import { entryExitInfos, prepareEntryExitRoll } from '../../rules/entryExit.ts'
import { EntryExitChoices } from '../pc/EntryExitChoices.tsx'
import { prepareSpiritualCannon, spiritualCannonAttack, spiritualCannonAvailable } from '../../rules/spiritualCannon.ts'
import { confirmFirstStrike, hasFirstStrike, trackFirstStrike } from '../../rules/firstStrike.ts'
import { canDeathStrike } from '../../rules/deathStrike.ts'
import { canTrueStrike, resolveTrueStrike, trueStrikeSpent } from '../../rules/trueStrike.ts'
import { demigodBurdenUsed, resolveDemigodBurden } from '../../store/demigodBurden.ts'
import { dreadVoiceUsed, prepareDreadVoice, type DreadVoicePlan } from '../../rules/dreadVoice.ts'
import { dreadTerrorUsed, prepareDreadTerror, type DreadTerrorPlan } from '../../rules/dreadTerror.ts'
import { fightEuphoriaDamage, hasFightEuphoria } from '../../rules/fightEuphoria.ts'
import { victoryKeyBonus } from '../../rules/weredragon.ts'
import { hasSurrounded, NO_SURROUNDED, prepareSurrounded, resolveSurroundedDamage, surroundedHits, surroundedReceipt, surroundedWeapon, type SurroundedPlan } from '../../rules/surrounded.ts'
import { outcomeLabel, rangeLabel, traitLabel } from '../../i18n/labels.ts'
import { SurroundedDamageDialog, SurroundedOptions } from '../pc/SurroundedOptions.tsx'
import { LOG_LIMIT } from '../../store/core.ts'
import { notifyUndoable } from '../ui/undoActions.ts'
import { transformationRoll } from '../../rules/transformationRoll.ts'
import { t } from '../../i18n/i18n.ts'
import type { PcRollPreset, SavedResolution } from '../../features/table/actions/types.ts'
import { EnemyDamageResolution } from '../../features/table/rolls/EnemyDamageResolution.tsx'

type AttackSlot = '' | 'primary' | 'secondary' | 'brawler' | 'beastform' | 'companion' | 'companionCommand' | 'spirit'

const HumiliateDialog = lazy(() => import('../pc/HumiliateDialog.tsx'))
const DreadArmorRecoveryDialog = lazy(() => import('../pc/DreadArmorRecoveryDialog.tsx'))
const DreadStrikeDialog = lazy(() => import('../pc/DreadStrikeDialog.tsx'))
const DreadVoiceDialog = lazy(() => import('../pc/DreadVoiceDialog.tsx'))
const DreadControlSpellDialog = lazy(() => import('../pc/DreadControlSpellDialog.tsx'))

const TABLE_DICE_KEY = 'dice-table-entry'

/** Valore di un dado inserito a mano, entro le facce */
function dieValue(raw: string, sides: number): number | '' {
  if (raw === '') return ''
  const n = parseInt(raw, 10)
  return Number.isFinite(n) ? Math.max(1, Math.min(sides, n)) : ''
}

// Fascino della Strega e Dono del Patrono: rettifica dello stesso tiro fallito
const HfFailureCorrection = lazy(() => import('../pc/HfFailureCorrection.tsx').then((m) => ({ default: m.HfFailureCorrection })))
const CoreMasteryArcanaCorrection = lazy(() => import('../pc/CoreMasteryArcanaCorrection.tsx').then((m) => ({ default: m.CoreMasteryArcanaCorrection })))

export function DualityRoller({ preset, inline = false, onReceipt }: { preset?: PcRollPreset; inline?: boolean; onReceipt?: (receipt: SavedResolution) => void } = {}) {
  const pcs = usePcsInPlay()
  const combat = useStore((s) => s.combat)
  const campaign = useStore((s) => s.campaign)
  const fear = useStore((s) => s.fear)
  const rollRequest = useStore((s) => s.playerScreen.rollRequest)
  const { markPc, changeFear, addLog, setLastRoll, updatePcHf } = useStore.getState()

  const [originCampaignId] = useState(() => useStore.getState().activeCampaignId)
  const [originCombatId] = useState(combat?.id)
  const [pcId, setPcId] = useState<string>(preset?.pcId ?? (inline ? '' : pcs[0]?.id ?? ''))
  const [trait, setTrait] = useState<TraitKey | 'none'>('agility')
  const [extraMod, setExtraMod] = useState(0)
  // Nuova Famiglia: `${alleato}:${indice}` dell'Esperienza presa in prestito
  const [family, setFamily] = useState('')
  const [versatileOn, setVersatileOn] = useState(false)
  // Alleato potente (Forlorne): Speranze della sua riserva dentro il costo di questo tiro
  const [allyHope, setAllyHope] = useState(0), [allyFar, setAllyFar] = useState(false)
  const [experiences, setExperiences] = useState<number[]>([])
  const [companionExperiences, setCompanionExperiences] = useState<number[]>([])
  const [followCompanion, setFollowCompanion] = useState(false)
  const [lastCommand, setLastCommand] = useState<{ id: string; applied: boolean; reaction: boolean } | null>(null)
  const [advantage, setAdvantage] = useState(0)
  const [disadvantage, setDisadvantage] = useState(0)
  const [difficulty, setDifficulty] = useState<number | ''>(() => { const target = combat?.adversaries.find((a) => a.id === preset?.targetId); return target ? effectiveDifficulty(target) : inline ? '' : 15 })
  const [reaction, setReaction] = useState(preset?.kind === 'reaction')
  const [applyResources, setApplyResources] = useState(true)
  const [extraDice, setExtraDice] = useState('')
  const [result, setResult] = useState<DualityResult | null>(null)
  const resultRef = useRef<HTMLFieldSetElement>(null)
  const [resultStamp, setResultStamp] = useState<number | null>(null)
  const [resultId, setResultId] = useState('')
  const [resultApplied, setResultApplied] = useState(false)
  const [resultOrigin, setResultOrigin] = useState<{ reaction: boolean; combatId?: string; actorId?: string; demigod?: boolean; voice?: DreadVoicePlan; terror?: DreadTerrorPlan } | null>(null)
  const [burdenConfirmed, setBurdenConfirmed] = useState(false)
  const [humiliateOpen, setHumiliateOpen] = useState(false)
  const [dreadArmorOpen, setDreadArmorOpen] = useState(false)
  const [cruelOpen, setCruelOpen] = useState('')
  const [entryExitId, setEntryExitId] = useState<string | string[]>('')
  const [fearConversion, setFearConversion] = useState<FearConversionChoice | null>(null)
  const [conversionConfirmed, setConversionConfirmed] = useState(false)
  const [sneakAlly, setSneakAlly] = useState(false)
  const [tactics, setTactics] = useState<TacticOptions>({ ...NO_TACTICS, targetId: preset?.targetId ?? '' })
  const [lastTactic, setLastTactic] = useState<TacticOptions>({ ...NO_TACTICS })
  const [slayerDamage, setSlayerDamage] = useState(0)
  const [damageSlayerCount, setDamageSlayerCount] = useState(0)
  const [rerollDamageOnes, setRerollDamageOnes] = useState(false)
  const [ruthlessDamage, setRuthlessDamage] = useState(false)
  const [severeDamage, setSevereDamage] = useState(false)
  const [experienceModes, setExperienceModes] = useState<ExperienceModes>({ ...NO_EXPERIENCE_MODES })
  const [challenge, setChallenge] = useState(false)
  // Pose Affinata e Isolante: scelte prima del tiro attacco
  const [honed, setHoned] = useState(false), [isolated, setIsolated] = useState(false)
  const [elemental, setElemental] = useState<'none' | 'action' | 'damage'>('none')
  const [spellDamageExpr, setSpellDamageExpr] = useState('')
  const [courageClaimed, setCourageClaimed] = useState(false)
  const [courageGain, setCourageGain] = useState(0)
  const [hfFailure, setHfFailure] = useState<HfFailureContext | null>(null)
  // Mirare e Ricarica (armi Hope & Fear): scelte prima del tiro e controllo dopo l'attacco
  const [aim, setAim] = useState({ close: false, ally: false, ignore: false })
  const [reloadPending, setReloadPending] = useState<{ weaponId: string; eventId: string } | null>(null)
  const [hitConfirmed, setHitConfirmed] = useState(false)
  const [tickedIds, setTickedIds] = useState<string[]>([])
  // dadi veri tirati al tavolo: il GM inserisce i valori, l'app applica Speranza e Paura
  const [tableDice, setTableDiceState] = useState(() => {
    try {
      return localStorage.getItem(TABLE_DICE_KEY) === '1'
    } catch {
      return false
    }
  })
  const setTableDice = (on: boolean) => {
    setTableDiceState(on)
    try {
      localStorage.setItem(TABLE_DICE_KEY, on ? '1' : '0')
    } catch {
      // la preferenza non viene ricordata, nessun problema
    }
  }
  const [dieHope, setDieHope] = useState<number | ''>('')
  const [dieFear, setDieFear] = useState<number | ''>('')
  const [dieAdv, setDieAdv] = useState<number | ''>('')
  const [dieExtra, setDieExtra] = useState<number | ''>('')

  const [weaponSlot, setWeaponSlot] = useState<AttackSlot>(preset?.weaponSlot ?? '')
  const [pairedWeapon, setPairedWeapon] = useState<{ pcId: string; primaryId: string; secondaryId: string } | null>(null)
  const [lineOfSight, setLineOfSight] = useState<{ pcId: string; weaponId: string } | null>(null)
  const [quickFire, setQuickFire] = useState<{ pcId: string; primaryId: string; secondaryId: string } | null>(null)
  const [dreadMastery, setDreadMastery] = useState<string | null>(null)
  const [surroundedSelection, setSurroundedSelection] = useState({ ...NO_SURROUNDED })
  const [surroundedOpen, setSurroundedOpen] = useState(false)
  const [cannonConfirmed, setCannonConfirmed] = useState(false)
  const [spellcast, setSpellcast] = useState(preset?.kind === 'spell')
  const [shadowCloudFor, setShadowCloudFor] = useState<string | null>(null)
  const [voiceMode, setVoiceMode] = useState(false), [voiceTargetId, setVoiceTargetId] = useState(''), [voiceVisible, setVoiceVisible] = useState(false), [voiceOpen, setVoiceOpen] = useState(false)
  const [terrorMode, setTerrorMode] = useState(false), [terrorTargetId, setTerrorTargetId] = useState(''), [terrorNear, setTerrorNear] = useState(false), [terrorOpen, setTerrorOpen] = useState(false)
  const [castTrait, setCastTrait] = useState<TraitKey | ''>('')
  const [damage, setDamage] = useState<DamageRoll | null>(null)
  const [manualDamage, setManualDamage] = useState<number | ''>('')
  const [rolledAttack, setRolledAttack] = useState<{ id: string; pcId: string; damage: string; name: string; type: string; targetId: string; weaponId?: string; meleeWeapon: boolean; weaponDice: number; warDice: number; oil?: boolean; oilPending?: boolean; oilDamage?: DamageRoll; warAdded?: boolean; warOffset?: number; martialStance?: MartialStanceId | null; primalEligible?: boolean; brawlerSubclass?: string; deathStrike?: boolean; trueStrike?: boolean; trueStrikeApplied?: boolean; surrounded?: SurroundedPlan; surroundedAssisted?: boolean; pcDamage: boolean; beastformSince?: number; umbraScars?: number; avatarDice?: number; damageTargetIds?: string[] } | null>(null)
  const [trueStrikeConfirmed, setTrueStrikeConfirmed] = useState(false)
  const [moment, setMoment] = useState<AttackMomentContext | null>(null)
  const [momentOpen, setMomentOpen] = useState(false)
  const [rollBenefits, setRollBenefits] = useState<RollBenefit[]>([])
  const [nemesisSwap, setNemesisSwap] = useState(false)
  const [celestialFear, setCelestialFear] = useState(false)
  const [conversation, setConversation] = useState(false)
  const [rallyId, setRallyId] = useState('')
  const [damageRallyId, setDamageRallyId] = useState('')
  const [rollProblem, setRollProblem] = useState('')
  const [fightEuphoria, setFightEuphoria] = useState<{ hope: number; stress: number } | null>(null)
  // Hope & Fear
  const [patronAid, setPatronAid] = useState(false)
  const [feedDie, setFeedDie] = useState(false)
  const [markedBonus, setMarkedBonus] = useState(true)
  const [favorTaken, setFavorTaken] = useState(false)

  const selectedPc = pcs.find((p) => p.id === pcId)
  const castChoices = selectedPc ? spellcastChoices(selectedPc) : []
  const pc = selectedPc && castTrait && castChoices.includes(castTrait) ? { ...selectedPc, spellcastTrait: castTrait } : selectedPc
  const avatar = !!pc && dreadStateActive(pc, 'dread-dread-avatar')
  const dreadActionSelected = !reaction && applyResources && (avatar || dreadMastery === pcId)
  const avatarCost = dreadActionSelected && avatar && pc!.hope > 0 ? 1 : 0
  const stats = pc ? pcStats(pc) : null
  const spirit = weaponSlot === 'spirit'
  const cannon = pc && spirit ? spiritualCannonAttack(pc) : null
  const cannonProblem = spirit ? pc ? prepareSpiritualCannon(pc, cannonConfirmed, reaction, applyResources).problem : t('Scegli il PG che usa Cannone Spirituale.') : undefined
  const baseWeapon = pc && (weaponSlot === 'primary' || weaponSlot === 'secondary') ? (weaponSlot === 'primary' ? pc.primaryWeapon : pc.secondaryWeapon) : null
  // Versatile: stesso oggetto e stessa identità, con il secondo profilo scelto prima del tiro
  const versatile = versatileProfile(baseWeapon), weapon = baseWeapon && versatile && versatileOn ? { ...baseWeapon, ...versatile } : baseWeapon
  const propertyStatus = baseWeapon ? weaponPropertyStatus(baseWeapon, !isZero(parseItemModifiers(baseWeapon.feature))) : undefined
  const pairedSelected = !!pairedWeapon && pairedWeapon.pcId === pcId && pairedWeapon.primaryId === weapon?.id && pairedWeapon.secondaryId === pc?.secondaryWeapon?.id && weaponSlot === 'primary'
  const paired = pc && weapon ? preparePairedWeapon(pc, weapon.id, pairedSelected) : { bonus: 0 }
  const keyTargetId = surroundedSelection.enabled ? surroundedSelection.primaryId : tactics.targetId
  const victoryKey = pc && weapon ? victoryKeyBonus(pc, campaign, combat, weapon.id, keyTargetId) : { bonus: 0 }
  const weaponStats = stats && victoryKey.bonus ? { ...stats, proficiency: stats.proficiency + victoryKey.bonus } : stats
  const sightSelected = !!lineOfSight && lineOfSight.pcId === pcId && lineOfSight.weaponId === weapon?.id && weaponSlot === 'primary'
  const sight = pc && weapon ? prepareLineOfSight(pc, campaign, weapon.id, sightSelected) : { hopeCost: 0, advantage: 0 }
  const sightProblem = sightSelected && !applyResources ? t('Attiva Applica Speranza/Paura per pagare Linea di Tiro.') : sight.problem
  const quickSelected = !!quickFire && quickFire.pcId === pcId && quickFire.primaryId === weapon?.id && quickFire.secondaryId === pc?.secondaryWeapon?.id && weaponSlot === 'primary'
  const quick = pc ? prepareQuickFire(pc, campaign, pc.secondaryWeapon?.id ?? '', weapon?.id ?? '', quickSelected) : { hopeCost: 0, damageBonus: 0 }
  const quickProblem = quickSelected && !applyResources ? t('Attiva Applica Speranza/Paura per pagare Tiro Rapido.') : quick.problem
  // Forma Bestiale: tratto, portata e dadi della forma; compagno: Tiro Incantesimo e dado del compagno
  const form = pc && weaponSlot === 'beastform' ? pc.beastform : null
  const formStrike = pc && form && stats ? beastformAttack(pc, form, stats.traits, stats.proficiency) : null
  const companion = pc && (weaponSlot === 'companion' || weaponSlot === 'companionCommand') && isBeastbound(pc) && pc.companion && !pc.companion.away ? pc.companion : null
  const companionTrait = pc && companion ? companionSpellcast(pc) : ''
  const attack =
    pc && weapon && stats
      ? weaponAttack(pc, weapon, weaponStats!)
      : formStrike
        ? { trait: formStrike.trait, modifier: formStrike.modifier + (stats?.attackBonus ?? 0), damage: formStrike.damage, warnings: [] }
        : pc && companion && stats && weaponSlot === 'companion'
          ? { trait: companionTrait || null, modifier: (companionTrait ? stats.traits[companionTrait] : 0) + stats.attackBonus, damage: addDamageBonus(companionDamage(companion, stats.proficiency), companion.damageType === 'phy' ? corePhysicalDamageBonus(pc) : 0), warnings: companionTrait ? [] : [t('Serve un tratto da incantatore')] }
          : cannon
  // Colpo del Lottatore: arma a mani nude con tratto a scelta
  const strike = pc && weaponSlot === 'brawler' ? brawlerStrike({ ...pc, proficiency: stats?.proficiency ?? pc.proficiency }) : null
  const spellAttack = !!pc && spellcast && !weaponSlot && !!spellDamageExpr.trim()
  const isAttack = !!attack || !!strike || spellAttack
  const voiceSelected = voiceMode && spellcast && !weaponSlot && !reaction && applyResources
  const voiceCard = pc && activeDomainMechanic(pc, 'dread-voice-of-terror')
  const voiceProblem = voiceSelected && pc ? prepareDreadVoice(pc, combat, { targetId: voiceTargetId, visible: voiceVisible, spellcast, reaction, applied: applyResources, attack: isAttack }).problem : undefined
  const terrorSelected = terrorMode && spellcast && !weaponSlot && !reaction && applyResources
  const terrorCard = pc && activeDomainMechanic(pc, 'dread-terrify')
  const terrorProblem = terrorSelected && pc ? prepareDreadTerror(pc, combat, { targetId: terrorTargetId, near: terrorNear, spellcast, reaction, applied: applyResources, attack: isAttack }).problem : undefined
  const effectiveTrait: TraitKey | 'none' = attack ? (attack.trait ?? 'none') : companion ? companionTrait || 'none' : trait
  // con un'arma il modificatore include tratto effettivo e bonus dell'arma (es. Reliable)
  const traitMod = attack ? attack.modifier : (stats && effectiveTrait !== 'none' ? stats.traits[effectiveTrait] : 0) + (strike || spellAttack ? stats?.attackBonus ?? 0 : 0)
  const spellBonus = !spirit && (spellcast || companion) && stats ? stats.spellcastBonus + (spellcast && pc ? hfSpellcastAuraBonus(pc) : 0) : 0
  const expPlan = pc ? experiencePlan(pc, experiences, companion ? companionExperiences : [], experienceModes) : { hope: 0, stress: 0, bonus: 0 }
  const expMod = expPlan.bonus
  const hf = pc ? hfOf(pc) : null
  const demigod = hf?.transformation === 'demigod'
  const wolf = !!hf?.wolfForm
  const canUseFeed = applyResources && !reaction && hf?.transformation === 'vampire' && hf.feedTokens > 0
  const useFeed = feedDie && canUseFeed
  // preparazione condivisa con i tiri cooperativi: Semidio, Vampiro, Forma di Lupo
  const transformation = pc ? transformationRoll(pc, reaction ? 'reaction' : 'action', { attack: isAttack, feed: useFeed, stressBeforeRoll: applyResources ? expPlan.stress : 0 }) : null
  const wolfForRoll = wolf && !!transformation?.damageExtras.includes('1d10')
  const reliable = !!pc && isMartialArtist(pc) && hf?.activeStance === 'reliable' && isAttack
  const starved = !!transformation?.disadvantage
  const warlock = !!pc && hasClass(pc, 'warlock')
  const target = pc && hasClass(pc, 'assassin') && combat ? markedTarget(combat.adversaries, pc.id) : undefined
  // Pozione del Viaggiatore: +1 al prossimo tiro di Agilità, solo applicando le risorse del tiro
  const traveler = pc && applyResources && !companion && effectiveTrait !== 'none' ? temporaryConsumableRollBonus(pc, effectiveTrait) : 0
  const hfNotes = [demigod && t('Semidio +1'), reliable && t('posizione Affidabile +1'), wolfForRoll && isAttack && t('Forma di Lupo +1d10'), starved && t('Vampiro senza segnalini: svantaggio'), traveler && t('Pozione del Viaggiatore +1')].filter(Boolean)
  const rallyDice = pc?.classState?.rallyDice ?? []
  const rally = rallyDice.find((d) => d.id === rallyId)
  const familyExp = pc && family ? newFamilyExperience(pc, pcs, family.split(':')[0], Number(family.split(':')[1])) : undefined
  const modifier = traitMod + expMod + (familyExp?.bonus ?? 0) + extraMod + spellBonus + (transformation?.modifier ?? 0) + (reliable ? 1 : 0) + (elemental === 'action' ? 2 : 0) + traveler
  const rollDice = [extraDice.trim(), rally ? `1d${rally.sides}` : '', transformation?.rollDice ?? '', patronAid && pc && warlock ? `1d${patronDieSides(pc)}` : ''].filter(Boolean).join('+')
  const honedAvailable = !!pc && isAttack && !reaction && !companion && martialStanceActive(pc, 'honed'), honedSelected = honed && honedAvailable
  const isolatingAvailable = !!pc && isAttack && !companion && martialStanceActive(pc, 'isolating'), isolatedSelected = isolated && isolatingAvailable
  const damageBaseRaw = addDamageBonus(attack?.damage ?? strike?.damage ?? (spellAttack ? spellDamageExpr.trim() : ''), (!weapon ? stats?.damageBonus ?? 0 : 0) + (elemental === 'damage' ? 3 : 0) + quick.damageBonus + paired.bonus)
  // Affinata: +1 Competenza per questo attacco, cioè un dado dell'arma in più
  const damageBase = honedSelected ? damageBaseRaw.replace(/^(\d*)d/, (_, n: string) => `${Number(n || 1) + 1}d`) : damageBaseRaw
  const cloudCloaked = !!pc && shadowCloudCloaked(pc, combat, keyTargetId)
  const sneak = pc && hasClass(pc, 'rogue') && isAttack && (pc.classState?.cloaked || cloudCloaked || sneakAlly) ? `${tierOfLevel(pc.level)}d6` : ''
  const damageExtraParts = [sneak, ...(transformation?.damageExtras ?? []), target && markedBonus && pc ? markedForDeathBonus(pc) : '', pc && isAttack && !companion ? patronFuryDamage(pc) ?? '' : '', pc && weapon && !companion ? emberBlazeDamage(pc, weapon.id) : '']
  const damageExpr = [damageBase, ...damageExtraParts].filter(Boolean).join('+')
  const damageName = weapon?.name ?? strike?.name ?? cannon?.name ?? (form ? t('Forma Bestiale ({name})', { name: form.name }) : companion ? companion.name || t('il compagno') : spellAttack ? t('Incantesimo') : '')
  const surroundedPreview = pc ? prepareSurrounded(pc, combat, weaponSlot, surroundedSelection, applyResources, expPlan.hope + (elemental !== 'none' ? 1 : 0) + sight.hopeCost + quick.hopeCost) : {}
  const hopeCost = expPlan.hope + Number(!!familyExp) + (elemental !== 'none' ? 1 : 0) + (surroundedSelection.enabled ? surroundedSelection.targets.length : 0) + sight.hopeCost + quick.hopeCost + avatarCost
  const canAfford = !paired.problem && !quickProblem && !sightProblem && !cannonProblem && !voiceProblem && !terrorProblem && !surroundedPreview.problem && (!pc || !applyResources || (pc.hope >= hopeCost - Math.min(allyHope, hopeCost) && pc.stressMax - pc.stressMarked >= expPlan.stress && !expPlan.problem))
  const hopeSides = pc && ((challenge && challengeAvailable(pc)) || (conversation && effectiveTrait === 'presence' && pc.effects?.some((e) => e.id.startsWith('core:benefit:contact-conversation:')))) ? 20 : 12
  const fearSides = transformation?.fearSides ?? 12
  const companionAdvantage = !!pc?.classState?.companionFollowUp && followCompanion && !reaction && !companion ? 1 : 0
  const classAdvantages = pc ? classRollAdvantage(pc, effectiveTrait, { attack: isAttack && !companion, target: combat?.adversaries.find((a) => a.id === tactics.targetId) }) : []
  const selectedInformation = typeof entryExitId === 'string' ? entryExitId ? [entryExitId] : [] : entryExitId
  const entryExitAdvantage = pc && selectedInformation.length && selectedInformation.every((id) => entryExitInfos(pc).some((e) => e.id === id)) ? 1 : 0
  const colossusTargets = combat?.adversaries.filter((a) => !a.defeated && colossusOf(combat, a.id)) ?? []
  const colossusTargetId = surroundedSelection.enabled ? surroundedSelection.primaryId : tactics.targetId
  const colossusAdvantage = isAttack && !companion ? colossusAttackBonus(combat, pcId, colossusTargetId) : 0
  const netAdvantage = advantage + companionAdvantage + classAdvantages.length + entryExitAdvantage + colossusAdvantage + sight.advantage - disadvantage - (starved ? 1 : 0)
  const tableReady = dieHope !== '' && dieFear !== '' && (netAdvantage === 0 || dieAdv !== '') && (!rollDice || dieExtra !== '')

  function roll() {
    const state = useStore.getState()
    if (inline) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (state.activeCampaignId !== originCampaignId || state.combat?.id !== originCombatId) return setRollProblem(t('Campagna o scontro cambiati. Conserva il risultato e avvia una nuova azione nel contesto attuale.'))
      if (tactics.targetId && !state.combat?.adversaries.some((enemy) => enemy.id === tactics.targetId && !enemy.defeated && enemy.hpMarked < enemy.template.hp)) return setRollProblem(t('Bersaglio non più disponibile.'))
      if (result) return
    }
    const party = pcsInPlay(state.pcs, state.campaign)
    if (weapon && state.campaign.weredragon !== undefined) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed || victoryKey.problem) return setRollProblem(changed ?? victoryKey.problem!)
      if (surroundedSelection.enabled && pc && surroundedSelection.targets.some((id) => victoryKeyBonus(pc, state.campaign, state.combat, weapon.id, id).bonus !== victoryKey.bonus)) return setRollProblem(t('Circondato: la Chiave aumenta la Competenza soltanto contro Forlorne. Risolvi i danni differenti con il GM prima dei dadi.'))
    }
    if (fearConversion) {
      if (!applyResources) return setRollProblem(t('Abilita Applica Speranza/Paura per usare la conversione assistita.'))
      const problem = rollCommandProblem(rollCommandStamp()) ?? fearConversionProblem(party, pcId, fearConversion, conversionConfirmed)
      if (problem) return setRollProblem(problem)
    }
    const fresh = useStore.getState().pcs.find((p) => p.id === pcId)
    if (shadowCloudFor === pcId) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === pcId) || !spellcast || isAttack || companion || cannon || reaction || !applyResources || effectiveTrait !== 'finesse' || difficulty !== 15 || voiceSelected || terrorSelected) return setRollProblem(t('Nube di Tenebra richiede un tiro azione Incantesimo con Astuzia, Difficoltà 15, risorse applicate e nessun altro attacco o incantesimo dichiarato.'))
      const blocked = shadowCloudCastProblem(fresh)
      if (blocked) return setRollProblem(blocked)
    }
    if (cloudCloaked && isAttack) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed || !fresh || !shadowCloudCloaked(fresh, state.combat, keyTargetId)) return setRollProblem(changed ?? t('Visibilità della nube cambiata: conferma nuovamente il bersaglio prima dei dadi.'))
      if (surroundedSelection.enabled && surroundedSelection.targets.some((id) => !shadowCloudCloaked(fresh, state.combat, id))) return setRollProblem(t('Circondato: la nube non blocca la visuale di tutti i bersagli. Risolvi i danni differenti con il GM.'))
    }
    if (fresh && !companion) {
      const blocked = cursedActionProblem(fresh) ?? (!reaction ? beastformActionProblem(fresh) : null)
      if (blocked) return setRollProblem(blocked)
    }
    if (honedSelected && applyResources && !(hfOf(fresh ?? pc!).focus >= 1)) return setRollProblem(t('Posa Affinata: serve 1 Focus prima del tiro attacco.'))
    const livePaired = pairedSelected && fresh && weapon ? preparePairedWeapon(fresh, weapon.id, true) : { bonus: 0 }
    if (pairedSelected) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed || livePaired.problem || fresh?.secondaryWeapon?.id !== pairedWeapon?.secondaryId) return setRollProblem(changed ?? livePaired.problem ?? t('Secondaria di Accoppiato cambiata: conferma nuovamente prima dei dadi.'))
    }
    let dreadPc = fresh, dreadModifier = 0, dreadNote = ''
    if (dreadActionSelected) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      const prepared = prepareDreadAction(state.pcs, party, pcId, uid('dread-action'), state.fear, dreadMastery === pcId, state.campaign)
      if (!prepared.pcs) return setRollProblem(prepared.problem ?? t('Stato Terrore non disponibile.'))
      dreadPc = prepared.pcs.find((p) => p.id === pcId); dreadModifier = prepared.modifier ?? 0; dreadNote = prepared.note ?? ''
    }
    let liveSight = { hopeCost: 0, advantage: 0 }
    let liveQuick = { hopeCost: 0, damageBonus: 0 }
    if (quickSelected) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === fresh.id) || !isAttack || !applyResources || !weapon || !quickFire) return setRollProblem(t('Tiro Rapido richiede l’attacco primario e l’applicazione delle risorse.'))
      const prepared = prepareQuickFire(fresh, state.campaign, quickFire.secondaryId, quickFire.primaryId, true)
      if (prepared.problem) return setRollProblem(prepared.problem)
      liveQuick = prepared
    }
    if (sightSelected) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === fresh.id) || !weapon || !isAttack || !applyResources) return setRollProblem(t('Linea di Tiro richiede un attacco col Fucile e l’applicazione delle risorse.'))
      const prepared = prepareLineOfSight(fresh, state.campaign, weapon.id, true)
      if (prepared.problem) return setRollProblem(prepared.problem)
      liveSight = prepared
    }
    if (fresh && hasFightEuphoria(fresh) && applyResources && (!!strike || weapon?.range === 'Melee')) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
    }
    let voicePlan: DreadVoicePlan | undefined
    if (voiceSelected) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === fresh.id)) return setRollProblem(t('Scegli un PG del gruppo per Voce del Terrore.'))
      const prepared = prepareDreadVoice(fresh, state.combat, { targetId: voiceTargetId, visible: voiceVisible, spellcast, reaction, applied: applyResources, attack: isAttack })
      if (!prepared.plan) return setRollProblem(prepared.problem ?? t('Voce del Terrore non disponibile.'))
      voicePlan = prepared.plan
    }
    let terrorPlan: DreadTerrorPlan | undefined
    if (terrorSelected) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === fresh.id)) return setRollProblem(t('Scegli un PG del gruppo per Terrorizzare.'))
      const prepared = prepareDreadTerror(fresh, state.combat, { targetId: terrorTargetId, near: terrorNear, spellcast, reaction, applied: applyResources, attack: isAttack })
      if (!prepared.plan) return setRollProblem(prepared.problem ?? t('Terrorizzare non disponibile.'))
      terrorPlan = prepared.plan
    }
    const furyScars = fresh ? prepareFuryBonus(fresh, state.campaign, !!fresh.hf?.wolfForm && applyResources) : { bonus: 0 }
    const furyProblem = furyScars.problem ?? (fresh?.hf?.wolfForm && applyResources ? rollCommandProblem(rollCommandStamp()) : null)
    if (furyProblem) return setRollProblem(furyProblem)
    const freshHf = fresh ? hfOf(fresh) : null
    if (useFeed) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!freshHf || freshHf.transformation !== 'vampire' || freshHf.feedTokens < 1) return setRollProblem(t('Nutrirsi non più disponibile: nessun tiro o gettone consumato.'))
    }
    if (fresh && hasFirstStrike(fresh) && applyResources && isAttack && !reaction) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
    }
    let cannonPaid = dreadPc
    if (spirit) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === fresh.id)) return setRollProblem(t('Scegli un PG presente nel gruppo per Cannone Spirituale.'))
      const prepared = prepareSpiritualCannon(dreadPc!, cannonConfirmed, reaction, applyResources)
      if (!prepared.pc) return setRollProblem(prepared.problem ?? t('Cannone Spirituale non disponibile.'))
      cannonPaid = prepared.pc
    }
    if (selectedInformation.length) {
      if (!applyResources || !fresh || !party.some((p) => p.id === fresh.id)) return setRollProblem(t('Entra & Esci richiede un PG del gruppo e Applica Speranza/Paura attivo.'))
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
    }
    const information = cannonPaid ? prepareEntryExitRoll(cannonPaid, entryExitId) : { pc: fresh, advantage: 0 }
    if (information.problem) return setRollProblem(information.problem)
    let ammunitionPc = information.pc, ammunitionSpent = 0
    if (fresh && weapon && isAttack && applyResources) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (fresh.resources?.some((r) => r.id === sixShotsResourceId(weapon.id)) && changed) return setRollProblem(changed)
      const ammunition = spendSixShots(information.pc!, state.campaign, weapon.id)
      if (!ammunition.pc) return setRollProblem(ammunition.problem ?? t('Munizioni non disponibili.'))
      ammunitionPc = ammunition.pc; ammunitionSpent = ammunition.spent ?? 0
    }
    const hfWeaponKind = weapon ? hfWeaponProperty(weapon) : undefined
    const hfEventId = `hf-attack:${crypto.randomUUID()}`
    let hfAttackNote = '', aimDisadvantage = 0
    if (fresh && weapon && isAttack && applyResources && !reaction && (hfWeaponKind === 'aimed' || hfWeaponKind === 'reloading')) {
      const prepared = prepareHfWeaponAttack(ammunitionPc!, { weaponId: weapon.id, eventId: hfEventId, confirmed: true, ...(hfWeaponKind === 'aimed' ? { targetVeryClose: aim.close, allyInMelee: aim.ally, ignoreAimed: aim.ignore } : {}) })
      if (!prepared.pc) return setRollProblem(prepared.problem ?? t('Arma non pronta per l’attacco.'))
      ammunitionPc = prepared.pc; aimDisadvantage = prepared.disadvantage ?? 0; hfAttackNote = prepared.note ?? ''
    }
    const liveExp = fresh ? experiencePlan(fresh, experiences, companion ? companionExperiences : [], experienceModes) : { hope: 0, stress: 0, bonus: 0 }
    let surroundedPlan: SurroundedPlan | undefined
    if (surroundedSelection.enabled) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (!fresh || !party.some((p) => p.id === fresh.id)) return setRollProblem(t('Scegli un PG del gruppo per Circondato.'))
      const prepared = prepareSurrounded(fresh, state.combat, weaponSlot, surroundedSelection, applyResources, liveExp.hope + (elemental !== 'none' ? 1 : 0) + liveSight.hopeCost + liveQuick.hopeCost)
      if (!prepared.plan) return setRollProblem(prepared.problem ?? t('Circondato non disponibile.'))
      surroundedPlan = prepared.plan
    }
    const liveFamily = fresh && family ? newFamilyExperience(fresh, party, family.split(':')[0], Number(family.split(':')[1])) : undefined
    if (family && !liveFamily) return setRollProblem(t('Nuova Famiglia non più disponibile: alleato, Esperienza o uso per riposo cambiati.'))
    const hopeCost = liveExp.hope + Number(!!liveFamily) + (elemental !== 'none' ? 1 : 0) + (surroundedPlan?.targets.length ?? 0) + liveSight.hopeCost + liveQuick.hopeCost
    let rollDifficulty = surroundedPlan?.primaryDifficulty ?? difficulty
    const attackTargetId = surroundedPlan?.primaryId ?? tactics.targetId
    // niente Math.random prima delle guardie: un tavolo cambiato altrove deve fermarsi senza dadi
    const commandId = `companion-roll-${crypto.randomUUID()}`
    const oil = fresh && weapon && !companion && isAttack && applyResources ? temporaryConsumableWeaponBonus(fresh, weapon.id) : undefined
    if (oil) {
      const oilTarget = state.combat?.adversaries.find((enemy) => enemy.id === attackTargetId && !enemy.defeated)
      if (!state.combat || !oilTarget) return setRollProblem(t('Olio di Melma Verde: scegli il bersaglio nello scontro per registrare il colpo.'))
      const planned = applyOilCorrosion(state.combat, fresh!.id, oil.weaponId, attackTargetId, commandId)
      if ('problem' in planned) return setRollProblem(planned.problem)
      if (rollDifficulty === '') { rollDifficulty = effectiveDifficulty(oilTarget); setDifficulty(rollDifficulty) }
    }
    let positionAdvantage = 0
    if (isAttack && !companion && (combat?.colossi?.length || state.combat?.colossi?.length)) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
      if (attackTargetId && ((combat && colossusOf(combat, attackTargetId)) || (state.combat && colossusOf(state.combat, attackTargetId))) && !state.combat?.adversaries.some((a) => a.id === attackTargetId && !a.defeated)) return setRollProblem(t('Segmento non più disponibile: scegli un altro bersaglio.'))
      positionAdvantage = colossusAttackBonus(state.combat, pcId, attackTargetId)
      if (surroundedPlan?.targets.some((a) => colossusAttackBonus(state.combat, pcId, a.id) !== positionAdvantage)) return setRollProblem(t('Circondato: i bersagli hanno fonti di vantaggio differenti per la posizione sul colosso. Risolvi gli esiti al tavolo.'))
      const net = advantage + companionAdvantage + classAdvantages.length + information.advantage + positionAdvantage + liveSight.advantage - disadvantage - Number(starved)
      if (tableDice && net !== 0 && (dieAdv === '' || !Number.isInteger(dieAdv) || dieAdv < 1 || dieAdv > 6)) return setRollProblem(t('Inserisci il d6 del vantaggio o svantaggio effettivo prima del tiro.'))
    }
    if (liveExp.problem) return setRollProblem(liveExp.problem)
    if (tableDice && (dieHope === '' || dieFear === '' || !Number.isInteger(dieHope) || !Number.isInteger(dieFear) || dieHope < 1 || dieHope > hopeSides || dieFear < 1 || dieFear > fearSides)) return setRollProblem(t('Valori dei Dualità non validi per le facce attuali: nessun costo pagato.'))
    if ((sightSelected || quickSelected) && tableDice && netAdvantage !== 0 && (dieAdv === '' || !Number.isInteger(dieAdv) || dieAdv < 1 || dieAdv > 6)) return setRollProblem(t('Inserisci il d6 del vantaggio o svantaggio effettivo prima di pagare le caratteristiche dell’arma.'))
    if (elemental !== 'none' && reaction) return setRollProblem(t('Elementalista richiede un tiro azione, non una reazione.'))
    if (elemental !== 'none' && (!fresh || subclassOf(fresh, 'sorcerer') !== 'Potere Elementale')) return setRollProblem(t('Elementalista non disponibile per questo personaggio.'))
    if (elemental === 'damage' && !isAttack) return setRollProblem(t('Indica l’attacco o i danni dell’incantesimo per conservare il bonus Elementalista.'))
    if ((spellAttack && !parseDice(spellDamageExpr)) || (extraDice.trim() && !parseDice(extraDice))) return setRollProblem(t('Espressione di dadi non valida: nessun costo pagato.'))
    if (fresh && applyResources && fresh.stressMarked + liveExp.stress > fresh.stressMax) return setRollProblem(t('Stress insufficiente per Iniziato: nessun costo pagato.'))
    if ((weaponSlot === 'companion' || weaponSlot === 'companionCommand') && (!fresh?.companion || fresh.companion.away || !isBeastbound(fresh) || !companionTrait)) return setRollProblem(t('Compagno non disponibile o tratto da incantatore del Ranger mancante.'))
    if (companionAdvantage && !fresh?.classState?.companionFollowUp) return setRollProblem(t('Il vantaggio del compagno non è più disponibile.'))
    if (aimDisadvantage && tableDice) {
      const net = advantage + companionAdvantage + classAdvantages.length + information.advantage + positionAdvantage + liveSight.advantage + Number(isolatedSelected) - disadvantage - (starved ? 1 : 0) - (isAttack ? terraWindDisadvantage(state.combat?.adversaries.find((a) => a.id === attackTargetId)) : 0) - aimDisadvantage
      if (net !== 0 && (dieAdv === '' || !Number.isInteger(dieAdv) || dieAdv < 1 || dieAdv > 6)) return setRollProblem(t('Mirare aggiunge uno svantaggio: inserisci il d6 del vantaggio o svantaggio effettivo prima del tiro.'))
    }
    const allyProblem = applyResources ? allyHopeProblem(state.campaign, fresh, allyHope, hopeCost, allyFar) : allyHope ? t('Le Speranze dell’alleato si usano solo applicando le risorse del tiro.') : null
    if (allyProblem) return setRollProblem(allyProblem)
    const ownHope = hopeCost - allyHope
    if (applyResources && fresh && fresh.hope < ownHope) return setRollProblem(t('Speranza insufficiente per le Esperienze.'))
    if (rallyId && !fresh?.classState?.rallyDice?.some((d) => d.id === rallyId)) return setRollProblem(t('Il Dado A Raccolta non è più disponibile: scegline un altro o nessuno.'))
    const activeTactics = !reaction && applyResources ? isAttack ? { ...tactics, targetId: attackTargetId } : { ...NO_TACTICS, storeSlayer: tactics.storeSlayer } : NO_TACTICS
    if (surroundedPlan && (activeTactics.focusNew || activeTactics.focusRetry || activeTactics.dominant || nemesisSwap) && tactics.targetId !== attackTargetId) return setRollProblem(t('Allinea il bersaglio della tattica al bersaglio originario di Circondato prima del tiro.'))
    if (rollDifficulty === '' && (activeTactics.focusNew || activeTactics.focusRetry || activeTactics.dominant)) return setRollProblem(t('Imposta la Difficoltà per risolvere Focus e Predatore Dominante; senza di essa usa una conferma manuale al tavolo.'))
    if (tableDice && activeTactics.focusRetry && activeTactics.retryValues?.length !== 2) return setRollProblem(t('Inserisci i due d12 per il possibile rilancio Focus.'))
    if (tableDice && activeTactics.slayerAttack && activeTactics.slayerValues?.length !== activeTactics.slayerAttack) return setRollProblem(t('Inserisci un d6 per ogni Dado dello Sterminatore scelto.'))
    const prepared = fresh && applyResources ? prepareTacticRoll(ammunitionPc!, activeTactics, useStore.getState().combat, isAttack, reaction, ownHope, Math.random, { hope: hopeSides, fear: fearSides }) : { pc: fresh, bonus: 0 }
    if (prepared.problem) return setRollProblem(prepared.problem)
    let paid = prepared.pc
    if (paid && applyResources && liveExp.stress) {
      const spent = spendPcCosts(paid, { stress: liveExp.stress }, stats?.armorScore ?? 0)
      if (!spent.pc) return setRollProblem(spent.problem)
      paid = spent.pc
    }
    if (fresh && rally && applyResources) {
      const spent = classAction([paid!], fresh.id, { kind: 'rallySpend', dieId: rally.id, purpose: 'roll', hopeCost: ownHope }, () => 'unused')
      if (spent.problem) return setRollProblem(spent.problem)
      paid = spent.pcs![0]
    } else if (paid && applyResources) {
      const spent = spendPcCosts(paid, { hope: ownHope }, 0)
      if (!spent.pc) return setRollProblem(spent.problem)
      paid = spent.pc
    }
    if (honedSelected && paid && applyResources) paid = { ...paid, hf: { ...hfOf(paid), focus: hfOf(paid).focus - 1 } }
    if (liveFamily && paid && applyResources) paid = spendNewFamily(paid)
    const paidAllyCampaign = applyResources && allyHope > 0 ? spendAllyHope(state.campaign, allyHope) : undefined
    let stressConsequence = ''
    if (paid && fresh && applyResources && paid.stressMarked > fresh.stressMarked && paid.stressMarked === paid.stressMax && paid.hf?.wolfForm) {
      const rampage = rollFuryDamage(paid, furyScars.bonus)
      paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
      stressConsequence = rampage.note
    }
    setRollProblem('')
    let r = rollDuality({
      modifier: modifier + prepared.bonus + liveExp.bonus - expPlan.bonus + dreadModifier,
      advantage: advantage + companionAdvantage + classAdvantages.length + information.advantage + positionAdvantage + liveSight.advantage + Number(isolatedSelected),
      // Vento del Terranamante: attacchi contro di lui con svantaggio finché non subisce danni
      disadvantage: disadvantage + (starved ? 1 : 0) + (isAttack ? terraWindDisadvantage(state.combat?.adversaries.find((a) => a.id === attackTargetId)) : 0) + aimDisadvantage,
      difficulty: rollDifficulty === '' ? undefined : rollDifficulty,
      extraDice: rollDice || undefined,
      fearDie: useFeed ? 20 : undefined,
      hopeDie: hopeSides,
      table: tableDice ? { hope: Number(dieHope), fear: Number(dieFear), advantageDie: dieAdv === '' ? undefined : dieAdv, extra: dieExtra === '' ? undefined : dieExtra } : undefined,
    })
    if (tableDice) {
      setDieHope('')
      setDieFear('')
      setDieAdv('')
      setDieExtra('')
    }
    const attackId = uid('attack')
    if (paid && applyResources && !reaction) {
      const queued = queuedClassRoll(paid, r, isAttack, attackTargetId, nemesisSwap, reaction)
      paid = queued.pc; r = queued.roll
      if (conversation && effectiveTrait === 'presence') paid = { ...paid, effects: paid.effects?.filter((e) => !e.id.startsWith('core:benefit:contact-conversation:')) }
    }
    let finalized = paid ? finishTacticRoll(paid, activeTactics, useStore.getState().combat, r, commandId, reaction, undefined, !!fearConversion) : null
    if (finalized) r = finalized.roll
    let convertedPcs: typeof state.pcs | undefined
    let conversionNote: string | undefined
    if (fearConversion && finalized) {
      const preparedPcs = state.pcs.map((p) => p.id === finalized!.pc.id ? finalized!.pc : p)
      const resolved = consumeFearConversion(preparedPcs, party, pcId, fearConversion, conversionConfirmed, finalized.hopeConverted)
      if (!resolved.pcs) return setRollProblem(resolved.problem ?? t('Conversione non disponibile.'))
      convertedPcs = resolved.pcs; conversionNote = resolved.note
      finalized = { ...finalized, pc: resolved.pcs.find((p) => p.id === pcId)! }
    }
    if (finalized && applyResources) {
      const preparedPcs = convertedPcs ?? useStore.getState().pcs.map((p) => p.id === finalized.pc.id ? finalized.pc : p)
      const aftermath = settleRollAftermath(preparedPcs, { actorId: finalized.pc.id, eventId: commandId, reaction, trait: effectiveTrait, attack: isAttack, success: r.crit || r.success, weaponId: weapon?.id, targetId: attackTargetId }, useStore.getState().combat)
      if (aftermath.problem) return setRollProblem(aftermath.problem)
      useStore.setState({ pcs: aftermath.pcs, ...(aftermath.combat ? { combat: aftermath.combat } : {}), ...(paidAllyCampaign ? { campaign: paidAllyCampaign } : {}) })
      if (paidAllyCampaign) addLog('hope', t('{name}: {allyHope} Speranze dell’alleato potente nel costo di questo tiro', { name: fresh?.name, allyHope }))
      if (conversionNote) addLog('note', conversionNote)
      if (liveSight.hopeCost) addLog('note', t('{name}: Linea di Tiro con {name2}, 2 Speranze prima del tiro e una fonte di vantaggio; costo già incluso', { name: finalized.pc.name, name2: weapon!.name }))
      if (liveQuick.hopeCost) addLog('note', t('{name}: Tiro Rapido, 2 Speranze prima del tiro; +4 al danno di questo attacco con l’arma primaria, già incluso e non raddoppiato dal critico', { name: finalized.pc.name }))
      if (dreadNote) addLog('note', dreadNote)
      if (hfAttackNote) addLog('note', hfAttackNote)
      if (hfWeaponKind === 'reloading' && weapon) setReloadPending({ weaponId: weapon.id, eventId: hfEventId })
      if (ammunitionSpent) addLog('note', t('{name}: Sei Colpi, 1 Munizione spesa per l’attacco con {name2}; {current}/6 rimaste', { name: finalized.pc.name, name2: weapon!.name, current: finalized.pc.resources?.find((r) => r.id === sixShotsResourceId(weapon!.id))?.current }))
      if (spirit) addLog('note', t('{name}: Cannone Spirituale, 1 Focus prima del tiro', { name: finalized.pc.name }))
      if (surroundedPlan) addLog('note', t('{name}: Circondato, {v} Speranza prima del tiro; bersagli aggiuntivi {v2}', { name: finalized.pc.name, v: surroundedPlan.targets.length, v2: surroundedPlan.targets.map((a) => a.label).join(', ') }))
      if (stressConsequence) addLog('note', stressConsequence)
      if (liveExp.hope || elemental !== 'none' || liveExp.stress || Object.keys(experienceModes.mastery).length) addLog('note', t('{name}: Esperienze, {hope} Speranza e {stress} Stress; modificatore {v}{elemental}', { name: finalized.pc.name, hope: liveExp.hope, stress: liveExp.stress, v: signed(liveExp.bonus), elemental: elemental !== 'none' ? t('; Elementalista, 1 Speranza') : '' }))
      if (liveFamily) addLog('note', t('{name}: Nuova Famiglia, Esperienza «{name2}» di un alleato {v}, 1 Speranza; uso per riposo', { name: finalized.pc.name, name2: liveFamily.name, v: signed(liveFamily.bonus) }))
      if (finalized.retried) addLog('note', t('{name}: termina Focus, rilancia solo i Dualità; un unico esito applicato', { name: finalized.pc.name }))
      if (activeTactics.focusNew || activeTactics.dominant) addLog('hope', t('{name}: {part} Speranza per tattiche prima del tiro', { name: finalized.pc.name, part: Number(activeTactics.focusNew) + Number(activeTactics.dominant) }))
      if (activeTactics.slayerAttack) addLog('note', t('{name}: spende {slayerAttack} d6 Sterminatore, +{bonus} al tiro', { name: finalized.pc.name, slayerAttack: activeTactics.slayerAttack, bonus: prepared.bonus }))
      if (finalized.replaceHope) addLog('note', t('{name}: conserva un d6 Sterminatore al posto della Speranza del tiro', { name: finalized.pc.name }))
      // gettoni delle carte core consumati dall'azione e scorte temporanee che scadono con questo tiro
      for (const note of aftermath.notes) addLog('note', note)
    }
    const euphoria = pc && weaponStats ? fightEuphoriaDamage(pc, weaponSlot, weaponStats, r.crit, applyResources) : undefined
    const attackDamage = euphoria ? [addDamageBonus(euphoria.damage, (!weapon ? stats?.damageBonus ?? 0 : 0) + (elemental === 'damage' ? 3 : 0) + liveQuick.damageBonus + livePaired.bonus), ...damageExtraParts].filter(Boolean).join('+') : addDamageBonus(damageExpr, livePaired.bonus - paired.bonus)
    setFightEuphoria(null)
    setResult(r); setHfFailure(null)
    setResultOrigin({ reaction, combatId: state.combat?.id, actorId: pc?.id, demigod: hf?.transformation === 'demigod', voice: voicePlan, terror: terrorPlan }); setHumiliateOpen(false); setDreadArmorOpen(false)
    setVoiceOpen(false); setVoiceMode(false); setVoiceVisible(false)
    setTerrorOpen(false); setTerrorMode(false); setTerrorNear(false)
    setBurdenConfirmed(false)
    setFearConversion(null); setConversionConfirmed(false)
    setEntryExitId('')
    setCannonConfirmed(false)
    setLineOfSight(null)
    setQuickFire(null)
    setDreadMastery(null)
    setCourageClaimed(false)
    setCourageGain(0)
    setHitConfirmed(false)
    setElemental('none')
    setExperienceModes({ ...experienceModes, mastery: {} })
    setLastTactic(activeTactics)
    setTactics({ ...tactics, focusNew: false, focusRetry: false, retryValues: undefined, dominant: false, slayerAttack: 0, slayerValues: undefined, rerollOnes: false })
    setSlayerDamage(0)
    setDamageSlayerCount(0)
    setRerollDamageOnes(false)
    setRuthlessDamage(false)
    setSevereDamage(false)
    setResultId(commandId)
    setTrueStrikeConfirmed(false)
    setResultApplied(applyResources)
    setSneakAlly(false)
    setLastCommand(companion ? { id: commandId, applied: applyResources, reaction } : null)
    setFollowCompanion(false)
    // Le capacità «prossimo attacco» terminano ora, ma il danno di QUESTO tiro conserva i bonus.
    const surroundedAssisted = !!oil || !!sneak || !!(target && markedBonus) || !!pc?.effects?.some((e) => e.id === `core:benefit:reprisal:${attackTargetId}`) || (!!pc && warMagicDice(pc) > 0 && !r.withHope)
    setRolledAttack(isAttack && pc ? { ...(form ? { beastformSince: form.since } : {}), id: attackId, pcId: pc.id, damage: attackDamage, name: damageName, type: weapon?.damageType ?? form?.attack?.damageType ?? companion?.damageType ?? (spellAttack || spirit ? 'mag' : 'phy'), targetId: attackTargetId, weaponId: weapon?.id, meleeWeapon: !!strike || weapon?.range === 'Melee' || form?.attack?.range === 'Melee', weaponDice: euphoria?.weaponDice ?? (attack && (weapon || form) ? parseDice(attack.damage)?.dice.reduce((n, d) => n + Math.abs(d.count), 0) ?? 0 : 0), warDice: warMagicDice(pc), oil: !!oil && (r.crit || r.success === true), oilPending: !!oil && !r.crit && r.success !== true, martialStance: isMartialArtist(pc) ? hfOf(pc).activeStance : null, primalEligible: spirit ? false : undefined, brawlerSubclass: subclassOf(pc, 'brawler') || undefined, deathStrike: !companion && canDeathStrike(pc), trueStrike: !companion && canTrueStrike(pc), surrounded: surroundedPlan, surroundedAssisted, pcDamage: !companion, ...(cloudCloaked && !pc.classState?.cloaked && !sneakAlly ? { damageTargetIds: [...pc.shadowCloud!.blockedEnemyIds] } : {}) } : null)
    setSurroundedSelection({ ...NO_SURROUNDED }); setSurroundedOpen(false)
    setMoment(null); setMomentOpen(false); setRollBenefits([])
    setRallyId(''); setHoned(false); setIsolated(false); setFamily(''); setAllyHope(0); setAllyFar(false)
    setDamageRallyId('')
    setDamage(null)
    setTickedIds([])
    setFavorTaken(false)
    if (fresh && freshHf && useFeed) updatePcHf(fresh.id, { feedTokens: freshHf.feedTokens - 1 })
    if (pc && hf && patronAid && warlock) {
      updatePcHf(pc.id, { favor: Math.max(0, hf.favor - 1) })
      setPatronAid(false)
    }
    const who = pc?.name ?? t('Tiro')
    const traitName = damageName ? t(' attacco con {damageName}', { damageName }) : effectiveTrait === 'none' ? '' : ` ${traitLabel(effectiveTrait as TraitKey)}`
    const outcome = r.outcome ? ` — ${outcomeLabel(r.outcome)}` : r.crit ? t(' — critico') : r.withHope ? t(' con Speranza') : t(' con Paura')
    const rollOutcome = r.crit ? 'crit' : r.withHope ? 'hope' : 'fear'
    addLog('roll', t('{who}: tiro{tableDice}{reaction}{traitName} = {total}{rollDifficulty}{outcome} (Speranza {hope}, Paura {fear})', { who, tableDice: tableDice ? t(' al tavolo') : '', reaction: reaction ? t(' di reazione') : '', traitName, total: r.total, rollDifficulty: rollDifficulty !== '' ? ` vs ${rollDifficulty}` : '', outcome, hope: r.hope, fear: r.fear }), {
      roll: { ...(pc ? { pcId: pc.id } : {}), who, outcome: rollOutcome, reaction },
    })
    // lo schermo dei giocatori mostra solo i tiri dei PG, senza la Difficoltà
    if (pc) {
      const kind = r.crit ? 'crit' : r.withHope ? 'hope' : 'fear'
      const label = r.outcome ? outcomeLabel(r.outcome) : r.crit ? t('Successo critico') : r.withHope ? t('con Speranza') : t('con Paura')
      setLastRoll({ who: pc.name, total: r.total, hope: r.hope, fear: r.fear, kind, label, reaction,
        declaration: { id: commandId, pcId: pc.id, trait: effectiveTrait, spell: spellcast && !companion && !cannon && !weaponSlot, attack: isAttack, difficulty: rollDifficulty === '' ? null : Number(rollDifficulty), resourcesApplied: applyResources, hopeSides, fearSides: useFeed ? 20 : 12, ...(finalized?.hopeConverted ? { kindConverted: true } : {}), ...(shadowCloudFor === pc.id ? { feature: 'shadow-cloud' as const } : {}) },
      })
      setResultStamp(useStore.getState().lastRoll?.ts ?? null)
    }

    if (!applyResources) return
    // Tracce prima dell'esito: la rettifica revoca soltanto le conseguenze ordinarie realmente applicate
    const outcomeBefore = pc ? useStore.getState().pcs.find((p) => p.id === pc.id) : undefined, fearBefore = useStore.getState().fear
    const celestial = pc && celestialFear && !reaction && effectiveTrait === 'presence' && subclassOf(pc, 'seraph') === 'Sentinella Alata' && r.success && r.withHope
    applyRollResources(finalized?.pc ?? pc, r, reaction, { markPc, changeFear, updatePc: useStore.getState().updatePc }, { replaceHope: finalized?.replaceHope || !!celestial })
    if (euphoria && pc) {
      const before = useStore.getState().pcs.find((p) => p.id === pc.id)
      if (before) {
        markPc(pc.id, 'hope', 1, t('Ebrezza della Lotta: Speranza aggiuntiva del critico in Mischia'))
        markPc(pc.id, 'stress', -1, t('Ebrezza della Lotta: recupero aggiuntivo del critico in Mischia'))
        const after = useStore.getState().pcs.find((p) => p.id === pc.id)!
        setFightEuphoria({ hope: after.hope - before.hope, stress: before.stressMarked - after.stressMarked })
      }
    }
    if (celestial) changeFear(-1, t('Volto Celeste: Paura ridotta al posto della Speranza'))
    if (finalized?.fearReduction) changeFear(-finalized.fearReduction, t('Predatore Dominante: colpisce il Focus'))
    if (pc) {
      const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
      if (fresh) {
        const afterAction = reaction ? fresh : applyPcEvent(fresh, 'action')
        const afterAttack = isAttack ? applyPcEvent(afterAction, 'attack') : afterAction
        const tracked = isAttack && !reaction && !companion ? trackFirstStrike(afterAttack, attackId, r.success === true || r.crit) : afterAttack
        // Portata Minacciosa termina col primo attacco riuscito con quell'arma
        const reached = finishPatronWeaponHit(tracked, weapon?.id, isAttack && !reaction && !companion && (r.success === true || r.crit))
        useStore.getState().updatePc(pc.id, r.withHope ? reached : applyPcEvent(reached, 'rollFear'))
        // Cerchio di Potere: un gettone per ogni tiro attacco di chi è nel cerchio
        if (isAttack && !reaction && !companion) useStore.setState({ pcs: consumeWitchCircle(useStore.getState().pcs, [pc.id], commandId, 'attack') })
        if (companion && (r.success || r.crit) && r.withHope) useStore.getState().actPcClass(pc.id, { kind: 'companionSuccess', rollId: commandId })
      }
    }
    const outcomeAfter = pc ? useStore.getState().pcs.find((p) => p.id === pc.id) : undefined
    // rettifiche dello stesso tiro: Fascino e Dono sul fallimento, Dita Agili su ogni tiro di Astuzia
    if (pc && !companion && outcomeBefore && outcomeAfter) setHfFailure({ id: commandId, actorId: pc.id, rollStamp: useStore.getState().lastRoll?.ts ?? 0, roll: r, reaction, applied: true, trait: effectiveTrait, outcomeBefore: hfOutcomeTracks(outcomeBefore), outcomeAfter: hfOutcomeTracks(outcomeAfter), fearGained: Math.max(0, useStore.getState().fear - fearBefore) })
  }

  // richiesta di tiro mostrata ai giocatori: un clic imposta PG, tratto, Difficoltà e vantaggio
  function applyRequest(req: RollRequest) {
    setVoiceMode(false); setVoiceVisible(false); setVoiceOpen(false)
    setTerrorMode(false); setTerrorNear(false); setTerrorOpen(false)
    setEntryExitId('')
    setCannonConfirmed(false)
    const next = req.pcId ?? pcs.find((p) => !p.dead && !req.rolled.includes(p.name))?.id ?? pcId
    if (next !== pcId) {
      setFearConversion(null); setConversionConfirmed(false)
      setPcId(next)
      setTactics({ ...NO_TACTICS })
      setExperienceModes({ ...NO_EXPERIENCE_MODES })
      setChallenge(false)
      setElemental('none')
      setSpellcast(false)
      setSpellDamageExpr('')
      setExperiences([])
      setCompanionExperiences([])
      setSneakAlly(false)
      setFollowCompanion(false)
      setLastCommand(null)
      setWeaponSlot('')
      setSurroundedSelection({ ...NO_SURROUNDED })
      setCastTrait('')
      setRallyId('')
      setDamageRallyId('')
      setResult(null)
      setFightEuphoria(null)
      setRolledAttack(null)
    }
    setTrait(req.trait ?? 'none')
    setDifficulty(req.difficulty ?? '')
    setAdvantage(req.advantage === 'advantage' ? 1 : 0)
    setDisadvantage(req.advantage === 'disadvantage' ? 1 : 0)
    setReaction(req.reaction)
  }

  const appliedRequest = useRef<string | null>(null)
  const applyInitialRequest = useEffectEvent(() => {
    if (!preset?.requestId || rollRequest?.id !== preset.requestId || appliedRequest.current === preset.requestId) return
    appliedRequest.current = preset.requestId
    applyRequest(rollRequest)
  })
  useEffect(() => { applyInitialRequest() }, [preset?.requestId, rollRequest?.id])

  function correctedOil(pcs: ReturnType<typeof useStore.getState>['pcs'], roll: DualityResult): ReturnType<typeof settleRollAftermath> {
    if (!rolledAttack?.oilPending || !resultApplied || !(roll.crit || roll.success)) return { pcs, notes: [] as string[] }
    return settleRollAftermath(pcs, { actorId: rolledAttack.pcId, eventId: resultId, reaction: resultOrigin?.reaction ?? false, trait: 'none', attack: true, success: true, weaponId: rolledAttack.weaponId, targetId: rolledAttack.targetId }, useStore.getState().combat)
  }
  function publishCorrectedOil(roll: DualityResult) {
    const aftermath = correctedOil(useStore.getState().pcs, roll)
    if (aftermath.problem) { setRollProblem(aftermath.problem); return false }
    if (aftermath.combat) {
      useStore.setState({ pcs: aftermath.pcs, combat: aftermath.combat })
      setRolledAttack((attack) => attack ? { ...attack, oil: true, oilPending: false } : attack)
      for (const note of aftermath.notes) addLog('note', note)
    }
    return true
  }
  // un tiro rettificato da un privilegio: l'Olio segue il nuovo esito e il Coraggio preso sul fallimento si azzera
  function acceptCorrectedRoll(roll: DualityResult) {
    if (!publishCorrectedOil(roll)) return false
    setResult(roll); setCourageClaimed(false); setCourageGain(0)
    return true
  }
  function rectifyRoll(value: number, reason: string) {
    if (inline && ordinaryDamageCommitted) return setRollProblem(t('Danno già applicato a questo bersaglio.'))
    if (!pc || !result) return
    if (rolledAttack && useStore.getState().combat?.resolvedEventIds?.includes(surroundedReceipt(rolledAttack.id))) return setRollProblem(t('Circondato già applicato: conserva il tiro condiviso definitivo.'))
    const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
    if (fresh && (demigodBurdenUsed(fresh, resultId) || dreadVoiceUsed(fresh, resultId) || dreadTerrorUsed(fresh, resultId))) return setRollProblem(t('Conseguenze già risolte: conserva l’esito definitivo confermato al tavolo.'))
    const total = result.total + value, success = rolledAttack?.trueStrikeApplied ? true : result.difficulty === undefined ? undefined : result.crit || total >= result.difficulty
    const outcome = success === undefined ? undefined : outcomeOf(success, result.withHope, result.crit)
    if (!publishCorrectedOil({ ...result, success, outcome })) return
    setResult({ ...result, total, extra: result.extra + value, success, outcome })
    const current = useStore.getState().lastRoll
    if (current && current.ts === resultStamp) {
      if (success && !result.success && courageClaimed) {
        if (courageGain) markPc(pc.id, 'hope', -courageGain, t('Coraggio rettificato: {reason} ha reso il tiro riuscito', { reason }))
        setCourageClaimed(false); setCourageGain(0)
      }
      useStore.setState({ lastRoll: { ...current, total, label: outcome ? outcomeLabel(outcome) : t('Tiro con {reason}', { reason }) } })
      if (resultApplied && !result.success && success) {
        const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
        if (fresh && rolledAttack?.pcId === fresh.id) useStore.getState().updatePc(fresh.id, confirmFirstStrike(fresh, rolledAttack.id))
        const target = useStore.getState().combat?.adversaries.find((a) => a.id === lastTactic.targetId && !a.defeated)
        if (fresh && target && lastTactic.focusNew) useStore.getState().updatePc(pc.id, { classState: { ...fresh.classState, rangerFocus: { targetId: target.id, label: target.label } } })
        if (target && lastTactic.dominant) changeFear(-1, t('Predatore Dominante: tiro riuscito con {reason}', { reason }))
      }
      if (lastCommand?.applied && success && result.withHope) useStore.getState().actPcClass(pc.id, { kind: 'companionSuccess', rollId: lastCommand.id })
    }
    addLog('note', t('{name}: totale rettificato a {total} con {reason} (+{value}); nessun nuovo evento di tiro', { name: pc.name, total, reason, value }))
  }
  function applyTrueStrike() {
    const state = useStore.getState(), fresh = state.pcs.find((p) => p.id === pcId), current = state.lastRoll
    if (rolledAttack && state.combat?.resolvedEventIds?.includes(surroundedReceipt(rolledAttack.id))) return setRollProblem(t('Circondato già applicato: Colpo Preciso va scelto prima dei danni condivisi.'))
    if (fresh && demigodBurdenUsed(fresh, resultId)) return setRollProblem(t('Fardello già risolto: Colpo Preciso va scelto prima delle conseguenze del fallimento.'))
    if (tickedIds.length) return setRollProblem(t('Il conto di questo tiro è già avanzato: rettifica l’esito al tavolo prima di usare Colpo Preciso.'))
    if (!fresh || !result || !rolledAttack || rolledAttack.pcId !== fresh.id || !resultApplied || resultOrigin?.reaction || !current || current.ts !== resultStamp || resultOrigin?.combatId !== state.combat?.id || !pcsInPlay(state.pcs, state.campaign).some((p) => p.id === fresh.id)) return setRollProblem(t('Questo attacco non è più disponibile per Colpo Preciso.'))
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return setRollProblem(changed)
    const converted = resolveTrueStrike(fresh, { id: rolledAttack.id, ownerId: fresh.id, acquiredAtRoll: rolledAttack.trueStrike === true, roll: result, courageGain: courageClaimed ? courageGain : 0 }, { confirmed: trueStrikeConfirmed, failedConfirmed: trueStrikeConfirmed })
    if (!converted.pc || !converted.roll) return setRollProblem(converted.problem ?? t('Colpo Preciso non disponibile.'))
    const target = state.combat?.adversaries.find((a) => a.id === lastTactic.targetId && !a.defeated)
    const paid = target && lastTactic.focusNew ? { ...converted.pc, classState: { ...converted.pc.classState, rangerFocus: { targetId: target.id, label: target.label } } } : converted.pc
    const aftermath = correctedOil(state.pcs.map((p) => p.id === paid.id ? paid : p), converted.roll)
    if (aftermath.problem) return setRollProblem(aftermath.problem)
    useStore.setState({ pcs: aftermath.pcs, ...(aftermath.combat ? { combat: aftermath.combat } : {}), lastRoll: { ...current, label: outcomeLabel(converted.roll.outcome!) } })
    for (const note of aftermath.notes) addLog('note', note)
    if (target && lastTactic.dominant) state.changeFear(-1, t('Predatore Dominante: attacco riuscito con Colpo Preciso'))
    state.addLog('note', t('{name}: Colpo Preciso, 1 Speranza; attacco riuscito con dadi e totale originali{courageClaimed}. Nessun nuovo tiro o premio di Dualità.', { name: paid.name, courageClaimed: courageClaimed && courageGain ? t('; revocata la Speranza del fallimento di Coraggio') : '' }))
    setResult(converted.roll); setRolledAttack({ ...rolledAttack, trueStrikeApplied: true, ...(aftermath.combat ? { oil: true, oilPending: false } : {}) })
    setCourageClaimed(false); setCourageGain(0); setTrueStrikeConfirmed(false); setRollProblem('')
  }
  function applyBurden(choice: 'stress' | 'fear') {
    if (!result || !resultOrigin?.actorId || resultOrigin.actorId !== pc?.id || resultStamp === null) return setRollProblem(t('Il Semidio di questo tiro non è più selezionato.'))
    const resolved = resolveDemigodBurden({ id: resultId, actorId: resultOrigin.actorId, rollStamp: resultStamp, roll: result, applied: resultApplied, demigodAtRoll: resultOrigin.demigod === true }, choice, burdenConfirmed)
    if (!resolved.roll) return setRollProblem(resolved.problem ?? t('Fardello non disponibile per questo tiro.'))
    setResult(resolved.roll); setBurdenConfirmed(false); setRollProblem('')
  }
  const burdenCommitted = !!pc && resultOrigin?.actorId === pc.id && demigodBurdenUsed(pc, resultId)
  const voiceCommitted = !!pc && resultOrigin?.actorId === pc.id && dreadVoiceUsed(pc, resultId)
  const terrorCommitted = !!pc && resultOrigin?.actorId === pc.id && dreadTerrorUsed(pc, resultId)
  const cruelCommitted = !!pc && !!rolledAttack && dreadStrikeApplied(pc, rolledAttack.id)
  const ordinaryDamageCommitted = !!rolledAttack && !!combat?.resolvedEventIds?.includes(`damage:${rolledAttack.id}:${rolledAttack.targetId}`)
  const surroundedCommitted = !!rolledAttack && !!combat?.resolvedEventIds?.includes(surroundedReceipt(rolledAttack.id))
  const surroundedHit = !!rolledAttack?.surrounded && !!result && surroundedHits(rolledAttack.surrounded, result).length > 0
  // Fascino, Dono del Patrono e Arcana della Maestria rettificano lo stesso tiro fallito, se nessun altro privilegio l'ha già fatto
  const correction = pc && result && resultApplied && hfFailure && hfFailure.actorId === pc.id && hfFailure.id === resultId && hfFailure.rollStamp === resultStamp ? { ...hfFailure, roll: result, courageGain: courageClaimed ? courageGain : 0 } : null
  const correctionBlocked = burdenCommitted || voiceCommitted || terrorCommitted || rolledAttack?.trueStrikeApplied ? t('Il tiro è già stato rettificato da un altro privilegio: risolvi al tavolo.') : undefined
  const primalMagic = rolledAttack?.primalEligible !== false && (spellcast || rolledAttack?.type === 'mag')
  const momentContext: AttackMomentContext | null = pc && damage && result && rolledAttack?.pcId === pc.id ? moment ? { ...moment, roll: result, committed: moment.committed || cruelCommitted || (inline && ordinaryDamageCommitted) } : { id: rolledAttack.id, ownerId: pc.id, combatId: resultOrigin?.combatId, damage, roll: result, magic: rolledAttack.type === 'mag' || !!rolledAttack.warAdded || !!rolledAttack.oil, damageType: rolledAttack.type, mixed: (!!rolledAttack.warAdded || !!rolledAttack.oil) && rolledAttack.type !== 'mag', weaponId: rolledAttack.weaponId, meleeWeapon: rolledAttack.meleeWeapon, weaponDice: rolledAttack.weaponDice, targetId: rolledAttack.targetId || undefined, used: rollBenefits.filter((k) => k !== 'poet'), committed: cruelCommitted || (inline && ordinaryDamageCommitted), martialStance: rolledAttack.martialStance, primalEligible: rolledAttack.primalEligible, brawlerSubclass: rolledAttack.brawlerSubclass, deathStrike: rolledAttack.deathStrike, damageTargetIds: rolledAttack.damageTargetIds, beastformSince: rolledAttack.beastformSince } : null
  function applyMoment(request: AttackMomentRequest): string | null {
    const state = useStore.getState()
    if (!momentContext || state.lastRoll?.ts !== resultStamp) return t('Questo non è più l’ultimo attacco: verifica il risultato al tavolo.')
    if (request.kind === 'assassin-first-strike' || request.kind === 'assassin-death-strike') {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return changed
    }
    try {
      const saved = readPersistedFields(PERSIST_KEY, ['activeCampaignId', 'pcs', 'combat', 'lastRoll', 'campaign']) as Pick<typeof state, 'activeCampaignId' | 'pcs' | 'combat' | 'lastRoll' | 'campaign'> | null
      const stamp = (s: Pick<typeof state, 'activeCampaignId' | 'pcs' | 'combat' | 'lastRoll' | 'campaign'>) => JSON.stringify([s.activeCampaignId, s.pcs, s.combat, s.lastRoll, s.campaign])
      if (!saved || stamp(saved) !== stamp(state)) return t('Tavolo modificato in un’altra finestra: ricarica prima di applicare la capacità.')
    } catch { return t('Impossibile verificare il salvataggio del tavolo. Nessuna risorsa spesa.') }
    const party = pcsInPlay(state.pcs, state.campaign)
    if (!party.some((p) => p.id === momentContext.ownerId)) return t('Il personaggio non è più nel gruppo in gioco.')
    const changed = rollCommandProblem(rollCommandStamp())
    if (changed) return changed
    const resolved = resolveAttackMoment(state.pcs, state.combat, momentContext, request, undefined, party, state.campaign)
    if (!resolved.pcs || !resolved.context) return resolved.problem ?? t('Capacità non disponibile.')
    useStore.setState({ pcs: resolved.pcs, ...(resolved.combat ? { combat: resolved.combat } : {}) })
    if (resolved.note) state.addLog('note', resolved.note)
    setMoment(resolved.context); setDamage(resolved.context.damage)
    return null
  }

  // capacità dopo il tiro (Cuore di Poeta, Manipolare la Magia): una sola volta per tiro, sull’ultimo tiro registrato
  function applyAfterRollBenefit(kind: RollBenefit, confirmed: boolean, value?: number): string | null {
    if (!pc || !result) return t('Tiro obsoleto o scelta già risolta.')
    const s = useStore.getState(), fresh = s.pcs.find((p) => p.id === pc.id)
    if (!fresh || s.lastRoll?.ts !== resultStamp || demigodBurdenUsed(fresh, resultId) || dreadVoiceUsed(fresh, resultId) || dreadTerrorUsed(fresh, resultId) || rollBenefits.includes(kind) || (kind.startsWith('primal-') && rollBenefits.some((k) => k.startsWith('primal-')))) return t('Tiro obsoleto o scelta già risolta.')
    const r = afterClassRoll(fresh, result, kind, confirmed, primalMagic, value)
    if (!r.pc) return r.problem ?? t('Capacità non disponibile.')
    let paid = r.pc
    if (paid.hf?.wolfForm && paid.stressMarked > fresh.stressMarked && paid.stressMarked === paid.stressMax) { const scars = prepareFuryBonus(paid, s.campaign); const changed = scars.problem ?? rollCommandProblem(rollCommandStamp()); if (changed) return changed; s.addLog('note', rollFuryDamage(paid, scars.bonus).note); paid = { ...paid, hf: { ...paid.hf, wolfForm: false } } }
    s.updatePc(pc.id, paid); setRollBenefits([...rollBenefits, kind])
    if (kind === 'primal-range') s.addLog('note', t('{name}: Manipolare, portata aumentata di una categoria per questa magia; conferma GM', { name: pc.name }))
    else rectifyRoll(r.bonus!, kind === 'poet' ? t('Cuore di Poeta') : t('Manipolare la Magia'))
    return null
  }
  // danni dell’attacco appena tirato, con i bonus confermati prima del tiro e le risorse spese ora
  function rollAttackDamage() {
    if (!result || !rolledAttack) return
    if (inline && ordinaryDamageCommitted) return setRollProblem(t('Danno già applicato a questo bersaglio.'))
    if (manualDamage !== '' && (!Number.isSafeInteger(manualDamage) || manualDamage < 0)) return setRollProblem(t('Danno non valido.'))
    if (result.success === undefined && !result.crit && !hitConfirmed) return setRollProblem(t('Conferma prima che l’attacco abbia colpito: nessuna risorsa spesa.'))
    const damageState = useStore.getState(), damagePc = damageState.pcs.find((p) => p.id === rolledAttack.pcId)
    if (rolledAttack.pcDamage && !damagePc) return setRollProblem(t('PG non più disponibile per questo danno.'))
    if (damageState.campaign.weredragon !== undefined || (rolledAttack.pcDamage && (umbraHatredAvailable(damageState.campaign) || (rolledAttack.umbraScars ?? 0) > 0 || !!damagePc && dreadStateActive(damagePc, 'dread-dread-avatar') || (rolledAttack.avatarDice ?? 0) > 0)) || (pc && (hasFirstStrike(pc) || rolledAttack.surrounded) && resultApplied)) {
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setRollProblem(changed)
    }
    let expr = rolledAttack.damage, surroundedAssisted = rolledAttack.surroundedAssisted
    if (!parseDice(expr)) return setRollProblem(t('Espressione danni non valida: nessuna risorsa spesa.'))
    const umbra = rolledAttack.umbraScars === undefined ? prepareUmbraScarDamage(rolledAttack.pcDamage ? damagePc! : null, damageState.campaign, expr) : { expression: expr, bonus: rolledAttack.umbraScars }
    if (!umbra.expression) return setRollProblem(umbra.problem ?? t('Bonus Cicatrici non disponibile.'))
    expr = umbra.expression
    const avatarDice = rolledAttack.avatarDice ?? (rolledAttack.pcDamage && damagePc ? dreadDamageContribution(damagePc, null, damageState.fear).avatarDice : 0)
    if (rolledAttack.avatarDice === undefined && avatarDice) expr += `+${avatarDice}d6`
    let warAdded = rolledAttack.warAdded, warOffset = rolledAttack.warOffset
    if (!warAdded && rolledAttack.warDice && !result.withHope && (result.success || hitConfirmed)) {
      warOffset = parseDice(expr)!.dice.reduce((n, term) => n + Math.abs(term.count), 0)
      expr += `+${rolledAttack.warDice}d10`; warAdded = true
    }
    let count = damageSlayerCount
    if (pc && !damage && resultApplied && (slayerDamage || damageRallyId || ruthlessDamage)) {
      if (ruthlessDamage) {
        if (!/^\d+d\d+/.test(expr)) return setRollProblem(t('Non posso aumentare la Competenza di questa espressione: nessuna risorsa spesa; usa il calcolo manuale.'))
        expr = expr.replace(/^(\d+)d/, (_, n: string) => `${Number(n) + 1}d`)
        if (warAdded && warOffset !== undefined) warOffset++
      }
      const spent = useStore.getState().actPcClass(pc.id, { kind: 'tacticDamage', slayerCount: slayerDamage, rallyId: damageRallyId || undefined, rerollOnes: rerollDamageOnes, ruthless: ruthlessDamage })
      if (spent.problem) return setRollProblem(spent.problem)
      if (spent.sides) expr += `+1d${spent.sides}`
      if (slayerDamage) expr += `+${slayerDamage}d6`
      count = slayerDamage
      setDamageRallyId('')
    }
    if (pc && !damage && resultApplied && !reaction) {
      const fresh = useStore.getState().pcs.find((p) => p.id === pc.id)
      if (fresh) { const queued = queuedClassDamage(confirmFirstStrike(fresh, rolledAttack.id), expr, rolledAttack.targetId); expr = queued.expr; surroundedAssisted ||= queued.extraWeaponDice > 0; useStore.getState().updatePc(pc.id, queued.pc) }
    }
    setDamageSlayerCount(count)
    setSlayerDamage(0)
    const baseDamage = manualDamage === '' ? rollTacticDamage(expr, count, result.crit, rerollDamageOnes) : { expr, total: manualDamage, rolls: [], modifier: manualDamage, bonusFromCrit: 0 }
    const oiled = baseDamage && rolledAttack.oil && manualDamage === '' ? addOilDamage(baseDamage, result.crit) : undefined
    const d = oiled?.damage ?? baseDamage
    setRolledAttack({ ...rolledAttack, damage: expr, warAdded, warOffset, surroundedAssisted, umbraScars: umbra.bonus, avatarDice, oilDamage: oiled?.oil })
    setDamage(d)
    // Incanto Notturno svanisce quando infliggi danni, salvo 1 Stress per mantenerlo
    if (d && pc && resultApplied && !damage && d.total > 0 && rolledAttack.pcDamage) useStore.setState({ pcs: recordHfOutgoingDamage(useStore.getState().pcs, pc.id, rolledAttack.id, false, d.total) })
    if (d) addLog('roll', t('{name}: danni con {name2} {expr}{crit} = {total}{bonus}', { name: pc?.name, name2: rolledAttack.name, expr: d.expr, crit: result.crit ? ' (critico)' : '', total: d.total, bonus: umbra.bonus ? t(' · La Forza dell’Odio: +{bonus} dalle Cicatrici già incluso', { bonus: umbra.bonus }) : '' }))
  }
  useEffect(() => {
    if (!result || !resultId || !onReceipt) return
    onReceipt({
      resolutionKind: 'pc-roll', eventId: rolledAttack?.id ?? resultId,
      campaignId: originCampaignId, combatId: resultOrigin?.combatId,
      actorId: resultOrigin?.actorId, targetId: rolledAttack?.targetId,
      total: result.total,
      outcome: result.outcome ? outcomeLabel(result.outcome) : result.crit ? t('Critico!') : result.withHope ? t('con Speranza') : t('con Paura'),
      formula: rolledAttack?.damage, damage: damage?.total, damageType: rolledAttack?.type,
      melee: !!rolledAttack?.meleeWeapon, hit: !!(result.crit || result.success || hitConfirmed),
      special: cruelCommitted || !!rolledAttack?.surrounded || !!rolledAttack?.oil || !!rolledAttack?.warAdded,
      applied: ordinaryDamageCommitted,
    })
  }, [result, resultId, resultOrigin, rolledAttack, damage, originCampaignId, hitConfirmed, cruelCommitted, ordinaryDamageCommitted, onReceipt])
  useEffect(() => { if (inline && resultId) resultRef.current?.focus({ preventScroll: true }) }, [inline, resultId])
  return (
    <div className="stack">
      <fieldset className="table-preparation" hidden={inline && !!result} disabled={inline && !!result}>
      {rollRequest && (
        <div className="callout row between">
          <span>
            <b>{t('Richiesta ai giocatori:')}</b> {requestTitle(rollRequest)} · {rollRequest.pcName ?? t('tutto il gruppo')}
            {rollRequest.difficulty !== null && t(' · Difficoltà {difficulty}', { difficulty: rollRequest.difficulty })}
          </span>
          <button className="small" onClick={() => applyRequest(rollRequest)}>
            {t('Imposta il tiro')}
          </button>
        </div>
      )}
      <div className="fields">
        {inline && isAttack && <label className="field">{t('Bersaglio dell’attacco')}<select aria-label={t('Bersaglio dell’attacco')} value={tactics.targetId} onChange={(event) => {
          const targetId = event.target.value
          setTactics({ ...tactics, targetId })
          const target = combat?.adversaries.find((enemy) => enemy.id === targetId)
          setDifficulty(target ? effectiveDifficulty(target) : '')
        }}><option value="">{t('Tiro libero · nessun bersaglio')}</option>{combat?.adversaries.filter((enemy) => !enemy.defeated).map((enemy) => <option value={enemy.id} key={enemy.id}>{enemy.label} · {t('Diff.')} {effectiveDifficulty(enemy)}</option>)}</select></label>}
        <label className="field">
          <span>{t('Personaggio')}</span>
          <select aria-label={t('Personaggio')} value={pcId} disabled={!!preset?.requestId && !!rollRequest?.pcId} onChange={(e) => {
            setVoiceMode(false); setVoiceVisible(false); setVoiceOpen(false)
            setTerrorMode(false); setTerrorNear(false); setTerrorOpen(false)
            setFightEuphoria(null)
            setEntryExitId('')
            setFearConversion(null); setConversionConfirmed(false)
            setPcId(e.target.value); setPairedWeapon(null); setLineOfSight(null); setQuickFire(null); setTactics({ ...NO_TACTICS }); setSurroundedSelection({ ...NO_SURROUNDED }); setSurroundedOpen(false); setExperiences([]); setCompanionExperiences([]); setSneakAlly(false); setFollowCompanion(false); setLastCommand(null); setWeaponSlot(''); setCastTrait(''); setRallyId(''); setDamageRallyId(''); setPatronAid(false); setFeedDie(false); setResult(null); setRolledAttack(null)
            setExperienceModes({ ...NO_EXPERIENCE_MODES }); setChallenge(false); setElemental('none'); setSpellcast(false); setSpellDamageExpr('')
          }}>
            <option value="">{t('— nessuno —')}</option>
            {pcs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {pc && castChoices.length > 1 && <label className="field">
          <span>{t('Tratto Incantesimo del tiro')}</span>
          <select value={pc.spellcastTrait} onChange={(e) => { setCastTrait(e.target.value as TraitKey); setTrait(e.target.value as TraitKey) }}>
            {castChoices.map((traitDef) => <option key={traitDef} value={traitDef}>{traitLabel(traitDef as TraitKey)}</option>)}
          </select>
        </label>}
        {pc && (pc.primaryWeapon || pc.secondaryWeapon || brawlerStrike(pc) || spiritualCannonAvailable(pc) || pc.beastform || (isBeastbound(pc) && pc.companion)) && (
          <label className="field">
            <span>{t('Attacco con arma')}</span>
            <select aria-label={t('Attacco con arma')} value={weaponSlot} onChange={(e) => { setLineOfSight(null); setQuickFire(null); setSurroundedSelection({ ...NO_SURROUNDED }); setVoiceMode(false); setVoiceVisible(false); setTerrorMode(false); setTerrorNear(false); setPairedWeapon(null); setWeaponSlot(e.target.value as AttackSlot); setCompanionExperiences([]); setCannonConfirmed(false); setRollProblem('') }}>
              <option value="">{t('— nessuna —')}</option>
              {/* in Forma Bestiale niente armi */}
              {pc.beastform && <option value="beastform">{t('Forma Bestiale: {name}', { name: pc.beastform.name })}</option>}
              {!pc.beastform && pc.primaryWeapon && <option value="primary">{pc.primaryWeapon.name}</option>}
              {!pc.beastform && pc.secondaryWeapon && <option value="secondary">{pc.secondaryWeapon.name}</option>}
              {isBeastbound(pc) && pc.companion && (
                <optgroup label={t('Compagno animale')}><option value="companion" disabled={pc.companion.away}>
                  {t('Compagno:')}{' '}{pc.companion.name || t('senza nome')}{' '}{t('(Tiro Incantesimo)')}{pc.companion.away ? t(' — fuori scena') : ''}
                </option><option value="companionCommand" disabled={pc.companion.away}>{t('Comando al compagno (senza attacco)')}</option></optgroup>
              )}
              {brawlerStrike(pc) && <option value="brawler">{t('Colpo del Lottatore (tratto a scelta)')}</option>}
              {spiritualCannonAvailable(pc) && <option value="spirit">{t('Cannone Spirituale · Istinto · Lontana · 1 Focus')}</option>}
            </select>
          </label>
        )}
        {versatile && <label><input type="checkbox" checked={versatileOn} onChange={(e) => setVersatileOn(e.target.checked)} />{t('Versatile: secondo profilo ({n}', { n: traitLabel((versatile.trait.toLowerCase() as TraitKey)) ?? versatile.trait })}, {rangeLabel(versatile.range)}, {versatile.damage})</label>}
        {propertyStatus && <small className="muted">{t('Proprietà {name}', { name: propertyStatus.name })}: {propertyStatus.automated ? t('gestita dall’app (statistiche o capacità sul danno già tirato)') : t('da risolvere al tavolo')}</small>}
        {pc && weapon && <SixShotsControls key={`${pc.id}:${weapon.id}`} pcId={pc.id} weaponId={weapon.id} />}
        {pc && weapon && hfWeaponProperty(weapon) === 'reloading' && <HfWeaponControls key={`hf:${pc.id}:${weapon.id}`} pcId={pc.id} weaponId={weapon.id} pendingEventId={reloadPending?.weaponId === weapon.id ? reloadPending.eventId : undefined} />}
        {pc && weapon && isAttack && !reaction && hfWeaponProperty(weapon) === 'aimed' && <fieldset className="stack tight"><legend>{t('Mirare · {name}', { name: weapon.name })}</legend>
          <label><input type="checkbox" checked={aim.close} onChange={(e) => setAim({ ...aim, close: e.target.checked })} />{t('Bersaglio entro distanza Prossima da te')}</label>
          <label><input type="checkbox" checked={aim.ally} onChange={(e) => setAim({ ...aim, ally: e.target.checked })} />{t('Bersaglio in Mischia con un tuo alleato')}</label>
          {(aim.close || aim.ally) && <label><input type="checkbox" checked={aim.ignore} onChange={(e) => setAim({ ...aim, ignore: e.target.checked })} />{t('Segna 1 Stress per ignorare lo svantaggio')}</label>}
          {!applyResources && <small>{t('Senza applicare le risorse del tiro, svantaggio e Stress si gestiscono al tavolo.')}</small>}
        </fieldset>}
        {pc && weaponSlot === 'primary' && weapon?.burden === 2 && !pc.beastform && lineOfSightAvailable(campaign) && <label><input type="checkbox" checked={sightSelected} onChange={(e) => setLineOfSight(e.target.checked ? { pcId: pc.id, weaponId: weapon.id } : null)} />{t('Confermo Linea di Tiro su questa arma · 2 Speranze per vantaggio')}</label>}
        {sightSelected && <small>{t('Conferma la caratteristica del Fucile. Il vantaggio è già incluso fra le fonti effettive e si annulla normalmente con lo svantaggio; il costo si somma a Esperienze e altri privilegi.')}</small>}
        {pc && weaponSlot === 'primary' && weapon && (weapon.burden === 1 || ignoresBurden(pc)) && pc.secondaryWeapon?.burden === 1 && !pc.beastform && quickFireAvailable(campaign) && <label><input type="checkbox" checked={quickSelected} onChange={(e) => setQuickFire(e.target.checked ? { pcId: pc.id, primaryId: weapon.id, secondaryId: pc.secondaryWeapon!.id } : null)} />{t('Confermo Tiro Rapido dell’arma secondaria · 2 Speranze per +4 al danno primario')}</label>}
        {quickSelected && <small>{t('Il +4 fisso appartiene soltanto a questo attacco primario. Il critico e la Competenza non lo moltiplicano.')}</small>}
        {pc && weaponSlot === 'primary' && weapon && (pairedSelected || pairedWeaponAvailable(pc)) && <label><input type="checkbox" checked={pairedSelected} onChange={(e) => setPairedWeapon(e.target.checked ? { pcId: pc.id, primaryId: weapon.id, secondaryId: pc.secondaryWeapon!.id } : null)} />{t('Confermo il bersaglio in Mischia · Accoppiato della secondaria, +')}{pairedSelected ? paired.bonus : preparePairedWeapon(pc, weapon.id, true).bonus}{' '}{t('al danno primario')}</label>}
        {pairedSelected && <small>{t('Con Circondato conferma tutti i bersagli in Mischia. Il bonus fisso appartiene solo alla primaria e non viene moltiplicato da Competenza o critico.')}</small>}
        {paired.problem && <p role="alert">{paired.problem}</p>}
        {quickProblem && <small role="alert">{quickProblem}</small>}
        <label className="field">
          <span>{t('Tratto')}</span>
          <select aria-label={t('Tratto')} value={effectiveTrait} disabled={!!attack || !!companion} onChange={(e) => setTrait(e.target.value as TraitKey | 'none')}>
            <option value="none">{t('— nessuno —')}</option>
            {TRAITS.map((traitDef) => (
              <option key={traitDef.key} value={traitDef.key}>
                {traitLabel(traitDef.key)} {stats ? t('({signed})', { signed: signed(stats.traits[traitDef.key]) }) : ''}
                {pc?.spellcastTrait === traitDef.key ? t(' · incantatore') : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('Difficoltà')}</span>
          <input
            type="number"
            value={surroundedPreview.plan?.primaryDifficulty ?? difficulty}
            disabled={surroundedSelection.enabled}
            aria-label={t('Difficoltà')}
            onChange={(e) => setDifficulty(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
            list="difficulty-ladder"
          />
          <datalist id="difficulty-ladder">
            {DIFFICULTY_LADDER.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>{t('Altro modificatore')}</span>
          <input type="number" value={extraMod} onChange={(e) => setExtraMod(parseInt(e.target.value, 10) || 0)} />
        </label>
      </div>

      {pc && hasSurrounded(pc) && surroundedWeapon(pc, weaponSlot) && <SurroundedOptions combat={combat} value={surroundedSelection} problem={surroundedPreview.problem} onChange={(value) => { setSurroundedSelection(value); setRollProblem('') }} />}
      {surroundedPreview.plan && <small>{t('Difficoltà del bersaglio originario di Circondato: {primaryDifficulty}. Ogni bersaglio aggiuntivo usa la propria Difficoltà.', { primaryDifficulty: surroundedPreview.plan.primaryDifficulty })}</small>}
      {pc && weapon && isAttack && !companion && temporaryConsumableWeaponBonus(pc, weapon.id) && <label className="field">{t('Bersaglio dell’Olio di Melma Verde')}<select aria-label={t('Bersaglio dell’Olio di Melma Verde')} disabled={surroundedSelection.enabled} value={surroundedSelection.enabled ? surroundedSelection.primaryId : tactics.targetId} onChange={(e) => { setTactics({ ...tactics, targetId: e.target.value }); setRollProblem('') }}><option value="">{t('Scegli un avversario attivo')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select><small>{t('Al successo: +1d8 magico nello stesso attacco e Corroso temporaneo (−2 alle soglie). L’app applica Corroso prima di risolvere il danno; il GM ne decide la fine.')}</small></label>}
      {weapon && Array.isArray(campaign.weredragon?.weapons) && campaign.weredragon.weapons.some((w) => w.pcId === pcId && w.weaponId === weapon.id) && <label>{t('Forlorne · bersaglio dell’arma Chiave')}<select aria-label={t('Forlorne · bersaglio dell’arma Chiave')} disabled={surroundedSelection.enabled} value={keyTargetId} onChange={(e) => { setTactics({ ...tactics, targetId: e.target.value }); setRollProblem('') }}><option value="">{t('Altro bersaglio · nessun bonus')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select><small>{victoryKey.problem ?? (victoryKey.bonus ? t('+1 Competenza già incluso nella base dell’arma contro Forlorne.') : t('Il bonus richiede Forlorne collegata alla scena corrente.'))}</small></label>}
      {spirit && pc && <div className="stack tight">
        <small>{t('Cannone Spirituale · {n} Focus disponibili. Costa 1 Focus anche se manca; se colpisce, {damage} danni magici. Non è un attacco con arma o un Tiro Incantesimo.', { n: hf?.focus ?? 0, damage: cannon?.damage })}</small>
        <label><input type="checkbox" checked={cannonConfirmed} onChange={(e) => { setCannonConfirmed(e.target.checked); setRollProblem('') }} />{t('Confermo un avversario entro Lontana per Cannone Spirituale')}</label>
      </div>}
      {pc && applyResources && hopeCost > 0 && allyHopePool(campaign, pc) > 0 && <div className="row tight"><label className="field">{t('Speranze dell’alleato potente (riserva {allyHopePool}', { allyHopePool: allyHopePool(campaign, pc) })})<input aria-label={t('Speranze dell’alleato potente')} type="number" min={0} max={Math.min(hopeCost, allyHopePool(campaign, pc))} value={allyHope} onChange={(e) => setAllyHope(Math.max(0, Math.trunc(Number(e.target.value) || 0)))} /></label>{allyHope > 0 && <label><input type="checkbox" checked={allyFar} onChange={(e) => setAllyFar(e.target.checked)} />{t('Il PG è entro Lontana dall’alleato')}</label>}</div>}
      {pc && !companion && newFamilyAvailable(pc) && <label className="field">{t('Nuova Famiglia · Esperienza di un alleato (1 Speranza, una volta per riposo)')}<select aria-label={t('Nuova Famiglia')} value={family} onChange={(e) => setFamily(e.target.value)}><option value="">{t('Nessuna')}</option>{pcs.filter((p) => p.id !== pc.id && !p.dead).flatMap((p) => p.experiences.map((x, i) => x.name ? <option key={`${p.id}:${i}`} value={`${p.id}:${i}`}>{p.name}: {x.name} {signed(x.bonus)}</option> : null))}</select></label>}
      {honedAvailable && <label><input type="checkbox" checked={honed} onChange={(e) => setHoned(e.target.checked)} />{t('Posa Affinata: 1 Focus prima del tiro, +1 Competenza per questo attacco')}</label>}
      {isolatingAvailable && <label><input type="checkbox" checked={isolated} onChange={(e) => setIsolated(e.target.checked)} />{t('Posa Isolante: confermo nessun’altra creatura entro Prossima da me o dal bersaglio (vantaggio)')}</label>}
      {pc && challengeAvailable(pc) && <label><input type="checkbox" checked={challenge} onChange={(e) => { setChallenge(e.target.checked); setDieHope('') }} />{t('Raccogliere la Sfida: Dado Speranza d20 (al massimo 2 PF liberi)')}</label>}
      {pc?.effects?.some((e) => e.id.startsWith('core:benefit:contact-conversation:')) && <label><input type="checkbox" checked={conversation} onChange={(e) => setConversation(e.target.checked)} />{t('Conversazione pertinente al contatto: Dado Speranza d20 su Presenza')}</label>}
      {pc?.effects?.some((e) => e.id.startsWith('core:benefit:contact-roll:')) && <small>{t('Contatto: +3 al risultato del Dualità scelto prima di stabilire esito e risorse. Il GM conferma questa lettura; termina l’effetto se già contato al tavolo.')}</small>}
      {pc && isAttack && pc.effects?.some((e) => e.id.startsWith('core:benefit:nemesis:')) && <><label className="field"><span>{t('Bersaglio di Nemesi')}</span><select aria-label={t('Bersaglio di Nemesi')} value={tactics.targetId} onChange={(e) => setTactics({ ...tactics, targetId: e.target.value })}><option value="">{t('Scegli…')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label><label><input type="checkbox" checked={nemesisSwap} onChange={(e) => setNemesisSwap(e.target.checked)} />{t('Nemesi: scambia i risultati contro il bersaglio designato')}</label></>}
      {pc && subclassOf(pc, 'seraph') === 'Sentinella Alata' && <label><input type="checkbox" checked={celestialFear} onChange={(e) => setCelestialFear(e.target.checked)} />{t('Volto Celeste: sul successo di Presenza con Speranza riduci Paura invece di guadagnare Speranza')}</label>}
      {pc && subclassOf(pc, 'sorcerer') === 'Potere Elementale' && <label className="field">{t('Elementalista · controllo dell’elemento confermato')}<select aria-label={t('Elementalista')} value={elemental} onChange={(e) => setElemental(e.target.value as typeof elemental)}><option value="none">{t('Nessun bonus')}</option><option value="action">{t('1 Speranza prima del tiro: +2 all’azione')}</option><option value="damage" disabled={!isAttack}>{t('1 Speranza prima del tiro: +3 ai danni di questo attacco')}</option></select></label>}
      {spellcast && !weaponSlot && <label className="field">{t('Danni dell’incantesimo (vuoto = non è un attacco)')}<input aria-label={t('Danni dell’incantesimo')} disabled={voiceSelected || terrorSelected} placeholder={t('Es. 2d8+3, includi la Competenza prevista')} value={spellDamageExpr} onChange={(e) => setSpellDamageExpr(e.target.value)} /></label>}
      {pc && shadowCloudAvailable(pc) && <div className="callout stack tight">
        <label><input type="checkbox" checked={shadowCloudFor === pc.id} onChange={(e) => {
          setShadowCloudFor(e.target.checked ? pc.id : null)
          if (e.target.checked) { setSpellcast(true); setCastTrait('finesse'); setTrait('finesse'); setWeaponSlot(''); setSpellDamageExpr(''); setDifficulty(15); setReaction(false); setApplyResources(true); setVoiceMode(false); setTerrorMode(false) }
          setRollProblem('')
        }} />{t('Nube di Tenebra · dichiara Incantesimo 15 prima di tirare')}</label>
        <small>{t('Dopo il successo, chiudi il pannello dadi e conferma la nube negli strumenti di classe. Il GM conferma quali avversari hanno la visuale bloccata.')}</small>
      </div>}
      {!!classAdvantages.length && <small>{t('Vantaggio automatico: {join}', { join: classAdvantages.join(', ') })}.</small>}
      {pc && dreadMasteryAvailable(pc) && <label><input type="checkbox" checked={dreadMastery === pcId} disabled={reaction || !applyResources} onChange={(e) => { setDreadMastery(e.target.checked ? pcId : null); setRollProblem('') }} />{t('Padronanza del Terrore · bonus pari alla Paura prima di questo tiro azione, 1/riposo')}</label>}
      {avatar && <small>{t('Avatar del Terrore:')}{' '}{pc!.hope > 0 ? t('1 Speranza prima del tiro azione, pagata con gli altri costi; il primo tiro danni dell’attacco del PG aggiunge i d6 della Paura corrente, poi conserva questa espressione.') : t('Con 0 Speranze la forma termina prima del tiro azione e non aggiunge d6.')}{' '}{t('Le reazioni non pagano questo costo.')}</small>}
      {pc && isAttack && !companion && colossusTargets.length > 0 && <label className="field">{t('Segmento bersaglio dell’attacco')}<select aria-label={t('Segmento bersaglio dell’attacco')} disabled={surroundedSelection.enabled} value={colossusTargetId} onChange={(e) => { setTactics({ ...tactics, targetId: e.target.value }); setRollProblem('') }}><option value="">{t('Nessun segmento · altro bersaglio')}</option>{tactics.targetId && !colossusTargets.some((a) => a.id === tactics.targetId) && <option value={tactics.targetId}>{combat?.adversaries.find((a) => a.id === tactics.targetId)?.label ?? t('Bersaglio precedente')}</option>}{colossusTargets.map((a) => <option key={a.id} value={a.id}>{t('{label} · Difficoltà {effectiveDifficulty}', { label: a.label, effectiveDifficulty: effectiveDifficulty(a) })}</option>)}</select><small>{colossusAdvantage ? t('Vantaggio automatico: il PG occupa questo segmento. Non aggiungerlo di nuovo fra i vantaggi manuali.') : t('Il vantaggio richiede la posizione registrata sul segmento scelto.')}{' '}{t('Imposta la Difficoltà del bersaglio nel tiro.')}</small></label>}
      {pc && <EntryExitChoices pc={pc} value={entryExitId} onChange={setEntryExitId} />}
      {pc && (isAttack || isSlayer(pc)) && !reaction && (hasClass(pc, 'ranger') || isSlayer(pc) || slayerPool(pc) > 0) && <fieldset disabled={!applyResources}><CoreTacticsOptions key={pc.id} pc={pc} combat={combat} value={tactics} onChange={setTactics} table={tableDice} hopeSides={hopeSides} fearSides={fearSides} /></fieldset>}
      {pc && pc.experiences.some((e) => e.name) && (
        <div className="stack tight">
          <small>{t('Esperienze · costo previsto {hope} Speranza, {stress} Stress', { hope: expPlan.hope, stress: expPlan.stress })}</small>
          <div className="row tight">
            {pc.experiences.map((e, i) =>
              e.name ? (
                <label key={i} className="tag">
                  <input
                    type="checkbox"
                    checked={experiences.includes(i)}
                    onChange={(ev) => setExperiences(ev.target.checked ? [...experiences, i] : experiences.filter((x) => x !== i))}
                  />
                  {e.name} {signed(e.bonus)}
                </label>
              ) : null,
            )}
          </div>
          {knowledgeExperience(pc) && experiences.map((i) => pc.experiences[i] && <ExperiencePrivileges pc={pc} key={i} entryKey={`pc:${i}`} name={pc.experiences[i].name} value={experienceModes} onChange={setExperienceModes} />)}
        </div>
      )}

      {companion && <fieldset className="stack tight">
        <legend>{t('Esperienze di')}{' '}{companion.name || t('compagno')}{' '}{t('· 1 Speranza ciascuna')}</legend>
        <div className="row tight">{companion.experiences.map((e, i) => e.name && <label className="tag" key={i}><input type="checkbox" checked={companionExperiences.includes(i)} onChange={(ev) => setCompanionExperiences(ev.target.checked ? [...companionExperiences, i] : companionExperiences.filter((x) => x !== i))} />{e.name} {signed(e.bonus)}</label>)}</div>
        {pc && knowledgeExperience(pc) && companionExperiences.map((i) => companion.experiences[i] && <ExperiencePrivileges pc={pc} key={i} entryKey={`companion:${i}`} name={companion.experiences[i].name} value={experienceModes} onChange={setExperienceModes} />)}
        <small>{t('Usa il tratto Incantesimo del Ranger. Il vantaggio successivo richiede un successo con Speranza e la conferma che la prossima azione ne sfrutti il risultato.')}</small>
      </fieldset>}
      {pc?.classState?.companionFollowUp && !companion && <label><input type="checkbox" checked={followCompanion} disabled={reaction} onChange={(e) => setFollowCompanion(e.target.checked)} />{t('La mia azione sfrutta il successo del compagno (+1 vantaggio)')}</label>}
      <div className="row">
        <label>
          {t('Vantaggi')}
          <input type="number" min={0} max={6} value={advantage} onChange={(e) => setAdvantage(Math.max(0, parseInt(e.target.value, 10) || 0))} />
        </label>
        <label>
          {t('Svantaggi')}
          <input type="number" min={0} max={3} value={disadvantage} onChange={(e) => setDisadvantage(Math.max(0, parseInt(e.target.value, 10) || 0))} />
        </label>
        <label title={t('Es. Rally Die d6, d8')}>
          {t('Dadi extra')}
          <input style={{ width: '5rem' }} value={extraDice} onChange={(e) => setExtraDice(e.target.value)} placeholder="d6" />
        </label>
      </div>
      <div className="row">
        <label>
          <input type="checkbox" checked={reaction} onChange={(e) => setReaction(e.target.checked)} />{' '}{t('Tiro di reazione')}
        </label>
        {pc && hasClass(pc, 'rogue') && isAttack && pc.shadowCloud?.active && <label>{t('Bersaglio per la visuale della Nube di Tenebra')}<select aria-label={t('Bersaglio per la visuale della Nube di Tenebra')} disabled={surroundedSelection.enabled} value={keyTargetId} onChange={(e) => setTactics({ ...tactics, targetId: e.target.value })}><option value="">{t('Nessun bersaglio confermato')}</option>{combat?.adversaries.filter((enemy) => !enemy.defeated).map((enemy) => <option key={enemy.id} value={enemy.id}>{enemy.label}</option>)}</select><small>{cloudCloaked ? t('Ammantato contro questo bersaglio: Attacco Furtivo già incluso.') : t('Nessun beneficio della nube contro questo bersaglio.')}</small></label>}
        {pc && hasClass(pc, 'rogue') && isAttack && !pc.classState?.cloaked && !cloudCloaked && <label><input type="checkbox" checked={sneakAlly} onChange={(e) => setSneakAlly(e.target.checked)} />{t('Alleato in Mischia al bersaglio: Attacco Furtivo (+{tierOfLevel}', { tierOfLevel: tierOfLevel(pc.level) })}d6)</label>}
        {stats && (pc?.spellcastTrait || stats.spellcastBonus !== 0) && (
          <label>
              <input type="checkbox" checked={!spirit && spellcast} disabled={spirit} onChange={(e) => { setVoiceMode(false); setVoiceVisible(false); setTerrorMode(false); setTerrorNear(false); setSpellcast(e.target.checked); if (e.target.checked && pc?.spellcastTrait) setTrait(pc.spellcastTrait) }} />{' '}{t('Tiro da incantatore ({signed}', { signed: signed(stats.spellcastBonus) })})
          </label>
        )}
        <label title={t('Aggiorna Speranza del PG e Paura del GM')}>
          <input type="checkbox" checked={applyResources} onChange={(e) => { setApplyResources(e.target.checked); setFearConversion(null); setConversionConfirmed(false) }} />{' '}{t('Applica Speranza/Paura')}
        </label>
      </div>
      {pc && <FearConversionOptions party={pcs} actorId={pc.id} choice={fearConversion} confirmed={conversionConfirmed} disabled={!applyResources} onChange={(choice) => { setFearConversion(choice); setRollProblem('') }} onConfirm={(confirmed) => { setConversionConfirmed(confirmed); setRollProblem('') }} />}
      {pc && hf && (warlock || hf.transformation === 'vampire' || target) && (
        <div className="row">
          {warlock && (
            <label title={t('Tiro legato alla sfera d\'influenza del patrono')}>
              <input type="checkbox" checked={patronAid} disabled={hf.favor < 1} onChange={(e) => setPatronAid(e.target.checked)} />{' '}{t('Aiuto del patrono (1 Favore, +d{patronDieSides}', { patronDieSides: patronDieSides(pc) })})
            </label>
          )}
          {hf.transformation === 'vampire' && (
            <label>
              <input type="checkbox" checked={feedDie} disabled={!canUseFeed} onChange={(e) => setFeedDie(e.target.checked)} />{' '}{t('1 segnalino Nutrirsi: Dado Paura d20 ({feedTokens} rimasti)', { feedTokens: hf.feedTokens })}
            </label>
          )}
          {target && (
            <label>
              <input type="checkbox" checked={markedBonus} onChange={(e) => setMarkedBonus(e.target.checked)} />{' '}{t('Contro {label}, Marchiato a Morte (+{markedForDeathBonus} danni)', { label: target.label, markedForDeathBonus: markedForDeathBonus(pc) })}
            </label>
          )}
        </div>
      )}
      {hfNotes.length > 0 && <small className="muted">{t('Hope & Fear: {join}', { join: hfNotes.join(' · ') })}</small>}
      {wolf && !wolfForRoll && <small className="fear">{t('Iniziato segnerà l’ultimo Stress: Furia Ululante e fine Forma di Lupo prima del tiro; nessun d10 della forma su questa azione.')}</small>}
      <small className="muted">
        {t('Modificatore totale {signed}', { signed: signed(modifier) })}
        {attack && t(' ({spirit} {v}, danni {damage})', { spirit: spirit ? t('Istinto') : 'arma', v: signed(attack.modifier), damage: attack.damage })}
        {strike && t(' ({name}, danni {damage})', { name: strike.name, damage: strike.damage })}{' '}{t('· Aiutare un alleato = +1 vantaggio (costa 1 Speranza a chi aiuta).')}
        {pc && t(' Speranza: {hope}/{hopeMax}.', { hope: pc.hope, hopeMax: hopeMax(pc) })}
      </small>
      <label title={t('I giocatori tirano dadi veri: inserisci i valori e l\'app applica Speranza, Paura ed esito')}>
        <input type="checkbox" checked={tableDice} onChange={(e) => setTableDice(e.target.checked)} />{' '}{t('Dadi tirati al tavolo')}
      </label>
      {!!rallyDice.length && <label className="field">{t('A Raccolta per questo tiro (prima di tirare)')}<select value={rallyId} onChange={(e) => setRallyId(e.target.value)}><option value="">{t('Nessuno')}</option>{rallyDice.map((d) => <option key={d.id} value={d.id}>{t('Dado d{sides}', { sides: d.sides })}</option>)}</select></label>}
      {tableDice && (
        <div className="row tight table-dice">
          <label>
            {t('Dado Speranza')}
            <input type="number" min={1} max={hopeSides} value={dieHope} aria-label={t('Dado Speranza')} onChange={(e) => setDieHope(dieValue(e.target.value, hopeSides))} />
          </label>
          <label>
            {t('Dado Paura')}
            <input type="number" min={1} max={fearSides} value={dieFear} aria-label={t('Dado Paura')} onChange={(e) => setDieFear(dieValue(e.target.value, fearSides))} />
          </label>
          {netAdvantage !== 0 && (
            <label>
              d6 {netAdvantage > 0 ? t('vantaggio (il più alto)') : t('svantaggio')}
              <input type="number" min={1} max={6} value={dieAdv} aria-label={t('Dado di vantaggio o svantaggio')} onChange={(e) => setDieAdv(dieValue(e.target.value, 6))} />
            </label>
          )}
          {rollDice && (
            <label title={rollDice}>
              {t('Dadi extra ({rollDice}', { rollDice })})
              <input type="number" min={0} value={dieExtra} aria-label={t('Somma dei dadi extra')} onChange={(e) => setDieExtra(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0))} />
            </label>
          )}
        </div>
      )}
      {pc && spellcast && !weaponSlot && (voiceCard || voiceMode) && <div className="callout stack tight">
        <b>{t('Voce del Terrore · Tiro Incantesimo')}</b>
        <small>{t('Scegli questa carta prima del tiro. Sul successo, il comando dedicato risolve 1 Stress e Trattenuto temporaneo. Percorso guidato per gli avversari dello scontro; altre creature restano al tavolo.')}</small>
        <label><input type="checkbox" disabled={reaction || !applyResources || (!voiceCard && !voiceMode)} checked={voiceMode} onChange={(e) => { setVoiceMode(e.target.checked); setVoiceVisible(false); setTerrorMode(false); setTerrorNear(false); setRollProblem(''); if (e.target.checked) { setSpellDamageExpr(''); setTactics({ ...NO_TACTICS }); setSlayerDamage(0) } }} />{t('Questo Tiro Incantesimo è Voce del Terrore')}</label>
        {voiceMode && <>
          <label className="field">{t('Bersaglio di Voce del Terrore')}<select aria-label={t('Bersaglio di Voce del Terrore')} disabled={!voiceSelected} value={voiceTargetId} onChange={(e) => { setVoiceTargetId(e.target.value); setVoiceVisible(false); setRollProblem(''); const enemy = combat?.adversaries.find((a) => a.id === e.target.value); setDifficulty(enemy ? effectiveDifficulty(enemy) : '') }}><option value="">{t('Scegli…')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
          <label><input type="checkbox" disabled={!voiceSelected} checked={voiceVisible} onChange={(e) => { setVoiceVisible(e.target.checked); setRollProblem('') }} />{t('Confermo che il bersaglio di Voce del Terrore sia visibile')}</label>
          <small>{t('Questo incantesimo non infligge danni ordinari. Il tiro può usare la Difficoltà scelta dal GM.')}</small>
        </>}
      </div>}
      {pc && spellcast && !weaponSlot && (terrorCard || terrorMode) && <div className="callout stack tight">
        <b>{t('Terrorizzare · Tiro Incantesimo')}</b>
        <small>{t('Scegli questa carta prima del tiro. Sul successo, il comando dedicato risolve 1d4 Stress e, con Paura, Vulnerabile temporaneo. La spinta opzionale di una categoria viene risolta dal GM al tavolo. Percorso guidato per gli avversari dello scontro.')}</small>
        <label><input type="checkbox" disabled={reaction || !applyResources || (!terrorCard && !terrorMode)} checked={terrorMode} onChange={(e) => { setTerrorMode(e.target.checked); setTerrorNear(false); setVoiceMode(false); setVoiceVisible(false); setRollProblem(''); if (e.target.checked) { setSpellDamageExpr(''); setTactics({ ...NO_TACTICS }); setSlayerDamage(0) } }} />{t('Questo Tiro Incantesimo è Terrorizzare')}</label>
        {terrorMode && <>
          <label className="field">{t('Bersaglio di Terrorizzare')}<select aria-label={t('Bersaglio di Terrorizzare')} disabled={!terrorSelected} value={terrorTargetId} onChange={(e) => { setTerrorTargetId(e.target.value); setTerrorNear(false); setRollProblem(''); const enemy = combat?.adversaries.find((a) => a.id === e.target.value); setDifficulty(enemy ? effectiveDifficulty(enemy) : '') }}><option value="">{t('Scegli…')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
          <label><input type="checkbox" disabled={!terrorSelected} checked={terrorNear} onChange={(e) => { setTerrorNear(e.target.checked); setRollProblem('') }} />{t('Confermo che il bersaglio di Terrorizzare sia entro Ravvicinata')}</label>
          <small>{t('Il d4 Stress si risolve dopo il successo. Questo incantesimo non infligge danni ordinari.')}</small>
        </>}
      </div>}
      <button className="primary" onClick={roll} disabled={!canAfford || (tableDice && !tableReady)}>
        {tableDice ? t('Registra il tiro') : t('Tira i Dadi della Dualità')} {hopeCost > 0 ? t('(−{hopeCost} Speranza)', { hopeCost }) : ''}
      </button>
      {!canAfford && <small role="alert">{sightProblem ?? cannonProblem ?? voiceProblem ?? terrorProblem ?? expPlan.problem ?? (pc && pc.stressMax - pc.stressMarked < expPlan.stress ? t('Stress insufficiente per le Esperienze scelte.') : t('Speranza insufficiente per le Esperienze e i privilegi scelti.'))}</small>}
      {rollProblem && <small role="alert">{rollProblem}</small>}

      </fieldset>
      {inline && result && rollProblem && <p role="alert">{rollProblem}</p>}
      {inline && result && <p className="table-action-summary">{pc?.name} · {rolledAttack?.name ?? (reaction ? t('Reazione') : t('Tiro di azione'))} · {combat?.adversaries.find((enemy) => enemy.id === rolledAttack?.targetId)?.label ?? t('Tiro libero · nessun bersaglio')}</p>}
      {result && (
        <fieldset ref={resultRef} tabIndex={-1} className="table-preparation">
          {fightEuphoria && <small>{t('Ebrezza della Lotta: {hope} Speranza guadagnata e {stress} Stress rimosso; +1 Competenza solo per i danni di questo attacco.', { hope: fightEuphoria.hope, stress: fightEuphoria.stress })}</small>}
          <DualityDice result={result} />
          {pc && resultApplied && <MysteryReward pc={pc} roll={result} rollId={resultId} stamp={resultStamp} />}
          {correction && <Suspense fallback={null}><HfFailureCorrection context={correction} blockedReason={correctionBlocked} onResolved={(roll) => { if (acceptCorrectedRoll(roll)) setHfFailure(null) }} /></Suspense>}
          {correction && <Suspense fallback={null}><CoreMasteryArcanaCorrection context={correction} blockedReason={correctionBlocked} onResolved={(roll) => { if (acceptCorrectedRoll(roll)) setHfFailure(null) }} /></Suspense>}
          {pc && resultApplied && resultOrigin?.voice && resultOrigin.voice.actorId === pc.id && result.success !== false && !voiceCommitted && activeDomainMechanic({ domainCards: pc.domainCards.filter((d) => d.id === resultOrigin.voice!.cardId) }, 'dread-voice-of-terror') && <><button className="small" disabled={result.success === undefined && !!tickedIds.length} onClick={() => setVoiceOpen(true)}>{t('Voce del Terrore · risolvi effetto…')}</button>{result.success === undefined && !!tickedIds.length && <small>{t('Il conto di questo tiro è già avanzato. Conferma il successo di Voce del Terrore prima dei conti; per questo tiro verifica l’esito al tavolo.')}</small>}</>}
          {pc && resultOrigin?.voice && voiceOpen && resultStamp !== null && <Suspense fallback={<p role="status">{t('Apro Voce del Terrore…')}</p>}><DreadVoiceDialog context={{ ...resultOrigin.voice, id: resultId, reaction: resultOrigin.reaction, roll: result }} rollStamp={resultStamp} courageGain={courageClaimed ? courageGain : 0} onResolved={acceptCorrectedRoll} onClose={() => setVoiceOpen(false)} /></Suspense>}
          {voiceCommitted && <small>{t('Voce del Terrore già risolta: il GM decide quando termina la causa temporanea di Trattenuto.')}</small>}
          {pc && resultApplied && resultOrigin?.terror && resultOrigin.terror.actorId === pc.id && result.success !== false && !terrorCommitted && activeDomainMechanic({ domainCards: pc.domainCards.filter((d) => d.id === resultOrigin.terror!.cardId) }, 'dread-terrify') && <><button className="small" disabled={result.success === undefined && !!tickedIds.length} onClick={() => setTerrorOpen(true)}>{t('Terrorizzare · risolvi effetto…')}</button>{result.success === undefined && !!tickedIds.length && <small>{t('Il conto di questo tiro è già avanzato. Conferma il successo di Terrorizzare prima dei conti; per questo tiro verifica l’esito al tavolo.')}</small>}</>}
          {pc && resultOrigin?.terror && terrorOpen && resultStamp !== null && <Suspense fallback={<p role="status">{t('Apro Terrorizzare…')}</p>}><DreadControlSpellDialog kind="terror" context={{ ...resultOrigin.terror, id: resultId, reaction: resultOrigin.reaction, roll: result }} rollStamp={resultStamp} courageGain={courageClaimed ? courageGain : 0} onResolved={acceptCorrectedRoll} onClose={() => setTerrorOpen(false)} /></Suspense>}
          {terrorCommitted && <small>{t('Terrorizzare già risolto: il GM gestisce lo spostamento scelto e la durata dell’eventuale causa temporanea di Vulnerabile.')}</small>}
          {pc && resultApplied && resultOrigin && !resultOrigin.reaction && rolledAttack?.pcId === pc.id && rolledAttack.trueStrike && !damage && result.success !== true && !result.crit && canTrueStrike(pc) && !trueStrikeSpent(pc) && <div className="callout stack tight">
            <b>{t('Colpo Preciso · 1 Speranza · una volta per riposo lungo')}</b>
            <small>{t('Trasforma questo attacco fallito in un successo. Conserva dadi, totale e Speranza/Paura già applicate; non concede un nuovo tiro o premio.')}{courageClaimed && courageGain > 0 ? t(' Revoca anche la Speranza ottenuta dal fallimento con Coraggio.') : ''}</small>
            <label><input type="checkbox" checked={trueStrikeConfirmed} onChange={(e) => setTrueStrikeConfirmed(e.target.checked)} />{t('Confermo che questo attacco è fallito e Colpo Preciso non sia già stato usato')}</label>
            {!!tickedIds.length && <small>{t('Il conto di questo tiro è già avanzato. Risolvi Colpo Preciso prima dei conti; per questo tiro verifica l’esito al tavolo.')}</small>}
            {burdenCommitted && <small>{t('Fardello già risolto: l’esito del fallimento è stato confermato come definitivo.')}</small>}
            <button className="small" disabled={!trueStrikeConfirmed || !!tickedIds.length || burdenCommitted || surroundedCommitted} onClick={applyTrueStrike}>{t('Colpo Preciso: spendi 1 Speranza e conferma il successo')}</button>
          </div>}
          {pc && resultApplied && resultOrigin && !resultOrigin.reaction && canHumiliate(pc) && result.withHope && result.success !== false && !humiliateUsed(pc, resultId) && <button className="small" disabled={hfOf(pc).favor < 1 || !combat?.adversaries.some((a) => !a.defeated)} onClick={() => setHumiliateOpen(true)}>{t('Umilia i Miei Nemici…')}</button>}
          {pc && humiliateOpen && resultOrigin && resultStamp !== null && <Suspense fallback={<p role="status">{t('Apro la capacità…')}</p>}><HumiliateDialog context={{ id: resultId, actorId: pc.id, combatId: resultOrigin.combatId, reaction: resultOrigin.reaction, roll: result }} rollStamp={resultStamp} onClose={() => setHumiliateOpen(false)} /></Suspense>}
          {pc && resultApplied && !result.withHope && !result.crit && activeDomainMechanic(pc, 'dread-unnatural-flesh') && !dreadRecoveryUsed(pc, resultId) && <button className="small" disabled={pc.hope < 2 || pc.armorMarked < 1} onClick={() => setDreadArmorOpen(true)}>{t('Carni Innaturali · recupera Armatura…')}</button>}
          {pc && dreadArmorOpen && resultStamp !== null && <Suspense fallback={<p role="status">{t('Apro il recupero…')}</p>}><DreadArmorRecoveryDialog context={{ id: resultId, actorId: pc.id, roll: result }} rollStamp={resultStamp} onClose={() => setDreadArmorOpen(false)} /></Suspense>}
          {pc && resultApplied && subclassOf(pc, 'warrior') === 'Chiamata del Coraggio' && !result.withHope && result.success !== true && !courageClaimed && <button className="small" onClick={() => {
            if (useStore.getState().lastRoll?.ts !== resultStamp) return setRollProblem(t('Questo non è più l’ultimo tiro: verifica al tavolo.'))
            const before = useStore.getState().pcs.find((p) => p.id === pc.id)?.hope ?? 0
            markPc(pc.id, 'hope', 1, t('Coraggio: fallimento finale con Paura confermato'))
            setCourageGain((useStore.getState().pcs.find((p) => p.id === pc.id)?.hope ?? before) - before)
            setCourageClaimed(true)
          }}>{result.success === undefined ? t('Conferma fallimento con Paura: Coraggio +1 Speranza') : t('Coraggio: conferma fallimento finale (+1 Speranza)')}</button>}
          {pc && !ordinaryDamageCommitted && !burdenCommitted && !voiceCommitted && !terrorCommitted && !surroundedCommitted && <PrayerToRoll targetId={pc.id} onValue={(value) => rectifyRoll(value, t('Preghiera'))} />}
          {pc && resultApplied && !reaction && !damage && !burdenCommitted && !voiceCommitted && !terrorCommitted && <AfterRollBenefits key={resultId} pc={pc} magic={primalMagic} primalUsed={rollBenefits.some((k) => k.startsWith('primal-')) || !!moment?.used.some((k) => k.startsWith('primal-'))} onUse={applyAfterRollBenefit} />}
          {pc && lastCommand?.applied && result.success === undefined && result.withHope && !result.crit && pc.classState?.companionSuccessId !== lastCommand.id && <button className="small" onClick={() => {
            if (useStore.getState().lastRoll?.ts !== resultStamp) return setRollProblem(t('Questo non è più l’ultimo tiro: verifica il risultato al tavolo.'))
            const registered = useStore.getState().actPcClass(pc.id, { kind: 'companionSuccess', rollId: lastCommand.id })
            if (registered.problem) setRollProblem(registered.problem)
          }}>{t('Conferma che il comando è riuscito con Speranza')}</button>}
          {rolledAttack?.surrounded && rolledAttack.pcId === pc?.id && <p role="status">{t('Circondato: {join}', { join: rolledAttack.surrounded.targets.map((a) => `${a.label} ${result.crit || result.total >= a.difficulty ? 'colpito' : 'mancato'}`).join('; ') })}.</p>}
          {rolledAttack && rolledAttack.pcId === pc?.id && (result.success !== false || surroundedHit) && (
            <div className="stack tight">
              {result.success === undefined && <label><input type="checkbox" checked={hitConfirmed} onChange={(e) => setHitConfirmed(e.target.checked)} />{t('Confermo che l’attacco senza Difficoltà ha colpito')}</label>}
              {rolledAttack.warDice > 0 && !result.withHope && (result.success || hitConfirmed) && <small>{t('Affronta la Tua Paura: +{warDice}d10 magici al danno di questo attacco.', { warDice: rolledAttack.warDice })}</small>}
              {!damage && !!rallyDice.length && <label className="field">{t('A Raccolta per i danni')}<select value={damageRallyId} onChange={(e) => setDamageRallyId(e.target.value)}><option value="">{t('Nessuno')}</option>{rallyDice.map((d) => <option key={d.id} value={d.id}>{t('Dado d{sides}', { sides: d.sides })}</option>)}</select></label>}
              {pc && !damage && slayerPool(pc) > 0 && <label className="field">{t('Dadi Sterminatore per danni')}<input aria-label={t('Dadi Sterminatore per danni')} type="number" min={0} max={slayerPool(pc)} value={slayerDamage} onChange={(e) => setSlayerDamage(Number(e.target.value))} /></label>}
              {pc && !damage && isSlayer(pc) && slayerDamage > 0 && <label><input type="checkbox" checked={rerollDamageOnes} onChange={(e) => setRerollDamageOnes(e.target.checked)} />{t('Rilancia gli 1 dei d6 aggiunti (richiede Specializzazione, 1/riposo lungo)')}</label>}
              {pc && !damage && subclassOf(pc, 'ranger') === 'Apripista' && <label><input type="checkbox" checked={ruthlessDamage} onChange={(e) => setRuthlessDamage(e.target.checked)} />{t('Predatore Spietato: 1 Stress, +1 Competenza per questo danno')}</label>}
              <button
                disabled={inline && ordinaryDamageCommitted || cruelCommitted || surroundedCommitted || !!moment?.used.length || (result.success === undefined && !result.crit && !hitConfirmed)}
                onClick={rollAttackDamage}
              >
                {manualDamage === '' ? t('Tira danni {damage}', { damage: rolledAttack.damage }) : t('Registra danni {amount}', { amount: manualDamage })}
                {rolledAttack.oil ? t(' +1d8 magico (Olio)') : ''}
                {result.crit ? t(' (critico: massimo + tiro)') : ''}
              </button>
              {!!rolledAttack.umbraScars && <small>{t('La Forza dell’Odio: +{umbraScars} dalle Cicatrici già incluso. I rilanci conservano questo bonus fisso; non aggiungerlo di nuovo quando applichi il totale.', { umbraScars: rolledAttack.umbraScars })}</small>}
              {pc && isUnstoppable(pc) && damage && <button className="small" disabled={pc.classState?.unstoppable?.lastHitId === rolledAttack.id} onClick={() => {
                const result = useStore.getState().actPcClass(pc.id, { kind: 'advanceUnstoppable', hitId: rolledAttack.id })
                if (result.problem) setRollProblem(result.problem)
              }}>{t('Questo tiro danni ha inflitto PF (+1 Inarrestabile)')}</button>}
              {pc && result.success !== false && resultApplied && damage && rolledAttack.targetId && (focusTarget(pc, combat)?.id === rolledAttack.targetId || hasClass(pc, 'ranger')) && <div className="stack tight">
                <label><input type="checkbox" checked={severeDamage} onChange={(e) => setSevereDamage(e.target.checked)} />{t('Il danno è Grave (solo per Predatore Spietato)')}</label>
                <button className="small" disabled={pc.classState?.focusDamageId === rolledAttack.id} onClick={() => {
                  const result = useStore.getState().actPcClass(pc.id, { kind: 'focusHit', targetId: rolledAttack.targetId, hitId: rolledAttack.id, severe: severeDamage })
                  if (result.problem) setRollProblem(result.problem)
                }}>{t('Conferma danno al bersaglio → Stress da Focus / Predatore')}</button>
              </div>}
              {inline && !damage && <label>{t('Danno totale già tirato al tavolo')}<input aria-label={t('Danno totale già tirato al tavolo')} type="number" min={0} value={manualDamage} onChange={(event) => setManualDamage(event.target.value === '' ? '' : Number(event.target.value))} /><small>{t('Inserisci il totale completo, inclusi critico e bonus confermati. Nessun dado aggiuntivo viene lanciato.')}</small></label>}
              {damage && <DamageTotal damage={damage} type={rolledAttack.type} />}
              {inline && damage && resultApplied && result.success !== false && (result.success !== undefined || result.crit || hitConfirmed) && rolledAttack.targetId && resultOrigin?.combatId && <EnemyDamageResolution key={`${rolledAttack.id}:${damage.total}`} context={{ eventId: rolledAttack.id, actorId: rolledAttack.pcId, targetId: rolledAttack.targetId, amount: damage.total, damageType: rolledAttack.type, melee: rolledAttack.meleeWeapon, campaignId: originCampaignId, combatId: resultOrigin.combatId }} blocked={cruelCommitted || !!rolledAttack.surrounded || !!rolledAttack.oil || !!rolledAttack.warAdded} />}
              {damage && rolledAttack.warAdded && <small>{t('Componente magica dei d10 della Guerra:')}{' '}{damage.rolls.slice(rolledAttack.warOffset ?? 0, (rolledAttack.warOffset ?? 0) + rolledAttack.warDice).reduce((a, b) => a + b, 0)}{t('. Il resto conserva il tipo di danno dell’attacco; non convertire tutto in fisico.')}</small>}
              {moment?.used.includes('assassin-first-strike') && <small>{t('Primo Colpo: totale raddoppiato; dadi mostrati originali. Combinazione di Colpi esclusa dal raddoppio. Se il danno è misto, raddoppia separatamente ciascuna componente prima delle resistenze.')}</small>}
              {rolledAttack.oilDamage && <small>{t('Olio di Melma Verde: {total} danni magici già inclusi nel totale, compreso il massimo del d8 sul critico. Corroso: −2 a entrambe le soglie finché il GM termina la condizione temporanea.', { total: rolledAttack.oilDamage.total })}</small>}
              {momentContext?.mixed && <p role="status">{t('Danni misti: somma le componenti prima delle soglie, con una sola risoluzione dei PF. Resistenza o immunità si applicano solo se coprono entrambi i tipi. Nessun danno automatico ai bersagli ulteriori.')}</p>}
              {pc && !rolledAttack.surrounded && resultApplied && resultOrigin && damage && activeDomainMechanic(pc, 'dread-cruel-strike') && <button className="small" disabled={pc.hope < 1 || fear < 1 || !combat || combat.id !== resultOrigin.combatId || !combat.adversaries.some((a) => !dreadStrikeUsed(pc, rolledAttack.id, a.id))} onClick={() => setCruelOpen(rolledAttack.id)}>{t('Colpo Crudele…')}</button>}
              {pc && damage && resultOrigin && cruelOpen === rolledAttack.id && resultStamp !== null && <Suspense fallback={<p role="status">{t('Apro la conseguenza…')}</p>}><DreadStrikeDialog context={{ id: rolledAttack.id, actorId: pc.id, combatId: resultOrigin.combatId, initialTargetId: rolledAttack.targetId || undefined, damage: damage.total, roll: result }} rollStamp={resultStamp} onClose={() => setCruelOpen('')} /></Suspense>}
              {cruelCommitted && <small className="muted">{t('PF confermati con Colpo Crudele: il danno non è più rilanciabile né modificabile. Puoi confermare altri bersagli dello stesso attacco senza riapplicarlo.')}</small>}
              {pc && momentContext && resultApplied && !reaction && !rolledAttack.surrounded && availableAttackMoments(pc, momentContext, pcs).length > 0 && <button className="small" onClick={() => setMomentOpen(true)}>{t('Capacità sul danno già tirato…')}</button>}
              {rolledAttack.surrounded && <div className="stack tight">
                <small>{t('Altre capacità sul colpo condiviso si risolvono al tavolo.')}</small>
                {rolledAttack.surroundedAssisted || momentContext?.mixed ? <p role="status">{t('Danni misti o bonus del singolo bersaglio: risolvi i danni di Circondato al tavolo.')}</p> : damage && resultApplied && <button className="small" disabled={surroundedCommitted} onClick={() => setSurroundedOpen(true)}>{surroundedCommitted ? t('Circondato applicato') : t('Circondato · applica danni aggiuntivi…')}</button>}
                {surroundedOpen && damage && <SurroundedDamageDialog plan={rolledAttack.surrounded} roll={result} amount={damage.total} onClose={() => setSurroundedOpen(false)} onUse={(resistances, stamp) => {
                  const state = useStore.getState(), changed = rollCommandProblem(stamp)
                  if (changed) return changed
                  if (!resultApplied || state.lastRoll?.ts !== resultStamp || pc?.id !== rolledAttack.surrounded!.ownerId || !pcsInPlay(state.pcs, state.campaign).some((p) => p.id === pc.id)) return t('Questo non è più l’attacco corrente di Circondato.')
                  if (rolledAttack.surroundedAssisted || momentContext?.mixed) return t('Risolvi questi danni contestuali al tavolo.')
                  const resolved = resolveSurroundedDamage(state.combat, rolledAttack.surrounded!, rolledAttack.id, result, damage.total, resistances, true, state.settings.massiveDamage)
                  if (!resolved.combat || !resolved.note) return resolved.problem ?? t('Circondato non disponibile.')
                  useStore.setState({ combat: resolved.combat, log: [{ id: uid('log'), ts: Date.now(), kind: 'note' as const, text: resolved.note }, ...state.log].slice(0, LOG_LIMIT) })
                  notifyUndoable(resolved.note)
                  return null
                }} />}
              </div>}
              {moment?.used.length ? <small className="muted">{t('Modificatori di classe confermati: per un nuovo danno registra un nuovo attacco. Le conseguenze già applicate non vengono ritirate.')}</small> : null}
              {moment?.notes?.map((note, i) => <small key={i}>{note}</small>)}
              {moment?.reaction && <strong>{t('Reazione dell’avversario a questo incantesimo: Difficoltà {difficulty} · da risolvere con il GM', { difficulty: moment.reaction.difficulty })}</strong>}
              {momentOpen && pc && momentContext && <AttackMomentDialog pc={pc} combat={combat} context={momentContext} onUse={applyMoment} onClose={() => setMomentOpen(false)} />}
              {weapon?.feature && <small className="muted">{weapon.feature}</small>}
            </div>
          )}
          {pc && demigod && resultApplied && resultOrigin?.actorId === pc.id && resultOrigin.demigod && !result.crit && result.success !== true && <div className="callout stack tight">
            <b>{t('Fardello della Divinità')}</b>
            {burdenCommitted ? <small>{t('Conseguenza già risolta per questo tiro. Non aggiungere un altro Stress o Paura.')}</small> : <>
              <small>{t('Dopo il fallimento definitivo, scegli uno Stress oppure una Paura per il GM. Vale anche nelle reazioni; risolvi prima eventuali rettifiche dell’esito.')}</small>
              {pc.stressMarked === pc.stressMax && <small>{t('Stress pieno: scegliere Stress segna 1 PF.')}</small>}
              <label><input type="checkbox" checked={burdenConfirmed} onChange={(e) => setBurdenConfirmed(e.target.checked)} />{t('Confermo il fallimento definitivo e che il Fardello non sia già stato risolto')}</label>
              <div className="row tight"><button className="small" disabled={!burdenConfirmed} onClick={() => applyBurden('stress')}>{t('Fardello: segna 1 Stress')}</button><button className="small fear" disabled={!burdenConfirmed} onClick={() => applyBurden('fear')}>{t('Fardello: il GM guadagna 1 Paura')}</button></div>
            </>}
          </div>}
          {pc && hf && warlock && result.success && result.withHope && applyResources && !reaction && (
            <button
              className="small"
              disabled={favorTaken}
              onClick={() => {
                markPc(pc.id, 'hope', -1, t('prende Favore invece di Speranza'))
                updatePcHf(pc.id, { favor: hfOf(useStore.getState().pcs.find((p) => p.id === pc.id) ?? pc).favor + 1 })
                setFavorTaken(true)
              }}
            >
              {favorTaken ? t('Favore preso') : t('Favore invece di Speranza')}
            </button>
          )}
          {result.outcome && !reaction && <OutcomeGuide outcome={result.outcome} withHope={result.withHope} />}
          {result.outcome && <OutcomeCountdowns outcome={result.outcome} ticked={tickedIds} onTicked={(id) => setTickedIds([...tickedIds, id])} />}
        </fieldset>
      )}
    </div>
  )
}
