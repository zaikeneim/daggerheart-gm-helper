import { cursedActionProblem } from './pcAction.ts'
import { armorAllowsReduction, armorProperty, impenetrableAvailable, painfulStress, reinforcedActive, spendImpenetrable, wardedReduction } from './armorProperties.ts'
import type { Campaign, Combat, PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage, isUnstoppable, selectedPrayerValue, type PrayerSelection } from './classState.ts'
import { classAction, classUses } from './classActions.ts'
import { companionStressMax, companionTakesHit, isBeastbound, upgradeCount } from './companion.ts'
import { applyResistance, resolveDamage, SEVERITY_HP, SEVERITY_LABEL, type DamageResult, type Resistance, type Severity } from './damage.ts'
import { applyPcEvent, spendPcCosts } from './effects.ts'
import { pcStats } from './equipment.ts'
import { effectiveThresholds, hfOf, hopeFearStage, howlingRampage, isMartialArtist } from './hopeFear.ts'
import { reconcileElementAuras } from './corePowers.ts'
import { moveTo } from './stage.ts'
import { hasAncestryFeature } from './heritage.ts'
import { classFlight } from './classBenefits.ts'
import { tierOfLevel } from './constants.ts'
import { hfUseAvailable, spendHfCosts, spendHfUse, type HfCosts } from './hopeFearCosts.ts'
import { hfPoolPatch, hfPoolValue } from './hopeFearPools.ts'
import { chainedHpReduction } from './dreadChains.ts'
import { prepareEyeForEye, type EyeForEyeResponse } from './eyeForEye.ts'
import { notOverYetProblem, type NotOverYetChoice } from './notOverYet.ts'
import { prepareUmbraScarDamage } from './umbraScars.ts'
import { hopeMax } from '../store/core.ts'
import { dreadPhysicalImmune, spendDreadArmy } from './dreadStates.ts'
import { clearDreadJoltOnHpLoss, dreadSpellOnHpLoss } from './dreadSpells.ts'
import { commitDreadWithering, type DreadWitheringReceipt } from './dreadAttack.ts'
import { beastShellActive, hasBeastFeature } from './beastformFeatures.ts'
import { fireproof } from './hfHeritage.ts'
import { t } from '../i18n/i18n.ts'

export const LOYAL_FRIEND = 'core:loyal-friend'
const alive = (p: PC) => !p.dead && !p.unconscious && p.hpMarked < p.hpMax
const valor = (p: PC) => subclassOf(p, 'guardian') === 'Valoroso'
const element = (p: PC, name: string) => subclassOf(p, 'druid') === 'Custode degli Elementi' && p.classState?.channel?.element === name
export function loyalFriendAvailable(pc: PC): boolean {
  return alive(pc) && isBeastbound(pc) && classStage(pc, 'ranger') === 'mastery' && !!pc.companion && !pc.companion.away && classUses(pc, LOYAL_FRIEND) > 0
}
export function spendLoyalFriend(pc: PC): PC {
  const old = pc.resources?.find((r) => r.id === LOYAL_FRIEND)
  return { ...pc, resources: [...(pc.resources ?? []).filter((r) => r.id !== LOYAL_FRIEND), { id: LOYAL_FRIEND, name: t('Amico Fedele'), source: 'Ferale', max: 1, current: (old?.current ?? 1) - 1, refresh: 'longRest' }] }
}

export interface DamageProtection {
  unyieldingDice?: number[]
  dreadArmyCount?: number
  dreadArmyDice?: number[]
  confirmed?: boolean
  redirectId?: string
  iron?: boolean
  allyArmorId?: string
  seraphId?: string
  renewalId?: string
  airId?: string
  airValue?: number
  earth?: boolean
  earthValues?: number[]
  fire?: boolean
  fireValue?: number
  fireResistance?: Resistance
  waterZone?: string
  loyal?: boolean
  companionArmor?: boolean
  hfArmor?: 'aether' | 'focus'
  moonNew?: boolean
  infinite?: 'half' | 'ignore'
  talismanIds?: string[]
  talismanBeforeEarth?: boolean
  eyeForEye?: boolean
  notOverYet?: NotOverYetChoice
  /** Impenetrabile: 1 Stress invece dell'ultimo PF, una volta per riposo breve */
  impenetrable?: boolean
}
export interface IncomingDamageRequest {
  id: string; pcId: string; amount: number; damageType: 'phy' | 'mag'; resistance: Resistance
  useArmor: boolean; direct: boolean; massiveRule?: boolean; hpReduction?: number
  attackHit?: boolean; enemyId?: string; melee?: boolean; prayer?: PrayerSelection | null; wolf?: boolean
  /** Folgore già conteggiata nell'importo: il colpo consuma solo queste fonti. */
  dreadWithering?: DreadWitheringReceipt
  protection?: DamageProtection
  /** Danno da fiamme naturali o magiche confermato: Ignifugo lo annulla. */
  flame?: boolean
}
export interface DamageProtectionOptions {
  redirect: PC[]; allyArmor: PC[]; seraph: PC[]; renewal: PC[]; air: PC[]
  iron: boolean; earth: boolean; fire: boolean; water: boolean; loyal: boolean
  aetherArmor: boolean; stableArmor: boolean; moonNew: boolean; infiniteHalf: boolean; infiniteIgnore: boolean
  talismans: PC[]
  impenetrable: boolean
}
export function damageProtectionOptions(pcs: PC[], pc: PC): DamageProtectionOptions {
  const allies = pcs.filter((p) => p.id !== pc.id && alive(p))
  return {
    redirect: allies.filter((p) => valor(p) && classStage(p, 'guardian') === 'mastery'),
    allyArmor: allies.filter((p) => valor(p) && classStage(p, 'guardian') !== 'foundation'),
    seraph: allies.filter((p) => p.classId === 'seraph'),
    renewal: allies.filter((p) => subclassOf(p, 'druid') === 'Custode del Rinnovamento' && classStage(p, 'druid') === 'mastery' && !!p.beastform),
    air: pcs.filter((p) => alive(p) && element(p, 'air') && p.classState?.channel?.aura && classStage(p, 'druid') !== 'foundation'),
    iron: valor(pc), earth: element(pc, 'earth') && classStage(pc, 'druid') === 'mastery',
    fire: element(pc, 'fire'), water: element(pc, 'water') && !!pc.classState?.channel?.aura && classStage(pc, 'druid') !== 'foundation',
    loyal: loyalFriendAvailable(pc),
    aetherArmor: alive(pc) && hasAncestryFeature(pc, 'Aetheris', 1) && classFlight(pc),
    stableArmor: alive(pc) && isMartialArtist(pc) && tierOfLevel(pc.level) >= 3 && hfOf(pc).activeStance === 'stable' && hfOf(pc).stances.includes('stable'),
    moonNew: alive(pc) && subclassOf(pc, 'witch') === 'Strega Lunare' && hopeFearStage(pc, 'witch') === 'mastery' && hfOf(pc).lunarPhase === 1,
    infiniteHalf: alive(pc) && subclassOf(pc, 'warlock') === "Patto dell'Infinito" && hopeFearStage(pc, 'warlock') !== 'foundation',
    infiniteIgnore: alive(pc) && subclassOf(pc, 'warlock') === "Patto dell'Infinito" && hopeFearStage(pc, 'warlock') === 'mastery',
    talismans: pcs.filter((owner) => subclassOf(owner, 'witch') === 'Strega Liminale' && owner.hf?.talismanBearerId === pc.id && hfPoolValue(owner, 'talisman') > 0),
    impenetrable: alive(pc) && impenetrableAvailable(pc),
  }
}
export interface IncomingDamagePlan {
  pcs: PC[]; target: PC; original: PC; result: DamageResult; hp: number; hpBeforeEarth: number
  armor: number; notes: string[]; request: IncomingDamageRequest
  eyeForEye?: EyeForEyeResponse
}

/** Anteprima senza RNG o scritture. Tutti i costi composti sono verificati insieme. */
export function planIncomingDamage(pcs: PC[], combat: Combat | null, request: IncomingDamageRequest, strict = false): { plan?: IncomingDamagePlan; problem?: string } {
  const fail = (problem: string) => ({ problem })
  if (request.dreadWithering !== undefined && (!combat || request.attackHit !== true || !combat.adversaries.some((a) => a.id === request.enemyId) || !request.dreadWithering || request.dreadWithering.enemyId !== request.enemyId || typeof request.dreadWithering.attackId !== 'string' || !request.dreadWithering.attackId.trim() || request.dreadWithering.attackId.length > 240 || !Array.isArray(request.dreadWithering.effectIds) || request.dreadWithering.effectIds.some((id) => typeof id !== 'string' || !id.startsWith('dread:withering:')))) return fail(t('Fonte e ricevuta di Folgore Avvizzente non valide per questo colpo.'))
  if (request.dreadWithering?.otherSources !== undefined && (!Array.isArray(request.dreadWithering.otherSources) || request.dreadWithering.otherSources.some((s) => !s || !combat?.adversaries.some((a) => a.id === s.enemyId) || !Array.isArray(s.effectIds) || s.effectIds.some((id) => typeof id !== 'string' || !id.startsWith('dread:withering:'))))) return fail(t('Fonti di Folgore Avvizzente non valide per l’attacco in Massa.'))
  const original = pcs.find((p) => p.id === request.pcId), p = request.protection ?? {}
  if (!original || original.dead || !request.id || !Number.isSafeInteger(request.amount) || request.amount < 0 || !Number.isSafeInteger(request.hpReduction ?? 0) || (request.hpReduction ?? 0) < 0 || !['phy', 'mag'].includes(request.damageType) || !['none', 'resistant', 'immune'].includes(request.resistance)) return fail(t('Personaggio o danno non valido.'))
  if (Object.values(p).some((v) => v !== false && v !== undefined && v !== '' && (!Array.isArray(v) || v.length)) && !p.confirmed) return fail(t('Conferma portate e presupposti narrativi delle protezioni.'))
  let target = original
  const beforeOptions = damageProtectionOptions(pcs, original)
  if (p.redirectId) {
    const protector = beforeOptions.redirect.find((q) => q.id === p.redirectId)
    if (!protector || original.hpMax - original.hpMarked > 2 || request.amount <= 0) return fail(t('Protettore Fedele richiede un alleato Ravvicinato con al massimo 2 PF liberi prima del danno.'))
    target = protector
    if (p.loyal) return fail(t('Non combinare due trasferimenti dello stesso attacco.'))
  }
  const opts = damageProtectionOptions(pcs, target)
  const resistance = request.flame === true && fireproof(target) ? 'immune' : request.damageType === 'phy' && dreadPhysicalImmune(target) ? 'immune' : request.damageType === 'phy' && hasBeastFeature(target, 'shell') && request.resistance !== 'immune' ? 'resistant' : request.resistance
  const talismanIds = p.talismanIds ?? []
  if (!Array.isArray(talismanIds) || new Set(talismanIds).size !== talismanIds.length || talismanIds.some((id) => !opts.talismans.some((owner) => owner.id === id))) return fail(t('Talismano non disponibile, duplicato o con portatore diverso dal destinatario effettivo.'))
  const costs = new Map<string, HfCosts>(), notes: string[] = []
  const armyCount = p.dreadArmyCount ?? 0
  if (!Number.isSafeInteger(armyCount) || armyCount < 0) return fail(t('Quantità di gettoni Armata non valida.'))
  const add = (id: string, cost: HfCosts) => {
    const old = costs.get(id) ?? {}
    costs.set(id, { hope: (old.hope ?? 0) + (cost.hope ?? 0), stress: (old.stress ?? 0) + (cost.stress ?? 0), armor: (old.armor ?? 0) + (cost.armor ?? 0), focus: (old.focus ?? 0) + (cost.focus ?? 0), favor: (old.favor ?? 0) + (cost.favor ?? 0) })
  }
  if (p.moonNew) { if (!opts.moonNew) return fail(t('Luna Nuova richiede la Maestria e la fase 1.')); add(target.id, { hope: 1 }) }
  if (p.infinite) {
    if (!['half', 'ignore'].includes(p.infinite) || !(p.infinite === 'half' ? opts.infiniteHalf : opts.infiniteIgnore) || !hfUseAvailable(target, `infinite-${p.infinite}`)) return fail(t('Protezione dell’Infinito non disponibile per stadio o ricarica.'))
    add(target.id, { favor: 1 })
  }
  if (p.hfArmor) {
    if (!['aether', 'focus'].includes(p.hfArmor) || (p.hfArmor === 'aether' ? !opts.aetherArmor || !hfUseAvailable(target, 'aether-armor') : !opts.stableArmor)) return fail(t('Alternativa all’Armatura non disponibile per origine, posa, volo o ricarica.'))
    add(target.id, p.hfArmor === 'aether' ? { hope: 1 } : { focus: 1 })
  }
  if (p.redirectId) { add(target.id, { stress: 1 }); notes.push(t('Protettore Fedele: {name} prende l\'intero danno al posto di {name2}, con le proprie soglie', { name: target.name, name2: original.name })) }
  for (const [id, eligible, name, cost] of [
    [p.allyArmorId, opts.allyArmor, t('Compagni d’Arme'), { armor: 1 }],
    [p.seraphId, opts.seraph, t('Proteggere la Vita'), { hope: 3 }],
    [p.renewalId, opts.renewal, t('Difensore'), { stress: 1 }],
  ] as const) if (id) {
    if (!eligible.some((q) => q.id === id)) return fail(t('{name}: proprietario, stadio o destinatario non disponibile.', { name }))
    add(id, cost); notes.push(`${eligible.find((q) => q.id === id)!.name}: ${name}`)
  }
  if (p.airId && (!opts.air.some((q) => q.id === p.airId) || !request.attackHit || request.melee)) return fail(t('Aura di Aria richiede un attacco non in Mischia e una fonte attiva entro distanza Ravvicinata.'))
  if (p.airId && (!Number.isInteger(p.airValue) || p.airValue! < 1 || p.airValue! > 8)) return fail(t('Inserisci il d8 di Aura di Aria prima di applicare.'))
  if (p.earth && !opts.earth) return fail(t('Dominio di Terra non è attivo per il destinatario.'))
  if (p.fire && (!opts.fire || !request.enemyId || !request.melee)) return fail(t('La risposta di Fuoco richiede l’attaccante in Mischia e l’elemento attivo.'))
  if (p.fire && (!Number.isInteger(p.fireValue) || p.fireValue! < 1 || p.fireValue! > 10 || !['none', 'resistant', 'immune'].includes(p.fireResistance ?? 'none'))) return fail(t('Inserisci un d10 valido e la resistenza ai danni magici della risposta di Fuoco.'))
  if ((p.fire || p.waterZone) && !combat?.adversaries.some((a) => a.id === request.enemyId)) return fail(t('L’attaccante non è più presente nello scontro.'))
  if (p.waterZone && (!opts.water || !combat?.stage?.zones.some((z) => z.id === p.waterZone))) return fail(t('Aura di Acqua richiede un elemento attivo e una zona valida; conferma lo spostamento entro Prossima dalla posizione attuale.'))
  if (p.waterZone) add(target.id, { stress: 1 })
  if (request.wolf) {
    if (target.id !== original.id || hfOf(target).transformation !== 'werewolf' || hfOf(target).wolfForm) return fail(t('Ingresso in Forma di Lupo non disponibile.'))
    add(target.id, { stress: 1 })
  }
  let next = pcs
  const prayer = request.prayer
  let prayerValue = 0
  if (prayer?.dieIds.length) {
    if (!request.amount) return fail(t('Inserisci prima i danni in arrivo.'))
    const result = classAction(pcs, prayer.ownerId, { kind: 'prayerSpend', dieIds: prayer.dieIds, targetId: target.id, purpose: 'damage' }, () => request.id)
    if (!result.pcs) return fail(result.problem ?? t('Preghiera non disponibile.'))
    prayerValue = selectedPrayerValue(pcs, prayer); next = result.pcs
    notes.push(t('Preghiera: −{prayerValue} danni', { prayerValue }))
  }
  // Il pagamento precede le statistiche; l'eventuale Furia non tira dadi nell'anteprima.
  for (const [id, cost] of costs) {
    const blocked = cursedActionProblem(pcs.find((pc) => pc.id === id)!)
    if (blocked) return fail(blocked)
    const owner = next.find((q) => q.id === id)!
    const payment = spendHfCosts(owner, cost, pcStats(owner).armorScore)
    if (!payment.pc) return fail(`${owner.name}: ${payment.problem}`)
    let paid = payment.pc
    const painful = painfulStress(owner, cost.armor ?? 0)
    if (painful) notes.push(t('{name}: armatura Dolorose, +{painful} Stress per la Casella Armatura', { name: owner.name, painful }))
    if (paid.stressMarked > owner.stressMarked && paid.stressMarked === paid.stressMax && paid.hf?.wolfForm) paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
    next = next.map((q) => q.id === id ? paid : q)
  }
  target = next.find((q) => q.id === target.id)!
  let armyReduction = 0
  if (armyCount) {
    if (!Array.isArray(p.dreadArmyDice) || p.dreadArmyDice.length !== armyCount) return fail(t('Inserisci {armyCount} risultati d8 di Armata prima di applicare il danno.', { armyCount }))
    const army = spendDreadArmy(next, next, target.id, { eventId: request.id, count: armyCount, mode: 'defense', confirmed: p.confirmed === true, dice: p.dreadArmyDice }, () => { throw new Error(t('I d8 di Armata devono essere già confermati.')) })
    if (!army.pcs) return fail(army.problem ?? t('Armata non disponibile.'))
    next = army.pcs; target = next.find((q) => q.id === target.id)!
    armyReduction = army.amount ?? 0
    if (army.note) notes.push(army.note)
  }
  if (p.infinite) target = spendHfUse(target, `infinite-${p.infinite}`, p.infinite === 'half' ? t('Protezione dell’Infinito · metà danno') : t('Protezione dell’Infinito · evita PF'), p.infinite === 'half' ? 'rest' : 'longRest')
  if (p.hfArmor === 'aether') target = spendHfUse(target, 'aether-armor', t('Ali Celestiali · Armatura'), 'scene')
  next = next.map((q) => q.id === target.id ? target : q)
  const ghost = hfOf(target).transformation === 'ghost', stats = pcStats(target)
  const defended = Math.max(0, request.amount - armyReduction)
  const raw = ghost && request.damageType === 'mag' ? defended * 2 : defended
  if (reinforcedActive(target, stats.armorScore)) notes.push(t('Rinforzato: soglie +2 finché non ripari una Casella Armatura'))
  const warded = raw > 0 ? wardedReduction(target, request.damageType, stats.armorScore) : 0
  if (warded) notes.push(t('Protetta: −{warded} danni magici (Punteggio di Armatura) prima delle soglie', { warded }))
  const amount = Math.max(0, (p.infinite === 'half' ? Math.ceil(raw / 2) : raw) - prayerValue - (p.airId ? p.airValue! : 0) - warded)
  const finalResistance = ghost && request.damageType === 'phy' && resistance !== 'immune' ? 'resistant' : resistance
  const shellReduction = request.damageType === 'phy' && beastShellActive(target) ? stats.armorScore : 0
  const shellAmount = shellReduction ? Math.max(0, applyResistance(amount, finalResistance) - shellReduction) : amount
  if (request.flame === true && fireproof(target)) notes.push(t('Ignifugo: immunità al danno da fiamme'))
  if (hasBeastFeature(target, 'shell') && request.damageType === 'phy') notes.push(t('Guscio Corazzato: resistenza fisica{shellReduction}', { shellReduction: shellReduction ? t(' e −{shellReduction} danni dopo la resistenza', { shellReduction }) : '' }))
  let result = resolveDamage({ amount: shellAmount, major: stats.major, severe: stats.severe, resistance: shellReduction ? 'none' : finalResistance, direct: request.direct, massiveRule: request.massiveRule, severityReduction: request.damageType === 'phy' && isUnstoppable(target) ? 1 : 0 })
  if (p.infinite === 'half') { if (result.effectiveDamage <= 0) return fail(t('Nessun danno effettivo da dimezzare.')); notes.push(t('Infinito: 1 Favore, danno dimezzato per eccesso prima di Preghiera, resistenze e soglie · 1/riposo')) }
  if (p.moonNew) {
    if (result.severity !== 'minor') return fail(t('Luna Nuova annulla soltanto un danno Minore, prima dell’Armatura.'))
    result = { ...result, effectiveDamage: 0, hp: 0, severity: 'none', severityBeforeArmor: 'none' }; notes.push(t('Luna Nuova: 1 Speranza, danno Minore annullato'))
  }
  let hp = result.hp, armor = 0, armorReduction = 0
  const armorStep = armorProperty(target.armor) === 'fortified' ? 2 : 1
  if (p.hfArmor) {
    if (!request.useArmor || request.direct || hp < 1) return fail(t('L’alternativa richiede la prima riduzione di Armatura su un danno non diretto ancora da ridurre.'))
    hp--; armorReduction++
    notes.push(p.hfArmor === 'aether' ? t('Ali Celestiali: 1 Speranza invece della prima Casella Armatura · 1/scena') : t('Posa Stabile: 1 Focus invece della prima Casella Armatura'))
  } else if (request.useArmor && !request.direct && hp > 0 && target.armorMarked < stats.armorScore && armorAllowsReduction(target.armor, request.damageType)) {
    const reduction = Math.min(hp, armorStep)
    hp -= reduction; armor++; armorReduction += reduction
    if (armorStep === 2) notes.push(t('Rinforzata: una Casella Armatura riduce la gravità di due soglie'))
  }
  if (p.iron) {
    if (!opts.iron || request.damageType !== 'phy' || request.direct || !armorReduction || hp < 1 || !armorAllowsReduction(target.armor, request.damageType)) return fail(t('Volontà di Ferro richiede danno fisico, una prima riduzione Armatura e gravità ancora da ridurre con le proprie caselle.'))
    const reduction = Math.min(hp, armorStep)
    hp -= reduction; armor++; armorReduction += reduction
    notes.push(t('Volontà di Ferro: seconda Casella Armatura'))
  }
  if (p.allyArmorId) {
    if (request.direct || hp < 1) return fail(t('Compagni d’Arme non riduce danno diretto o una gravità già azzerata.'))
    hp--
  }
  if (p.unyieldingDice !== undefined) {
    if (!hasBeastFeature(target, 'unyielding') || !armor || p.unyieldingDice.length !== armor || p.unyieldingDice.some((n) => !Number.isSafeInteger(n) || n < 1 || n > 6)) return fail(t('Inflessibile: inserisci un d6 valido per ogni Casella Armatura del destinatario usata in questa risoluzione.'))
    const saved = p.unyieldingDice.filter((n) => n >= 5).length
    armor -= saved
    notes.push(t('Inflessibile: {saved} Caselle Armatura non segnate; la riduzione di gravità resta', { saved }))
  }
  if (p.renewalId) { if (hp < 2) return fail(t('Difensore richiede almeno 2 PF da segnare dopo le riduzioni di gravità.')); hp-- }
  if (p.seraphId) { if (hp < 1) return fail(t('Salvezza richiede ancora PF da segnare.')); hp-- }
  hp = Math.max(0, hp - (request.hpReduction ?? 0))
  const source = request.enemyId ? combat?.adversaries.find((a) => a.id === request.enemyId) : undefined
  if (request.attackHit === true && source && chainedHpReduction(source) && hp > 0) {
    hp--
    notes.push(t('Incatenato: 1 PF in meno'))
  }
  if (p.infinite === 'ignore') { if (!hp) return fail(t('Nessun PF da evitare con la protezione dell’Infinito.')); hp = 0; notes.push(t('Infinito: 1 Favore per evitare tutti i PF, non il danno in sé · 1/lungo')) }
  const contactWard = hp > 0 && request.attackHit && !p.loyal && target.effects?.find((e) => e.id.startsWith('core:benefit:contact-ward:'))
  if (contactWard) {
    hp--; notes.push(t('Contatti Affidabili: −1 PF, beneficio consumato'))
    target = { ...target, effects: target.effects?.filter((e) => e.id !== contactWard.id) }
    next = next.map((q) => q.id === target.id ? target : q)
  }
  if (p.talismanBeforeEarth && talismanIds.length) {
    if (hp < talismanIds.length || p.loyal) return fail(t('Servono PF residui per ogni talismano prima di Dominio di Terra.'))
    hp -= talismanIds.length
  }
  const hpBeforeEarth = hp
  if (p.earth && p.earthValues?.length) {
    if (p.earthValues.length !== hp || p.earthValues.some((v) => !Number.isInteger(v) || v < 1 || v > 6)) return fail(t('Dominio di Terra: servono {hp} valori validi di d6, uno per PF da segnare.', { hp }))
    hp -= p.earthValues.filter((v) => v === 6).length
    notes.push(t('Dominio di Terra [{v}]: {hp} PF restanti', { v: p.earthValues.join(', '), hp }))
  } else if (strict && p.earth && hp > 0) return fail(t('Tira o inserisci i {hp} d6 di Dominio di Terra prima di confermare.', { hp }))
  if (talismanIds.length) {
    if (!p.talismanBeforeEarth) {
      if (hp < talismanIds.length || p.loyal) return fail(t('Servono PF residui per ogni talismano: non spendere gettoni su danni già evitati o trasferiti al compagno.'))
      hp -= talismanIds.length
    }
    for (const id of talismanIds) {
      const owner = next.find((q) => q.id === id)!
      const paid = { ...owner, hf: { ...owner.hf, ...hfPoolPatch(owner, 'talisman', hfPoolValue(owner, 'talisman') - 1) } }
      next = next.map((q) => q.id === id ? paid : q)
      if (target.id === id) target = paid
      notes.push(t('Una protezione evita 1 PF residuo; gravità del danno invariata'))
    }
  }
  if (p.impenetrable) {
    if (!opts.impenetrable || p.loyal) return fail(t('Impenetrabile richiede l’armatura indossata dal destinatario e non ancora usata dall’ultimo riposo.'))
    if (hp < 1 || target.hpMarked + hp < target.hpMax) return fail(t('Impenetrabile si usa solo quando questo danno ti farebbe segnare l’ultimo PF.'))
    const payment = spendPcCosts(target, { stress: 1 }, stats.armorScore)
    if (!payment.pc) return fail(t('Impenetrabile: {problem}', { problem: payment.problem }))
    target = spendImpenetrable(payment.pc); next = next.map((q) => q.id === target.id ? target : q)
    hp = Math.max(0, target.hpMax - 1 - target.hpMarked)
    notes.push(t('Impenetrabile: 1 Stress invece dell’ultimo PF · 1/riposo breve'))
  }
  if ((p.fire || p.waterZone) && result.effectiveDamage <= 0) return fail(t('Serve un danno effettivo: l’immunità o una riduzione a zero non innesca la risposta.'))
  if (request.wolf && hp < 1) return fail(t('Entrare in Forma di Lupo da questo innesco richiede almeno un PF effettivamente subito.'))
  if (p.companionArmor && !p.loyal) return fail(t('Corazzato qui si usa solo se il compagno prende l’attacco con Amico Fedele.'))
  if (p.loyal) {
    if (!opts.loyal || !request.attackHit || hp <= 0 || target.hpMarked + hp < target.hpMax || p.redirectId || request.wolf) return fail(t('Amico Fedele richiede l’ultimo PF da questo attacco e il compagno presente entro Prossima.'))
    if (p.companionArmor && !upgradeCount(target.companion!, 'armored')) return fail(t('Il compagno non ha Corazzato.'))
    // Il compagno prende l'attacco intero: non si consumano le Caselle Armatura del PG destinate al suo danno.
    armor = p.companionArmor ? 1 : 0
    if (p.iron || p.allyArmorId || p.seraphId || p.renewalId || p.fire || p.waterZone || p.hfArmor || p.infinite || p.moonNew || prayer?.dieIds.length) return fail(t('Amico Fedele trasferisce l’attacco: togli prima protezioni, Preghiera e risposte al danno del PG.'))
  }
  if (armor) {
    const payment = spendPcCosts(target, { armor }, stats.armorScore)
    if (!payment.pc) return fail(payment.problem)
    const painful = painfulStress(target, armor)
    if (painful) notes.push(t('Dolorose: +{painful} Stress per {armor}', { painful, armor: armor === 1 ? t('la Casella Armatura') : t('le Caselle Armatura') }))
    target = payment.pc; next = next.map((q) => q.id === target.id ? target : q)
  }
  const severity = (Object.keys(SEVERITY_HP) as Severity[]).find((s) => SEVERITY_HP[s] === Math.max(0, result.hp - (p.loyal ? 0 : armorReduction) - (p.allyArmorId ? 1 : 0))) ?? result.severity
  let eyeForEye: EyeForEyeResponse | undefined
  if (p.eyeForEye) {
    const prepared = prepareEyeForEye(target, combat, request.enemyId, request.melee, p.loyal ? 0 : hp)
    if (!prepared.pc || !prepared.response) return fail(prepared.problem ?? t('Occhio per Occhio non disponibile.'))
    target = prepared.pc; eyeForEye = prepared.response
    next = next.map((q) => q.id === target.id ? target : q)
    if (prepared.note) notes.push(prepared.note)
  }
  if (p.notOverYet) {
    const problem = notOverYetProblem(target, p.loyal ? 'none' : severity, p.notOverYet)
    if (problem) return fail(problem)
    notes.push(t('Non è Ancora Finita: {notOverYet} dopo il danno e i costi', { notOverYet: p.notOverYet === 'hope' ? t('+1 Speranza entro il massimo') : t('rimuovi 1 Stress') }))
  }
  return { plan: { pcs: next, target, original, request, hp: p.loyal ? 0 : hp, hpBeforeEarth, armor, eyeForEye, result: { ...result, severity: p.loyal ? 'none' : severity, armorUsed: armorReduction > 0 && !p.loyal }, notes } }
}

/** Il bonus fisso è già incluso nel totale da applicare a ciascuna creatura, prima delle resistenze. */
function rampageDamageNote(pc: PC, bonus: number, rng: () => number): string {
  const fury = howlingRampage(pc, rng)
  return t('{name}: Furia Ululante: {total} danni fisici ({v}{bonus}) a tutte le creature entro Prossima, poi termina Forma di Lupo; risolvi i bersagli con il GM{bonus2}', { name: pc.name, total: fury.total + bonus, v: fury.rolls.join('+'), bonus: bonus ? t(' + {bonus} Cicatrici', { bonus }) : '', bonus2: bonus ? t('; La Forza dell’Odio: +{bonus} dalle Cicatrici incluso prima delle resistenze, non aggiungerlo nuovamente', { bonus }) : '' })
}

/** Selezione e conseguenza uniche. Nessun costo viene scritto se un presupposto fallisce. */
export function resolveIncomingDamage(pcs: PC[], combat: Combat | null, request: IncomingDamageRequest, makeId: () => string, rng: () => number = Math.random, campaign?: Campaign): { pcs?: PC[]; combat?: Combat; note?: string; hp?: number; problem?: string } {
  if (combat?.resolvedEventIds?.includes(`incoming:${request.id}`)) return { problem: t('Questo danno è già stato applicato.') }
  const evaluated = planIncomingDamage(pcs, combat, request, true)
  if (!evaluated.plan) return { problem: evaluated.problem }
  const d = evaluated.plan, p = request.protection ?? {}, notes = [...d.notes]
  const fireScars = p.fire && campaign ? prepareUmbraScarDamage(d.target, campaign, '0') : { bonus: 0 }
  if (fireScars.problem) return { problem: fireScars.problem }
  const fireAmount = (p.fireValue ?? 0) + (fireScars.bonus ?? 0)
  const costFuries = d.pcs.filter((paid) => {
    const before = pcs.find((q) => q.id === paid.id)!
    return before.hf?.wolfForm && !paid.hf?.wolfForm && paid.stressMarked > before.stressMarked && paid.stressMarked === paid.stressMax
  })
  const enteringFury = request.wolf && d.hp > 0 && !d.target.hf?.wolfForm && d.target.stressMarked === d.target.stressMax
  const furyBonuses = new Map<string, number>()
  // Tutte le fonti devono essere valide prima del primo dado, anche con più protettori.
  for (const owner of [...costFuries, ...(enteringFury ? [d.target] : [])]) {
    const scars = campaign ? prepareUmbraScarDamage(owner, campaign, '0') : { bonus: 0 }
    if (scars.problem) return { problem: scars.problem }
    furyBonuses.set(owner.id, scars.bonus ?? 0)
  }
  let next = d.pcs, nextCombat = combat, target = d.target, hp = d.hp
  for (const paid of costFuries) notes.push(rampageDamageNote(paid, furyBonuses.get(paid.id) ?? 0, rng))
  if (p.loyal) {
    target = spendLoyalFriend({ ...target, companion: p.companionArmor ? target.companion : companionTakesHit(target.companion!) })
    notes.push(t('Amico Fedele: il compagno prende il danno dell’attacco; confermata distanza Prossima'))
    hp = 0
  }
  const lastHp = hp > 0 && target.hpMarked < target.hpMax && target.hpMarked + hp >= target.hpMax
  target = { ...target, hpMarked: Math.min(target.hpMax, target.hpMarked + hp) }
  if (lastHp) {
    notes.push(t('ultimo PF: mossa finale!'))
    if (isBeastbound(target) && target.companion && upgradeCount(target.companion, 'bonded')) target = { ...target, classState: { ...target.classState, companionBond: { id: makeId(), used: false } } }
  }
  if (lastHp || (target.beastform?.fragile && ['major', 'severe', 'massive'].includes(d.result.severity))) {
    if (target.beastform) notes.push(t('esce dalla Forma Bestiale ({name})', { name: target.beastform.name }))
    target = { ...target, beastform: null }
  }
  const severe = ['severe', 'massive'].includes(d.result.severity), hf = hfOf(target)
  if (severe || lastHp) target = { ...target, ...(target.hf ? { hf: { ...target.hf, ...(isMartialArtist(target) ? { activeStance: null } : {}), mantle: false } } : {}), classState: { ...target.classState, ...(severe ? { channel: null } : {}) } }
  if (!p.loyal && d.result.effectiveDamage > 0 && request.damageType === 'mag' && subclassOf(target, 'sorcerer') === 'Potere Primordiale' && classStage(target, 'sorcerer') === 'mastery') target = { ...target, classState: { ...target.classState, infused: true } }
  if (request.wolf && hp > 0 && !hf.wolfForm) {
    const full = target.stressMarked === target.stressMax
    target = { ...target, hf: { ...hfOf(target), wolfForm: !full } }
    if (full) notes.push(rampageDamageNote(target, furyBonuses.get(target.id) ?? 0, rng))
  }
  if (request.attackHit) {
    if (target.id === d.original.id) target = applyPcEvent(target, 'hit')
    else next = next.map((q) => q.id === d.original.id ? applyPcEvent(q, 'hit') : q)
  }
  if (p.notOverYet === 'hope') target = { ...target, hope: Math.min(hopeMax(target), target.hope + 1) }
  if (p.notOverYet === 'stress') target = { ...target, stressMarked: Math.max(0, target.stressMarked - 1) }
  next = reconcileElementAuras(next.map((q) => q.id === target.id ? target : q))
  if (nextCombat && p.fire) {
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((a) => {
      if (a.id !== request.enemyId) return a
      const result = resolveDamage({ amount: fireAmount, ...effectiveThresholds(a), resistance: p.fireResistance })
      notes.push(t('Risposta di Fuoco: {fireAmount} danni magici, {hp} PF all’attaccante{bonus}', { fireAmount, hp: result.hp, bonus: fireScars.bonus ? t('; La Forza dell’Odio: +{bonus} dalle Cicatrici incluso prima delle resistenze', { bonus: fireScars.bonus }) : '' }))
      return { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + result.hp), defeated: a.defeated || a.hpMarked + result.hp >= a.template.hp }
    }) }
  }
  if (nextCombat?.stage && p.waterZone) { nextCombat = { ...nextCombat, stage: moveTo(nextCombat.stage, request.enemyId!, p.waterZone) }; notes.push(t('Aura di Acqua: spostamento entro Prossima dalla posizione iniziale confermato dal GM')) }
  if (nextCombat && d.eyeForEye) {
    const response = d.eyeForEye
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((a) => a.id === response.enemyId ? { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + response.hp), defeated: a.defeated || a.hpMarked + response.hp >= a.template.hp } : a) }
  }
  if (nextCombat && request.dreadWithering) nextCombat = commitDreadWithering(nextCombat, request.dreadWithering)
  if (nextCombat) nextCombat = { ...nextCombat, resolvedEventIds: [...(nextCombat.resolvedEventIds ?? []), `incoming:${request.id}`].slice(-200) }
  next = next.map((owner) => dreadSpellOnHpLoss(owner, owner.hpMarked - (pcs.find((before) => before.id === owner.id)?.hpMarked ?? owner.hpMarked)))
  if (nextCombat && combat) for (const enemy of nextCombat.adversaries) nextCombat = clearDreadJoltOnHpLoss(nextCombat, enemy.id, enemy.hpMarked - (combat.adversaries.find((before) => before.id === enemy.id)?.hpMarked ?? enemy.hpMarked))
  return { pcs: next, ...(nextCombat ? { combat: nextCombat } : {}), hp, note: t('{name} {hp} ({amount} danni, {toLowerCase}){v}', { name: target.name, hp: hp ? t('segna {hp} PF', { hp }) : t('non segna PF'), amount: request.amount, toLowerCase: SEVERITY_LABEL[d.result.severity].toLowerCase(), v: notes.length ? ` — ${notes.join('; ')}` : '' }) }
}

/** Direzione inversa di Amico Fedele: il Ranger prende lo Stress che allontanerebbe il compagno. */
export function protectCompanion(pc: PC, confirmed: boolean, rng: () => number = Math.random, campaign?: Campaign): { pc?: PC; note?: string; problem?: string } {
  const blocked = cursedActionProblem(pc)
  if (blocked) return { problem: blocked }
  if (!confirmed || !loyalFriendAvailable(pc) || pc.companion!.stressMarked + 1 < companionStressMax(pc.companion!)) return { problem: t('Conferma il danno dell’attacco, l’ultimo Stress del compagno e la distanza Prossima fra voi.') }
  const paid = spendPcCosts(pc, { stress: 1 }, pcStats(pc).armorScore)
  if (!paid.pc) return { problem: paid.problem }
  let next = spendLoyalFriend(paid.pc), note = t('Amico Fedele: il Ranger marca lo Stress al posto del compagno (una volta per riposo lungo)')
  if (next.hf?.wolfForm && next.stressMarked === next.stressMax) {
    const scars = campaign ? prepareUmbraScarDamage(next, campaign, '0') : { bonus: 0 }
    if (scars.problem) return { problem: scars.problem }
    note += `; ${rampageDamageNote(next, scars.bonus ?? 0, rng)}`
    next = { ...next, hf: { ...next.hf, wolfForm: false } }
  }
  return { pc: next, note }
}
