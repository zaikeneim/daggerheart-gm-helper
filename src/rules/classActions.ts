import type { Combat, PC, PcResource } from '../types.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { classStage, isUnstoppable, rallySides } from './classState.ts'
import { pcStats } from './equipment.ts'
import { MAX_HOPE } from './constants.ts'
import { companionHopeBonus, companionStressMax, companionTakesHit, isBeastbound, upgradeCount } from './companion.ts'
import { rollDie } from './dice.ts'
import { addSlayerDie, focusTarget, isSlayer, slayerCapacity, slayerPool } from './coreTactics.ts'
import { corePower, type CorePowerRequest } from './corePowers.ts'
import { markAdversaryStress } from './adversaryEffects.ts'
import { cursedActionProblem } from './pcAction.ts'
import { spendPcCosts } from './pcCosts.ts'
import { t } from '../i18n/i18n.ts'

export type ClassAction =
  | { kind: 'corePower'; request: CorePowerRequest }
  | { kind: 'rally'; targets: string[]; boons?: Record<string, 'hope' | 'stress'> }
  | { kind: 'rallySpend'; dieId: string; purpose: 'stress' | 'roll' | 'damage'; tableValue?: number; hopeCost?: number }
  | { kind: 'prayerInit'; values?: number[] }
  | { kind: 'prayerSpend'; dieIds: string[]; targetId: string; purpose: 'hope' | 'roll' | 'damage' }
  | { kind: 'unstoppable' }
  | { kind: 'advanceUnstoppable'; hitId: string }
  | { kind: 'endUnstoppable' }
  | { kind: 'companionComfort'; benefit: 'hope' | 'stress' }
  | { kind: 'companionHit'; armored?: boolean }
  | { kind: 'companionBond'; eventId: string; values?: number[] }
  | { kind: 'companionSuccess'; rollId: string }
  | { kind: 'eloquentRest'; targetId: string }
  | { kind: 'mysterySign'; number: number }
  | { kind: 'mysteryReward'; rollId: string; hope: number; fear: number; benefit: 'hope' | 'stress' }
  | { kind: 'cloak'; active: boolean; shadowStep?: boolean }
  | { kind: 'rawPower'; cardId: string; benefit: 'hope' | 'damage' }
  | { kind: 'focusEnd' }
  | { kind: 'focusHit'; targetId: string; hitId: string; severe?: boolean }
  | { kind: 'slayerGain'; rollId: string }
  | { kind: 'slayerSpend'; count: number; values?: number[]; rerollOnes?: boolean; deferRoll?: boolean }
  | { kind: 'tacticDamage'; slayerCount: number; rallyId?: string; rerollOnes?: boolean; ruthless?: boolean }
export interface ClassActionResult { problem?: string; value?: number; sides?: number }
export interface ClassChange extends ClassActionResult { pcs?: PC[]; combat?: Combat; note?: string }
export const CORE_COUNTER = { rally: 'core:rally', prayer: 'core:prayer', unstoppable: 'core:unstoppable', comfort: 'core:companion-comfort', eloquent: 'core:eloquent', rawPower: 'core:raw-power' } as const
export function classUses(pc: PC, id: string): number {
  return pc.resources?.find((r) => r.id === id)?.current ?? 1
}
function spendUse(pc: PC, id: string, name: string, refresh: PcResource['refresh']): PC | null {
  const resources = pc.resources ?? []
  if (classUses(pc, id) < 1) return null
  const old = resources.find((r) => r.id === id)
  const next: PcResource = old ? { ...old, current: old.current - 1 } : { id, name, source: 'Privilegio core', max: 1, current: 0, refresh }
  return { ...pc, resources: [...resources.filter((r) => r.id !== id), next] }
}
const gainHope = (pc: PC, n: number): PC => ({ ...pc, hope: Math.min(Math.max(0, MAX_HOPE - pc.scars) + companionHopeBonus(pc), pc.hope + n) })

export function prayerSetup(pc: PC): { count: number; extra: number } {
  const trait = pc.multiclass?.classId === 'seraph' ? pc.multiclass.spellcastTrait : pc.multiclass?.originalSpellcastTrait ?? pc.spellcastTrait
  const count = Math.max(0, Math.min(30, Math.trunc(pcStats(pc).traits[trait || 'strength'])))
  const devoted = subclassOf(pc, 'seraph') === 'Emissario Divino' && classStage(pc, 'seraph') !== 'foundation' && count > 0
  return { count, extra: devoted ? 1 : 0 }
}

/** Operazione pura: valida e produce tutti i destinatari prima che lo store scriva. */
export function classAction(pcs: PC[], id: string, action: ClassAction, makeId: () => string, rng: () => number = Math.random, combat?: Combat | null): ClassChange {
  const owner = pcs.find((p) => p.id === id)
  if (!owner) return { problem: t('Personaggio non trovato.') }
  const blocked = cursedActionProblem(owner)
  if (blocked && !(action.kind === 'cloak' && action.active === false) && !['corePower', 'advanceUnstoppable', 'endUnstoppable', 'companionHit', 'companionBond', 'companionSuccess', 'focusEnd', 'focusHit', 'slayerGain', 'mysteryReward'].includes(action.kind)) return { problem: blocked }
  let next = owner
  const changed = new Map<string, PC>()
  const finish = (note: string, result: ClassActionResult = {}): ClassChange => ({ pcs: pcs.map((p) => changed.get(p.id) ?? (p.id === id ? next : p)), note, ...result })
  switch (action.kind) {
    case 'corePower': return corePower(pcs, id, action.request, rng, combat)
    case 'tacticDamage': {
      if (!Number.isSafeInteger(action.slayerCount) || action.slayerCount < 0) return { problem: t('Numero di dadi non valido.') }
      if (action.ruthless && (subclassOf(owner, 'ranger') !== 'Apripista' || owner.stressMarked >= owner.stressMax)) return { problem: t('Predatore Spietato richiede uno Stress libero e la sottoclasse Apripista.') }
      let sides: number | undefined
      if (action.slayerCount) {
        const spent = classAction([next], id, { kind: 'slayerSpend', count: action.slayerCount, rerollOnes: action.rerollOnes, deferRoll: true }, makeId, rng)
        if (spent.problem) return spent
        next = spent.pcs![0]
      }
      if (action.rallyId) {
        const spent = classAction([next], id, { kind: 'rallySpend', dieId: action.rallyId, purpose: 'damage' }, makeId, rng)
        if (spent.problem) return spent
        next = spent.pcs![0]; sides = spent.sides
      }
      if (action.ruthless) next = { ...next, stressMarked: next.stressMarked + 1 }
      return finish(t('{name}: risorse del danno confermate ({v})', { name: owner.name, v: [action.slayerCount && `${action.slayerCount} d6 Sterminatore`, sides && `A Raccolta d${sides}`, action.ruthless && 'Predatore Spietato: 1 Stress, +1 Competenza'].filter(Boolean).join('; ') }), { sides })
    }
    case 'focusEnd':
      next = { ...owner, classState: { ...owner.classState, rangerFocus: null } }
      return finish(t('{name}: termina il Focus (conferma del GM)', { name: owner.name }))
    case 'focusHit': {
      const target = combat?.adversaries.find((a) => a.id === action.targetId && !a.defeated)
      const focused = focusTarget(owner, combat)?.id === action.targetId
      const severe = action.severe && subclassOf(owner, 'ranger') === 'Apripista'
      if (!target || !action.hitId || action.hitId === owner.classState?.focusDamageId || (!focused && !severe)) return { problem: t('Bersaglio non disponibile, danno già registrato o beneficio non pertinente.') }
      const amount = Number(focused) + Number(!!severe)
      next = { ...owner, classState: { ...owner.classState, focusDamageId: action.hitId } }
      return { ...finish(t('{name}: danni confermati a {label}, {amount} Stress ({v})', { name: owner.name, label: target.label, amount, v: [focused && 'Focus', severe && 'Predatore Spietato'].filter(Boolean).join(' + ') })), combat: { ...combat!, adversaries: combat!.adversaries.map((a) => a.id === target.id ? markAdversaryStress(a, amount) : a) } }
    }
    case 'slayerGain': {
      if (!isSlayer(owner) || !action.rollId || owner.classState?.slayerRewardId === action.rollId || slayerPool(owner) >= slayerCapacity(owner)) return { problem: t('Non puoi conservare un altro Dado dello Sterminatore.') }
      next = addSlayerDie(owner)
      next = { ...next, classState: { ...next.classState, slayerRewardId: action.rollId } }
      return finish(t('{name}: conserva un d6 dello Sterminatore al posto della Speranza del tiro', { name: owner.name }))
    }
    case 'slayerSpend': {
      if (!Number.isSafeInteger(action.count) || action.count < 1 || action.count > slayerPool(owner)) return { problem: t('Dadi dello Sterminatore insufficienti: nessuno speso.') }
      if (action.values && (action.values.length !== action.count || action.values.some((v) => !Number.isInteger(v) || v < 1 || v > 6))) return { problem: t('Inserisci un valore da 1 a 6 per ciascun dado.') }
      if (action.rerollOnes && (!isSlayer(owner) || classStage(owner, 'warrior') === 'foundation')) return { problem: t('Il rilancio degli 1 richiede la Specializzazione.') }
      const paid = action.rerollOnes ? spendUse(owner, 'core:slayer-reroll', t('Rilancio dello Sterminatore'), 'longRest') : owner
      if (!paid) return { problem: t('Rilancio già usato: serve un riposo lungo.') }
      const rolls = action.deferRoll ? [] : action.values ? [...action.values] : Array.from({ length: action.count }, () => rollDie(6, rng))
      if (action.rerollOnes) for (let i = 0; i < rolls.length; i++) if (rolls[i] === 1) rolls[i] = rollDie(6, rng)
      next = { ...paid, classState: { ...paid.classState, slayerDice: slayerPool(owner) - action.count } }
      return finish(t('{name}: spende {count} d6 dello Sterminatore [{v}]{rerollOnes}', { name: owner.name, count: action.count, v: rolls.join(', '), rerollOnes: action.rerollOnes ? t(', rilanciati gli 1') : '' }), { value: rolls.reduce((a, b) => a + b, 0) })
    }
    case 'rally': {
      if (!hasClass(owner, 'bard')) return { problem: t('Serve il privilegio del Bardo.') }
      const targets = [...new Set([owner.id, ...action.targets])]
      if (targets.some((key) => !pcs.some((p) => p.id === key))) return { problem: t('Un alleato non è più disponibile.') }
      const paid = spendUse(owner, CORE_COUNTER.rally, t('Chiamata A Raccolta'), 'session')
      if (!paid) return { problem: t('Chiamata A Raccolta già usata in questa sessione.') }
      next = paid
      const maestro = subclassOf(owner, 'bard') === 'Trovatore' && classStage(owner, 'bard') !== 'foundation'
      for (const key of targets) {
        let target = key === id ? next : pcs.find((p) => p.id === key)!
        const rallyDice = [...(target.classState?.rallyDice ?? []).filter((d) => d.fromId !== id), { id: makeId(), fromId: id, sides: rallySides(owner) }]
        target = { ...target, classState: { ...target.classState, rallyDice } }
        if (maestro && key !== id && action.boons?.[key] === 'hope') target = gainHope(target, 1)
        if (maestro && key !== id && action.boons?.[key] === 'stress') target = { ...target, stressMarked: Math.max(0, target.stressMarked - 1) }
        changed.set(key, target)
      }
      return finish(t('{name}: assegna A Raccolta d{rallySides} a {v}', { name: owner.name, rallySides: rallySides(owner), v: targets.map((key) => pcs.find((p) => p.id === key)!.name).join(', ') }))
    }
    case 'rallySpend': {
      const die = owner.classState?.rallyDice?.find((d) => d.id === action.dieId)
      if (!die) return { problem: t('Il Dado A Raccolta è già stato speso.') }
      const hopeCost = action.hopeCost ?? 0
      if (!Number.isSafeInteger(hopeCost) || hopeCost < 0 || hopeCost > owner.hope) return { problem: t('Speranza insufficiente per le Esperienze: nessun dado speso.') }
      if (action.tableValue !== undefined && (!Number.isInteger(action.tableValue) || action.tableValue < 1 || action.tableValue > die.sides)) return { problem: t('Valore del dado non valido.') }
      const paid = spendPcCosts(owner, { hope: hopeCost }, 0)
      if (!paid.pc) return { problem: paid.problem }
      next = { ...paid.pc, classState: { ...owner.classState, rallyDice: owner.classState!.rallyDice!.filter((d) => d.id !== die.id) } }
      const value = action.purpose === 'stress' ? action.tableValue ?? rollDie(die.sides, rng) : undefined
      if (value !== undefined) next = { ...next, stressMarked: Math.max(0, next.stressMarked - value) }
      return finish(t('{name}: spende A Raccolta d{sides}{value}{hopeCost}', { name: owner.name, sides: die.sides, value: value !== undefined ? t(' (tira {value}, libera {min} Stress)', { value, min: Math.min(owner.stressMarked, value) }) : t(' per il tiro {purpose}', { purpose: action.purpose === 'damage' ? 'danni' : 'azione/reazione' }), hopeCost: hopeCost ? t(', {hopeCost} Speranza per le Esperienze', { hopeCost }) : '' }), { sides: die.sides, ...(value !== undefined ? { value } : {}) })
    }
    case 'prayerInit': {
      if (!hasClass(owner, 'seraph')) return { problem: t('Serve il privilegio del Consacrato.') }
      const paid = spendUse(owner, CORE_COUNTER.prayer, t('Preparazione Dadi Preghiera'), 'session')
      if (!paid) return { problem: t('I Dadi Preghiera sono già stati preparati in questa sessione.') }
      const { count, extra } = prayerSetup(owner)
      if (action.values && (action.values.length !== count + extra || action.values.some((n) => !Number.isInteger(n) || n < 1 || n > 4))) return { problem: t('Inserisci {count} valori di d4 (da 1 a 4).', { count: count + extra }) }
      const values = action.values ? [...action.values] : Array.from({ length: count + extra }, () => rollDie(4, rng))
      if (extra) values.splice(values.indexOf(Math.min(...values)), 1)
      next = { ...paid, classState: { ...paid.classState, prayerDice: values.map((value) => ({ id: makeId(), value })) } }
      return finish(t('{name}: prepara Dadi Preghiera [{v}]{extra}', { name: owner.name, v: values.join(', '), extra: extra ? t(', scartato il dado più basso') : '' }))
    }
    case 'prayerSpend': {
      if (!hasClass(owner, 'seraph')) return { problem: t('Serve il privilegio del Consacrato.') }
      const target = pcs.find((p) => p.id === action.targetId)
      const ids = new Set(action.dieIds)
      const dice = owner.classState?.prayerDice ?? []
      if (!target || !ids.size || ids.size !== action.dieIds.length || [...ids].some((key) => !dice.some((d) => d.id === key))) return { problem: t('Dadi Preghiera o destinatario non disponibili.') }
      const value = dice.filter((d) => ids.has(d.id)).reduce((n, d) => n + d.value, 0)
      next = { ...owner, classState: { ...owner.classState, prayerDice: dice.filter((d) => !ids.has(d.id)) } }
      if (action.purpose === 'hope') changed.set(target.id, gainHope(target.id === id ? next : target, value))
      return finish(t('{name}: spende Preghiera {value} per {name2} ({purpose})', { name: owner.name, value, name2: target.name, purpose: action.purpose === 'hope' ? t('Speranza') : action.purpose === 'damage' ? t('riduzione danni in arrivo') : t('bonus al tiro già effettuato') }), { value })
    }
    case 'unstoppable': {
      if (!hasClass(owner, 'guardian')) return { problem: t('Serve il privilegio del Guardiano.') }
      if (isUnstoppable(owner)) return { problem: t('Inarrestabile è già attivo.') }
      const paid = spendUse(owner, CORE_COUNTER.unstoppable, t('Inarrestabile'), 'longRest')
      if (!paid) return { problem: t('Inarrestabile già usato: serve un riposo lungo.') }
      const sides = owner.level >= 5 ? 6 : 4
      next = { ...paid, classState: { ...paid.classState, unstoppable: { value: 1, sides } } }
      return finish(t('{name}: Inarrestabile 1/d{sides}', { name: owner.name, sides }))
    }
    case 'advanceUnstoppable': {
      if (!isUnstoppable(owner)) return { problem: t('Inarrestabile non è attivo.') }
      const die = owner.classState!.unstoppable!
      if (!action.hitId || die.lastHitId === action.hitId) return { problem: t('Questo tiro danni è già stato contato.') }
      const value = die.value + 1
      next = { ...owner, classState: { ...owner.classState, unstoppable: value > die.sides ? null : { ...die, value, lastHitId: action.hitId } } }
      return finish(t('{name}: danno con PF inflitti, Inarrestabile {value}', { name: owner.name, value: value > die.sides ? 'termina' : `${value}/d${die.sides}` }))
    }
    case 'endUnstoppable':
      next = { ...owner, classState: { ...owner.classState, unstoppable: null } }
      return finish(t('{name}: termina Inarrestabile', { name: owner.name }))
    case 'companionComfort': {
      const c = owner.companion
      if (!isBeastbound(owner) || !c || c.away || owner.dead || owner.hpMarked >= owner.hpMax || !upgradeCount(c, 'comfort')) return { problem: t('Conforto richiede il compagno presente, il suo addestramento e il PG in scena.') }
      const paid = spendUse(owner, CORE_COUNTER.comfort, t('Conforto del compagno'), 'rest')
      if (!paid) return { problem: t('Conforto già usato: serve un riposo.') }
      next = action.benefit === 'hope' ? gainHope(paid, 1) : { ...paid, stressMarked: Math.max(0, paid.stressMarked - 1), companion: { ...c, stressMarked: Math.max(0, c.stressMarked - 1) } }
      return finish(t('{name}: Conforto con {name2} ({benefit})', { name: owner.name, name2: c.name || t('il compagno'), benefit: action.benefit === 'hope' ? t('+1 Speranza') : t('entrambi liberano 1 Stress') }))
    }
    case 'companionHit': {
      const c = owner.companion
      if (!isBeastbound(owner) || !c || c.away) return { problem: t('Il compagno non è disponibile.') }
      if (action.armored) {
        if (!upgradeCount(c, 'armored') || owner.armorMarked >= pcStats(owner).armorScore) return { problem: t('Corazzato non disponibile o nessuna Casella Armatura libera.') }
        const paid = spendPcCosts(owner, { armor: 1 }, pcStats(owner).armorScore)
        if (!paid.pc) return { problem: paid.problem }
        next = paid.pc
      } else next = { ...owner, companion: companionTakesHit(c) }
      return finish(`${c.name || t('Il compagno')} di ${owner.name}: ${action.armored ? t('protetto con 1 Casella Armatura del PG') : t('segna 1 Stress{away}', { away: next.companion!.away ? t(', fuori scena fino al riposo') : '' })}`)
    }
    case 'companionBond': {
      const c = owner.companion, event = owner.classState?.companionBond
      if (!isBeastbound(owner) || !c || c.away || !upgradeCount(c, 'bonded') || owner.dead || owner.hpMarked < owner.hpMax || !event || event.used || event.id !== action.eventId) return { problem: t('Legame non disponibile per questo ultimo PF.') }
      const count = Math.max(0, companionStressMax(c) - c.stressMarked)
      if (!count) return { problem: t('Il compagno non ha Stress liberi per Legame.') }
      if (action.values && (action.values.length !== count || action.values.some((v) => !Number.isInteger(v) || v < 1 || v > 6))) return { problem: t('Inserisci {count} valori di d6 (da 1 a 6): nessuno Stress speso.', { count }) }
      const rolls = action.values ? [...action.values] : Array.from({ length: count }, () => rollDie(6, rng))
      const saved = rolls.includes(6)
      next = { ...owner, ...(saved ? { hpMarked: owner.hpMax - 1, unconscious: false } : {}), companion: { ...c, stressMarked: companionStressMax(c), away: true }, classState: { ...owner.classState, companionBond: { ...event, used: true, rolls } } }
      return finish(t('{name}: Legame [{v}], {saved}. {name2} marca {count} Stress ed esce di scena.', { name: owner.name, v: rolls.join(', '), saved: saved ? t('recupera l’ultimo PF e torna in scena') : t('nessun 6; resta da scegliere la mossa di morte'), name2: c.name || t('Il compagno'), count }))
    }
    case 'companionSuccess': {
      if (!isBeastbound(owner) || !owner.companion || owner.companion.away || !action.rollId || owner.classState?.companionSuccessId === action.rollId) return { problem: t('Successo del compagno già registrato o compagno non disponibile.') }
      next = { ...owner, classState: { ...owner.classState, companionFollowUp: true, companionSuccessId: action.rollId } }
      return finish(t('{name}: successo con Speranza del compagno; vantaggio sulla prossima azione solo se si basa su questo successo (conferma del GM)', { name: owner.name }))
    }
    case 'eloquentRest': {
      const target = pcs.find((p) => p.id === action.targetId)
      if (subclassOf(owner, 'bard') !== 'Oratore' || classStage(owner, 'bard') === 'foundation' || owner.dead || owner.unconscious || !target || target.id === id || target.dead) return { problem: t('Eloquente richiede l’Oratore specializzato e un alleato disponibile.') }
      const paid = spendUse(owner, CORE_COUNTER.eloquent, t('Eloquente'), 'session')
      if (!paid) return { problem: t('Eloquente già usato in questa sessione.') }
      next = paid
      changed.set(target.id, { ...target, effects: [...(target.effects ?? []), { id: makeId(), name: t('Mossa di interludio aggiuntiva'), source: `Eloquente di ${owner.name}`, expires: 'shortRest', conditions: [], restMoves: 1 }] })
      return finish(t('{name}: Eloquente concede a {name2} una mossa aggiuntiva al prossimo riposo', { name: owner.name, name2: target.name }))
    }
    case 'mysterySign': {
      if (!hasClass(owner, 'wizard') || !Number.isInteger(action.number) || action.number < 1 || action.number > 12) return { problem: t('Segni Misteriosi: scegli un numero da 1 a 12 per un Mago.') }
      if (owner.classState?.mysterySign && !owner.classState.mysterySignChange) return { problem: t('Il numero può cambiare dopo un riposo lungo.') }
      next = { ...owner, classState: { ...owner.classState, mysterySign: action.number, mysterySignChange: false } }
      return finish(t('{name}: Segni Misteriosi {number}', { name: owner.name, number: action.number }))
    }
    case 'mysteryReward': {
      if (!hasClass(owner, 'wizard') || !action.rollId || action.rollId === owner.classState?.mysteryRewardId || !owner.classState?.mysterySign || ![action.hope, action.fear].includes(owner.classState.mysterySign)) return { problem: t('Segni Misteriosi non disponibile o già applicato a questo tiro.') }
      next = { ...owner, classState: { ...owner.classState, mysteryRewardId: action.rollId } }
      next = action.benefit === 'hope' ? gainHope(next, 1) : { ...next, stressMarked: Math.max(0, next.stressMarked - 1) }
      return finish(t('{name}: Segni Misteriosi ({benefit})', { name: owner.name, benefit: action.benefit === 'hope' ? t('+1 Speranza') : t('libera 1 Stress') }))
    }
    case 'cloak': {
      if (!hasClass(owner, 'rogue')) return { problem: t('Ammantato richiede il Fuorilegge.') }
      if (action.shadowStep && (subclassOf(owner, 'rogue') !== 'Ombra Notturna' || owner.stressMarked >= owner.stressMax)) return { problem: t('Passo d’Ombra richiede la sottoclasse e uno Stress libero.') }
      next = { ...owner, stressMarked: owner.stressMarked + (action.shadowStep ? 1 : 0), classState: { ...owner.classState, cloaked: action.active, vanished: false } }
      return finish(`${owner.name}: ${action.shadowStep ? t('Passo d’Ombra (1 Stress), ') : ''}${action.active ? t('Ammantato (presupposti narrativi confermati dal GM)') : t('non più Ammantato')}`)
    }
    case 'rawPower': {
      if (!hasClass(owner, 'sorcerer')) return { problem: t('Il Potere Grezzo richiede lo Stregone.') }
      const card = owner.domainCards.find((d) => d.id === action.cardId && d.inLoadout && !d.permanentVault)
      if (!card || !Number.isSafeInteger(card.card.level) || card.card.level < 1 || card.card.level > 10) return { problem: t('Scegli una carta attiva valida da spostare in riserva.') }
      const paid = spendUse(owner, CORE_COUNTER.rawPower, t('Incanalare il Potere Grezzo'), 'longRest')
      if (!paid) return { problem: t('Potere Grezzo già usato: serve un riposo lungo.') }
      next = { ...paid, domainCards: paid.domainCards.map((d) => d.id === card.id ? { ...d, inLoadout: false } : d) }
      if (action.benefit === 'hope') next = gainHope(next, card.card.level)
      return finish(t('{name}: Potere Grezzo, {name2} in riserva ({benefit})', { name: owner.name, name2: card.card.name, benefit: action.benefit === 'hope' ? t('+{level} Speranza', { level: card.card.level }) : t('+{part} danni dell’incantesimo', { part: 2 * card.card.level }) }), { value: action.benefit === 'damage' ? 2 * card.card.level : card.card.level })
    }
  }
}
