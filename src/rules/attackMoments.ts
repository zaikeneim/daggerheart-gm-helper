import { cursedActionProblem } from './pcAction.ts'
import type { Campaign } from '../types.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import type { Combat, MartialStanceId, PC, PcCosts, TraitKey } from '../types.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'
import { parseDice, rollDamage, rollDie, type DamageRoll, type DualityResult, type Rng } from './dice.ts'
import { pcStats } from './equipment.ts'
import { spendPcCosts } from './effects.ts'
import { COMBO_DICE, effectiveDifficulty, effectiveThresholds, hfOf, hopeFearStage, isMartialArtist, rollCombo } from './hopeFear.ts'
import { resolveDamage, type Resistance } from './damage.ts'
import { markAdversaryStress } from './adversaryEffects.ts'
import { availableAssassinPoisons, resolveAssassinPoison } from './assassinPoisons.ts'
import { MARTIAL_DAMAGE_STANCES, martialHitChoices, resolveMartialHit } from './martialHit.ts'
import { resolveWeaponHit, WEAPON_HIT_KINDS, weaponHitChoices } from './weaponProperties.ts'
import { juggernautHitChoices, resolveJuggernautHit } from './juggernautHit.ts'
import { firstStrikeChoices, resolveFirstStrike } from './firstStrike.ts'
import { canDeathStrike } from './deathStrike.ts'
import { spendHfCosts } from './hopeFearCosts.ts'
import { beastformHitChoices, resolveBeastformHit } from './beastformFeatures.ts'
import { t } from '../i18n/i18n.ts'

export type AttackMomentKind = 'volatile' | 'primal-double' | 'primal-extra' | 'primal-result' | 'primal-range' | 'animated-extra' | 'chaos' | 'secondary' | 'wings' | 'resonance' | 'infused-damage' | 'infused-reaction' | 'ranger-extra' | 'water-pulse' | 'fire-aura' | 'brawler-combo' | 'assassin-poison' | 'stance-invigorating' | 'stance-scary' | 'stance-crushing' | 'juggernaut-overwhelm' | 'assassin-first-strike' | 'assassin-death-strike' | 'beast-hobble' | 'beast-pack' | 'beast-bite' | 'beast-maul' | 'beast-snap' | 'beast-ocean' | 'beast-crushing' | 'beast-rampage' | 'beast-raptor' | 'warlock-terrifying' | 'stance-favored' | 'stance-aggressive' | 'stance-otherworldly' | 'stance-grappling' | 'stance-exacting' | 'stance-quick' | 'weapon-massive' | 'weapon-brutal' | 'weapon-serrated' | 'weapon-deadly' | 'weapon-scary' | 'weapon-otherworldly' | 'weapon-painful' | 'weapon-invigorating' | 'weapon-lifesteal' | 'weapon-quick' | 'weapon-bouncing'
export interface AttackMomentContext {
  id: string; ownerId: string; combatId?: string; roll: DualityResult; damage: DamageRoll
  /** La forma presente al tiro: cambiare forma non acquisisce privilegi su un attacco passato. */
  beastformSince?: number
  magic: boolean; damageType?: string; mixed?: boolean; meleeWeapon?: boolean; weaponId?: string; weaponDice: number; targetId?: string
  used: AttackMomentKind[]; committed?: boolean
  doubleIndex?: number; resonant?: boolean; derivedBonus?: number
  notes?: string[]; reaction?: { enemyId: string; difficulty: number }
  martialStance?: MartialStanceId | null
  /** False per un attacco magico che non è né incantesimo né arma magica. */
  primalEligible?: boolean
  brawlerSubclass?: string
  /** Somma fissa dei risultati Combo, esclusa dalle modifiche ai risultati del danno. */
  comboDamage?: number
  deathStrike?: boolean
  /** Frozen targets sharing the scoped damage bonus; omitted for ordinary damage. */
  damageTargetIds?: string[]
}
export interface AttackMomentChoice { id: AttackMomentKind; name: string; costs: PcCosts; hint: string; extraTargets?: number; die?: number; target?: boolean }
export function activeFireAuraSources(pcs: PC[]): PC[] {
  return pcs.filter((p) => !p.dead && !p.unconscious && p.hpMarked < p.hpMax && subclassOf(p, 'druid') === 'Custode degli Elementi' && classStage(p, 'druid') !== 'foundation' && p.classState?.channel?.element === 'fire' && p.classState.channel.aura)
}
export function availableAttackMoments(pc: PC, context: AttackMomentContext, party: PC[] = [pc]): AttackMomentChoice[] {
  if (pc.id !== context.ownerId || pc.dead || pc.unconscious || context.roll.success === false) return []
  const list: AttackMomentChoice[] = [], change = !context.committed
  list.push(...beastformHitChoices(pc, context))
  // Attacco Terrificante: ripetibile sullo stesso tiro finché si pagano Favori, quindi mai segnato fra gli usati
  if (!context.committed && subclassOf(pc, 'warlock') === "Patto dell'Ira" && hopeFearStage(pc, 'warlock') === 'mastery' && hfOf(pc).favor >= 1 && context.damage.rolls.length > 0) list.push({ id: 'warlock-terrifying', name: t('Attacco Terrificante · 1 Favore'), costs: {}, hint: t('Rilancia i dadi di danno scelti pagando 1 Favore; puoi ripetere sullo stesso tiro. Il massimo del critico e i bonus fissi restano.') })
  const add = (c: AttackMomentChoice) => { if (!context.used.includes(c.id)) list.push(c) }
  firstStrikeChoices(pc, context).forEach(add)
  if (context.deathStrike === true && canDeathStrike(pc) && pc.hpMarked < pc.hpMax) add({ id: 'assassin-death-strike', name: t('Colpo Mortale · 1 Stress'), costs: { stress: 1 }, target: true, hint: t('Dopo danno almeno Grave effettivamente inflitto al bersaglio: 1 Stress disponibile per un solo PF aggiuntivo. Conferma gravità dopo resistenze ed effetti; non ripete il danno ordinario. Risolvi prima gli altri modificatori, incluso Primo Colpo.') })
  martialHitChoices(pc, context).forEach(add)
  weaponHitChoices(pc, context).forEach(add)
  juggernautHitChoices(pc, context).forEach(add)
  if (change && context.weaponId && availableAssassinPoisons(pc).length) add({ id: 'assassin-poison', name: t('Composti Tossici · applica veleni'), costs: {}, target: true, hint: t('Risolvi dopo gli altri bonus e prima del danno ordinario. Una tossina per veleno; secondo veleno solo con Zanne Gemelle e il tuo Marchio. Conferma immunità e presupposti con il GM. Altri bersagli restano assistiti al tavolo.') })
  const primal = subclassOf(pc, 'sorcerer') === 'Potere Primordiale'
  const manipulate = primal && context.primalEligible !== false
  if (change && context.magic && !context.mixed && pc.classId === 'sorcerer') add({ id: 'volatile', name: t('Magia Volatile'), costs: { hope: 3 }, hint: t('Scegli quali dadi del danno magico rilanciare. Il massimo del critico e i modificatori fissi restano.') })
  if (change && hasClass(pc, 'brawler') && context.meleeWeapon) add({ id: 'brawler-combo', name: t('Combinazione di Colpi'), costs: { stress: 1 }, hint: t('Dopo il danno di un colpo riuscito con un’arma in Mischia: catena di d{comboDie} fino al primo risultato inferiore, incluso. Somma non modificabile; nessun massimo del critico.', { comboDie: hfOf(pc).comboDie }) })
  if (change && manipulate && context.magic && !context.used.some((id) => id.startsWith('primal-'))) add({ id: 'primal-double', name: t('Manipolare la Magia · raddoppia un dado'), costs: { stress: 1 }, hint: t('Raddoppia il risultato di un solo dado; non il danno totale o il massimo del critico.') })
  if (manipulate && context.magic && !context.used.some((id) => id.startsWith('primal-'))) add({ id: 'primal-extra', name: t('Manipolare la Magia · bersaglio aggiuntivo'), costs: { stress: 1 }, target: true, extraTargets: 1, hint: t('Un avversario ulteriore entro portata; conserva tiro attacco e danno, confrontando la sua Difficoltà.') })
  if (subclassOf(pc, 'wizard') === 'Scuola della Guerra' && classStage(pc, 'wizard') === 'mastery') add({ id: 'chaos', name: t('Prosperare nel Caos'), costs: { stress: 1 }, target: true, hint: t('Dopo il tiro danni, il bersaglio colpito segna un PF aggiuntivo. Non riapplica il danno ordinario.') })
  const secondary = pc.secondaryWeapon && parseDice(pc.secondaryWeapon.damage)?.dice[0]
  if (change && subclassOf(pc, 'warrior') === 'Chiamata dello Sterminatore' && classStage(pc, 'warrior') !== 'foundation' && secondary && !pc.beastform) add({ id: 'secondary', name: t('Specialista delle armi'), costs: { hope: 1 }, die: secondary.sides, hint: t('Aggiunge un solo dado della secondaria, senza la sua Competenza o i suoi bonus fissi.') })
  if (change && subclassOf(pc, 'seraph') === 'Sentinella Alata' && pc.classState?.flying) add({ id: 'wings', name: t('Ali di Luce · danno'), costs: { hope: 1 }, die: classStage(pc, 'seraph') === 'mastery' ? 12 : 8, hint: t('Un dado aggiuntivo mentre sei in volo; include il proprio massimo se questo attacco è critico.') })
  if (change && subclassOf(pc, 'seraph') === 'Emissario Divino' && classStage(pc, 'seraph') === 'mastery' && context.weaponId && context.weaponDice > 0 && [pc.primaryWeapon, pc.secondaryWeapon].some((w) => !!w && w.id === context.weaponId && ['Melee', 'Very Close'].includes(w.range))) add({ id: 'resonance', name: t('Risonanza Celestiale'), costs: {}, hint: t('Raddoppia solo i risultati uguali dei dadi dell’Arma Animata. Esclude dadi extra, modificatori e massimo del critico.') })
  if (primal && classStage(pc, 'sorcerer') === 'mastery' && pc.classState?.infused && context.magic) {
    if (change) add({ id: 'infused-damage', name: t('Infusione Arcana · +10 danni'), costs: {}, hint: t('Consuma Infusione e aggiunge 10 fissi, senza moltiplicarli con il critico.') })
    add({ id: 'infused-reaction', name: t('Infusione Arcana · reazione +3'), costs: {}, target: true, hint: t('Consuma Infusione. Calcola la Difficoltà +3 per la sola reazione a questo incantesimo; nessuna modifica permanente al modello.') })
  }
  if (pc.classId === 'ranger' && context.weaponId) add({ id: 'ranger-extra', name: t('Tienili a Bada'), costs: { hope: 3 }, target: true, extraTargets: 2, hint: t('Fino a due avversari ulteriori alla stessa distanza: stesso tiro attacco, stesso danno, confronto individuale.') })
  if (subclassOf(pc, 'seraph') === 'Emissario Divino' && context.weaponId && [pc.primaryWeapon, pc.secondaryWeapon].some((w) => !!w && w.id === context.weaponId && ['Melee', 'Very Close'].includes(w.range))) add({ id: 'animated-extra', name: t('Arma Animata · bersaglio aggiuntivo'), costs: { stress: 1 }, target: true, extraTargets: 1, hint: t('Arma in Mischia o Prossima utilizzabile fino a Ravvicinata. Conferma il bersaglio ulteriore: stesso attacco e danno.') })
  if (subclassOf(pc, 'druid') === 'Custode degli Elementi') {
    if (pc.classState?.channel?.element === 'water') add({ id: 'water-pulse', name: t('Incarnazione di Acqua · Stress agli altri'), costs: {}, target: true, extraTargets: 100, hint: t('Conferma danno a un avversario in Mischia e seleziona gli ALTRI avversari Prossimi al Druido: ciascuno segna uno Stress.') })
  }
  if (activeFireAuraSources(party).length) add({ id: 'fire-aura', name: t('Aura di Fuoco · Stress'), costs: {}, target: true, hint: t('Anche dopo il danno di un alleato: scegli le aure attive, conferma che il bersaglio sia Ravvicinato a ogni fonte e abbia appena segnato almeno un PF. Uno Stress per fonte scelta, senza ripetere il danno dell’attacco.') })
  return list
}
export interface AttackMomentRequest {
  kind: AttackMomentKind; confirmed: boolean; hitConfirmed: boolean; primaryId?: string
  indices?: number[]; values?: number[]; targets?: string[]; resistances?: Record<string, Resistance>
  reactionDifficulty?: number; melee?: boolean; dealtHp?: boolean; comboFocus?: boolean; comboRolls?: number[]
  fireAuraOwners?: string[]
  poisonIds?: string[]; poisonable?: boolean
  overwhelm?: 'stress' | 'push'; pushConfirmed?: boolean
  firstHitConfirmed?: boolean
  severeConfirmed?: boolean
  /** Posa Favorita: tratto aggiunto ai danni */
  trait?: TraitKey
  /** Posa Ultraterrena: tipo di danno scelto */
  damageType?: 'phy' | 'mag'
  /** Posa Uncinante: Immobilizza o getta il bersaglio */
  grapple?: 'restrained' | 'thrown'
  /** Risucchio Vitale: con il 6 cura 1 PF o libera 1 Stress */
  heal?: 'hp' | 'stress'
}
export interface AttackMomentResult { pcs?: PC[]; combat?: Combat; context?: AttackMomentContext; note?: string; problem?: string }
const totalDamage = (d: DamageRoll): DamageRoll => ({ ...d, total: Math.max(0, d.rolls.reduce((a, b) => a + b, 0) + d.modifier + d.bonusFromCrit) })
function recomputeDamage(context: AttackMomentContext): AttackMomentContext {
  const d = context.damage, weapon = d.rolls.slice(0, context.weaponDice)
  const doubles = context.resonant ? weapon.filter((n) => n > 0 && weapon.filter((v) => v === n).length > 1).reduce((a, b) => a + b, 0) : 0
  const derivedBonus = doubles + (context.doubleIndex !== undefined ? d.rolls[context.doubleIndex] : 0)
  const damage = totalDamage({ ...d, modifier: d.modifier + derivedBonus - (context.derivedBonus ?? 0) })
  if (context.used.includes('assassin-first-strike')) damage.total += Math.max(0, damage.total - (context.comboDamage ?? 0))
  return { ...context, derivedBonus, damage }
}

/** Nessun nuovo tiro azione. Verifica tutto prima di costi, dadi o conseguenze. */
export function resolveAttackMoment(pcs: PC[], combat: Combat | null, context: AttackMomentContext, request: AttackMomentRequest, rng: Rng = Math.random, auraParty: PC[] = pcs, campaign?: Campaign): AttackMomentResult {
  const fail = (problem: string) => ({ problem })
  const owner = pcs.find((p) => p.id === context.ownerId), choice = owner && availableAttackMoments(owner, context, auraParty).find((c) => c.id === request.kind)
  if (!owner || !choice || !context.id || (context.combatId && context.combatId !== combat?.id)) return fail(t('Capacità o attacco non più disponibili.'))
  const blocked = cursedActionProblem(owner)
  if (blocked && !['assassin-first-strike', 'stance-invigorating', 'stance-scary', 'resonance', 'water-pulse', 'fire-aura'].includes(request.kind)) return fail(blocked)
  const eventId = `moment:${context.id}:${owner.id}:${request.kind}`
  if (combat?.resolvedEventIds?.includes(eventId)) return fail(t('Questa capacità è già stata risolta per questo attacco.'))
  if (!request.confirmed || (context.roll.success === undefined && !context.roll.crit && !request.hitConfirmed)) return fail(t('Conferma colpo riuscito, portate e momento della capacità.'))
  const parsed = parseDice(context.damage.expr)
  const sides = parsed?.dice.flatMap((d) => Math.abs(d.count) <= 200 ? Array.from({ length: Math.abs(d.count) }, () => d.count > 0 ? d.sides : -d.sides) : [])
  if (!sides || sides.length !== context.damage.rolls.length || sides.length > 200) return fail(t('I dadi del danno non sono ricostruibili: nessuna risorsa spesa.'))
  if (request.kind.startsWith('beast-')) return resolveBeastformHit(pcs, combat, context, request, rng)
  if (request.kind === 'warlock-terrifying') {
    const indices = request.indices ?? []
    if (!indices.length || new Set(indices).size !== indices.length || indices.some((i) => !Number.isInteger(i) || i < 0 || i >= sides.length || sides[i] <= 0)) return fail(t('Scegli i dadi di danno da rilanciare.'))
    if (request.values && (request.values.length !== indices.length || request.values.some((v, n) => !Number.isInteger(v) || v < 1 || v > sides[indices[n]]))) return fail(t('Inserisci un valore valido per ciascun dado scelto.'))
    const paid = spendHfCosts(owner, { favor: 1 }, pcStats(owner).armorScore)
    if (!paid.pc) return fail(paid.problem ?? t('Favore non disponibile.'))
    const rolls = [...context.damage.rolls]
    indices.forEach((i, n) => { rolls[i] = request.values?.[n] ?? rollDie(sides[i], rng) })
    const note = t('{name}: Attacco Terrificante, 1 Favore; rilanciati dadi {v}', { name: owner.name, v: indices.map((i) => i + 1).join(', ') })
    return { pcs: pcs.map((p) => p.id === owner.id ? paid.pc! : p), ...(combat ? { combat } : {}), context: { ...context, damage: totalDamage({ ...context.damage, rolls }), notes: [...context.notes ?? [], note] }, note }
  }
  if (request.kind === 'assassin-first-strike') return request.firstHitConfirmed ? resolveFirstStrike(pcs, context) : fail(t('Conferma che sia il primo colpo riuscito della scena, inclusi i tiri risolti fuori dall’app.'))
  if (request.kind === 'assassin-poison') {
    const resolved = resolveAssassinPoison(pcs, combat, context, request, rng)
    return resolved.context ? { ...resolved, context: recomputeDamage(resolved.context) } : resolved
  }
  if (request.kind === 'stance-invigorating' || request.kind === 'stance-scary' || request.kind === 'stance-crushing' || (MARTIAL_DAMAGE_STANCES as readonly string[]).includes(request.kind)) {
    const resolved = resolveMartialHit(pcs, combat, context, request, rng)
    return resolved.context ? { ...resolved, context: recomputeDamage(resolved.context) } : resolved
  }
  if ((WEAPON_HIT_KINDS as readonly string[]).includes(request.kind)) {
    const resolved = resolveWeaponHit(pcs, combat, context, request, rng)
    return resolved.context ? { ...resolved, context: recomputeDamage(resolved.context) } : resolved
  }
  if (request.kind === 'juggernaut-overwhelm') return resolveJuggernautHit(pcs, combat, context, request)
  const indices = request.indices ?? []
  if (request.kind === 'volatile' || request.kind === 'primal-double') {
    if (!indices.length || new Set(indices).size !== indices.length || indices.some((i) => !Number.isInteger(i) || i < 0 || i >= sides.length || sides[i] <= 0) || (request.kind === 'primal-double' && indices.length !== 1)) return fail(t('Scegli i dadi validi da modificare, uno solo per il raddoppio.'))
  }
  const valueSides = request.kind === 'volatile' ? indices.map((i) => sides[i]) : choice.die ? [choice.die] : []
  if (request.values && (request.values.length !== valueSides.length || request.values.some((v, i) => !Number.isInteger(v) || v < 1 || v > valueSides[i]))) return fail(t('Inserisci un valore valido per ciascun dado scelto.'))
  const primaryId = context.targetId || request.primaryId, primary = combat?.adversaries.find((a) => a.id === primaryId)
  if (context.targetId && request.primaryId && context.targetId !== request.primaryId) return fail(t('Non cambiare il bersaglio originario del tiro già effettuato.'))
  if (choice.target && !primary) return fail(t('Scegli il bersaglio originario nello scontro.'))
  if (request.kind === 'assassin-death-strike') {
    if (!combat || context.combatId !== combat.id || !primary || primary.defeated || !Number.isSafeInteger(primary.hpMarked) || !Number.isSafeInteger(primary.template.hp) || primary.hpMarked < 0 || primary.hpMarked >= primary.template.hp) return fail(t('Colpo Mortale richiede un bersaglio ancora attivo con PF validi nello scontro dell’attacco.'))
    if (request.severeConfirmed !== true || !Number.isSafeInteger(context.damage.total) || context.damage.total <= 0) return fail(t('Conferma danno almeno Grave effettivamente inflitto, dopo resistenze ed effetti.'))
  }
  if (request.kind === 'chaos' && primary?.defeated) return fail(t('Il bersaglio è già sconfitto: non spendere Stress per aggiungere PF.'))
  if (request.kind === 'infused-reaction' && (!Number.isSafeInteger(request.reactionDifficulty) || request.reactionDifficulty! < 1 || request.reactionDifficulty! > 100)) return fail(t('Inserisci la Difficoltà base della reazione a questo incantesimo.'))
  const ids = request.targets ?? []
  if (choice.extraTargets && (!ids.length || ids.length > choice.extraTargets || new Set(ids).size !== ids.length || ids.includes(primaryId ?? '') || ids.some((id) => !combat?.adversaries.some((a) => a.id === id && !a.defeated)))) return fail(t('Scegli soltanto avversari ulteriori, diversi e disponibili entro la portata confermata.'))
  if (choice.extraTargets && request.kind !== 'water-pulse' && context.damageTargetIds !== undefined
    && (!Array.isArray(context.damageTargetIds) || ids.some((id) => !context.damageTargetIds!.includes(id)))) return fail(t('Il danno include un bonus legato alla visuale della nube. Risolvi con il GM i danni differenti dei bersagli fuori ambito, senza riapplicare quel bonus.'))
  if (Object.values(request.resistances ?? {}).some((v) => !['none', 'resistant', 'immune'].includes(v))) return fail(t('Resistenza del bersaglio non valida.'))
  if (request.kind === 'water-pulse' && (!request.melee || context.damage.total <= 0)) return fail(t('Acqua richiede danno effettivo a un avversario in Mischia.'))
  const fireOwners = request.fireAuraOwners ?? [owner.id]
  if (request.kind === 'fire-aura') {
    const active = activeFireAuraSources(auraParty)
    if (!request.dealtHp || !fireOwners.length || new Set(fireOwners).size !== fireOwners.length || fireOwners.some((id) => !active.some((p) => p.id === id))) return fail(t('Conferma i PF effettivi e seleziona soltanto fonti diverse, attive e Ravvicinate al bersaglio.'))
  }
  const combo = request.kind === 'brawler-combo', hf = hfOf(owner)
  const validCombo = (rolls: number[]) => rolls.length >= 2 && rolls.length <= 500 && rolls.every((v) => Number.isInteger(v) && v >= 1 && v <= hf.comboDie) && rolls.slice(1, -1).every((v, i) => v >= rolls[i]) && rolls.at(-1)! < rolls.at(-2)!
  if (combo && (!COMBO_DICE.includes(hf.comboDie) || (request.comboRolls && !validCombo(request.comboRolls)))) return fail(t('Catena non valida: termina al primo risultato inferiore, incluso.'))
  if (combo && request.comboFocus && (!isMartialArtist(owner) || hopeFearStage(owner, 'brawler') !== 'mastery' || hf.focus < 1)) return fail(t('Alternativa Focus disponibile solo con Seguire la Corrente e almeno 1 Focus.'))
  const focusPay = !!request.comboFocus && (combo || request.kind === 'stance-quick')
  if (request.kind === 'stance-quick' && focusPay && !(hf.focus >= 1)) return fail(t('Serve 1 Focus per la Posa Rapida.'))
  // Rimbalzo: uno Stress per ogni bersaglio aggiuntivo scelto
  const payment = spendPcCosts(owner, focusPay ? {} : request.kind === 'weapon-bouncing' ? { stress: (request.targets ?? []).length } : choice.costs, pcStats(owner).armorScore)
  if (!payment.pc) return fail(payment.problem)
  const scars = prepareFuryBonus(payment.pc, campaign, !!owner.hf?.wolfForm && payment.pc.stressMarked > owner.stressMarked && payment.pc.stressMarked === payment.pc.stressMax)
  if (scars.problem) return fail(scars.problem)
  const comboRolls = combo ? request.comboRolls ?? rollCombo(hf.comboDie, rng).rolls : []
  if (combo && !validCombo(comboRolls)) return fail(t('Catena ancora aperta al limite di sicurezza: registra i dadi fisici completi. Nessun costo applicato.'))
  let paid = payment.pc, nextCombat = combat
  if (focusPay) paid = { ...paid, hf: { ...hf, focus: hf.focus - 1 } }
  let next: AttackMomentContext = { ...context, used: [...context.used, request.kind], targetId: primaryId }
  const notes: string[] = []
  if (paid.hf?.wolfForm && paid.stressMarked > owner.stressMarked && paid.stressMarked === paid.stressMax) {
    notes.push(rollFuryDamage(paid, scars.bonus, rng).note + t('; non cambia il danno già tirato'))
    paid = { ...paid, hf: { ...paid.hf, wolfForm: false } }
  }
  if (request.kind === 'volatile') {
    const rolls = [...context.damage.rolls]
    indices.forEach((i, n) => { rolls[i] = request.values?.[n] ?? rollDie(sides[i], rng) })
    next.damage = totalDamage({ ...context.damage, rolls })
    notes.push(t('rilanciati dadi {v}; conservati massimo del critico e bonus fissi', { v: indices.map((i) => i + 1).join(', ') }))
  }
  if (request.kind === 'primal-double') next.doubleIndex = indices[0]
  if (request.kind === 'resonance') next.resonant = true
  if (combo) {
    const sum = comboRolls.reduce((a, b) => a + b, 0)
    next.damage = totalDamage({ ...next.damage, expr: `${next.damage.expr}+${sum}`, modifier: next.damage.modifier + sum })
    next.comboDamage = sum
    notes.push(t('catena d{comboDie} [{v}] = +{sum} fissi; {comboFocus}; non rilanciabile né raddoppiabile', { comboDie: hf.comboDie, v: comboRolls.join(', '), sum, comboFocus: request.comboFocus ? t('−1 Focus') : t('1 Stress') }))
  }
  if (choice.die) {
    const extra = request.values ? { rolls: [...request.values], bonusFromCrit: context.roll.crit ? choice.die : 0 } : rollDamage(`d${choice.die}`, context.roll.crit, rng)!
    next.damage = totalDamage({ ...context.damage, expr: `${context.damage.expr}+d${choice.die}`, rolls: [...context.damage.rolls, ...extra.rolls], bonusFromCrit: context.damage.bonusFromCrit + extra.bonusFromCrit })
    notes.push(`+d${choice.die} = ${extra.rolls[0]}${extra.bonusFromCrit ? t(' + {bonusFromCrit} massimo del critico', { bonusFromCrit: extra.bonusFromCrit }) : ''}${request.kind === 'secondary' ? t(' ({damageType} della secondaria)', { damageType: owner.secondaryWeapon!.damageType === 'mag' ? 'magico' : 'fisico' }) : ''}`)
    if (request.kind === 'secondary' && owner.secondaryWeapon?.damageType !== (context.damageType ?? (context.magic ? 'mag' : 'phy'))) next.mixed = true
  }
  if (request.kind === 'infused-damage' || request.kind === 'infused-reaction') {
    paid = { ...paid, classState: { ...paid.classState, infused: false } }
    if (request.kind === 'infused-damage') next.damage = totalDamage({ ...next.damage, expr: `${next.damage.expr}+10`, modifier: next.damage.modifier + 10 })
    else { next.reaction = { enemyId: primary!.id, difficulty: request.reactionDifficulty! + 3 }; notes.push(t('Difficoltà della sola reazione di {label}: {difficulty}; risolvila con il GM, senza modificare il modello', { label: primary!.label, difficulty: next.reaction.difficulty })) }
  }
  next = recomputeDamage(next)
  if (nextCombat && (choice.extraTargets || request.kind === 'chaos' || request.kind === 'assassin-death-strike' || request.kind === 'fire-aura')) {
    nextCombat = { ...nextCombat, adversaries: nextCombat.adversaries.map((a) => {
      if ((request.kind === 'chaos' || request.kind === 'assassin-death-strike') && a.id === primaryId) { notes.push(t('{label}: 1 PF aggiuntivo, senza riapplicare il danno ordinario', { label: a.label })); return { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + 1), defeated: a.hpMarked + 1 >= a.template.hp } }
      if (request.kind === 'fire-aura' && a.id === primaryId) { notes.push(t('{fireOwnersCount} {v}: {fireOwnersCount2} Stress, senza ripetere il danno dell’attacco', { fireOwnersCount: fireOwners.length, v: fireOwners.length === 1 ? t('fonte Aura di Fuoco') : t('fonti Aura di Fuoco'), fireOwnersCount2: fireOwners.length })); return markAdversaryStress(a, fireOwners.length) }
      if (!choice.extraTargets || !ids.includes(a.id)) return a
      if (request.kind === 'water-pulse') return markAdversaryStress(a, 1)
      const hit = context.roll.crit || context.roll.total >= effectiveDifficulty(a)
      if (!hit) { notes.push(t('{label}: mancato con il tiro condiviso {total}', { label: a.label, total: context.roll.total })); return a }
      if (next.mixed) { notes.push(t('{label}: colpito; risolvi separatamente danni fisici e magici e relative resistenze al tavolo. Nessun PF automatico', { label: a.label })); return a }
      const result = resolveDamage({ amount: next.damage.total, ...effectiveThresholds(a), resistance: request.resistances?.[a.id] ?? 'none' })
      notes.push(t('{label}: stesso attacco {total}, {effectiveDamage} danni, {hp} PF', { label: a.label, total: context.roll.total, effectiveDamage: result.effectiveDamage, hp: result.hp }))
      const damaged = { ...a, hpMarked: Math.min(a.template.hp, a.hpMarked + result.hp), defeated: a.hpMarked + result.hp >= a.template.hp }
      const stress = result.effectiveDamage > 0 ? Number(owner.classState?.rangerFocus?.targetId === a.id) + Number(subclassOf(owner, 'ranger') === 'Apripista' && ['severe', 'massive'].includes(result.severity)) : 0
      return stress && !damaged.defeated ? markAdversaryStress(damaged, stress) : damaged
    }) }
    next.committed = true
  }
  next.notes = [...(context.notes ?? []), ...notes]
  if (nextCombat) nextCombat = { ...nextCombat, resolvedEventIds: [...(nextCombat.resolvedEventIds ?? []), eventId].slice(-200) }
  return { pcs: pcs.map((p) => p.id === paid.id ? paid : p), ...(nextCombat ? { combat: nextCombat } : {}), context: next, note: t('{name}: {name2}{v}; nessun nuovo evento di tiro azione', { name: owner.name, name2: choice.name, v: notes.length ? ` — ${notes.join('; ')}` : '' }) }
}
