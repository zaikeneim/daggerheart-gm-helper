import type { PC, PcClassState, PcEvent } from '../types.ts'
import { hasClass, subclassOf } from './classAccess.ts'
import { classStage } from './leveling.ts'
export { classStage } from './leveling.ts'
import { cashSlayerDice } from './coreTactics.ts'
import { safeDreadSpellState } from './dreadSpellState.ts'

export interface PrayerSelection { ownerId: string; dieIds: string[] }
export function selectedPrayerValue(pcs: PC[], selection: PrayerSelection | null): number {
  const dice = pcs.find((p) => p.id === selection?.ownerId)?.classState?.prayerDice ?? []
  return dice.filter((d) => selection?.dieIds.includes(d.id)).reduce((n, d) => n + d.value, 0)
}

export function rallySides(pc: PC): 6 | 8 | 10 {
  return subclassOf(pc, 'bard') === 'Oratore' && classStage(pc, 'bard') === 'mastery' ? 10 : pc.level >= 5 ? 8 : 6
}
export function isUnstoppable(pc: PC): boolean {
  const die = pc.classState?.unstoppable
  return hasClass(pc, 'guardian') && !!die && die.value > 0 && die.value <= die.sides
}
export function classEvent(pc: PC, event: PcEvent): PC {
  if (!pc.classState) return pc
  const classState = { ...pc.classState }
  if (event === 'longRest') classState.mysterySignChange = true
  if (event === 'attack' && !classState.vanished) classState.cloaked = false
  if ((event === 'rollFear' || event === 'shortRest' || event === 'longRest') && classState.vanished) { classState.vanished = false; classState.cloaked = false }
  if (event === 'shortRest' || event === 'longRest') classState.channel = null
  if (event === 'longRest') classState.infused = false
  if (event === 'session') { classState.rallyDice = []; classState.prayerDice = [] }
  if (event === 'scene' || event === 'shortRest' || event === 'longRest') classState.unstoppable = null
  if (event === 'action' || event === 'scene' || event === 'shortRest' || event === 'longRest') classState.companionFollowUp = false
  if (event === 'shortRest' || event === 'longRest') classState.companionBond = null
  return event === 'session' ? cashSlayerDice({ ...pc, classState }) : { ...pc, classState }
}
export function safeClassState(raw: unknown): PcClassState {
  if (!raw || typeof raw !== 'object') return {}
  const x = raw as Partial<PcClassState>
  const text = (v: unknown) => typeof v === 'string' ? v.slice(0, 160) : ''
  const unique = <T extends { id: string }>(list: T[]) => list.filter((d, i) => list.findIndex((a) => a.id === d.id) === i)
  const rallyDice = Array.isArray(x.rallyDice) ? unique(x.rallyDice.slice(0, 30).filter((d) => d && typeof d.id === 'string' && typeof d.fromId === 'string' && [6, 8, 10].includes(d.sides)).map((d) => ({ id: text(d.id), fromId: text(d.fromId), sides: d.sides }))) : undefined
  const prayerDice = Array.isArray(x.prayerDice) ? unique(x.prayerDice.slice(0, 30).filter((d) => d && typeof d.id === 'string' && Number.isInteger(d.value) && d.value >= 1 && d.value <= 4).map((d) => ({ id: text(d.id), value: d.value }))) : undefined
  const u = x.unstoppable
  const unstoppable = u && [4, 6].includes(u.sides) && Number.isInteger(u.value) && u.value >= 1 && u.value <= u.sides ? { value: u.value, sides: u.sides, ...(u.lastHitId ? { lastHitId: text(u.lastHitId) } : {}) } : null
  const bond = x.companionBond
  const companionBond = bond && typeof bond.id === 'string' && typeof bond.used === 'boolean' && (bond.rolls === undefined || (Array.isArray(bond.rolls) && bond.rolls.length <= 6 && bond.rolls.every((v) => Number.isInteger(v) && v >= 1 && v <= 6))) ? { id: text(bond.id), used: bond.used, ...(bond.rolls ? { rolls: [...bond.rolls] } : {}) } : undefined
  const rangerFocus = x.rangerFocus && typeof x.rangerFocus.targetId === 'string' && typeof x.rangerFocus.label === 'string' ? { targetId: text(x.rangerFocus.targetId), label: text(x.rangerFocus.label) } : null
  const c = x.channel
  const channel = c && ['fire', 'earth', 'water', 'air'].includes(c.element) ? { element: c.element, aura: c.aura === true, allies: Array.isArray(c.allies) ? [...new Set(c.allies.filter((s): s is string => typeof s === 'string').slice(0, 30).map(text))] : [] } : null
  return {
    ...(x.dreadSpells !== undefined ? { dreadSpells: safeDreadSpellState(x.dreadSpells) ?? x.dreadSpells } : {}),
    ...(x.frontier !== undefined ? { frontier: x.frontier } : {}),
    ...(x.shotgun !== undefined ? { shotgun: x.shotgun } : {}),
    ...(x.channel !== undefined ? { channel } : {}),
    ...(typeof x.flying === 'boolean' ? { flying: x.flying } : {}),
    ...(typeof x.vanished === 'boolean' ? { vanished: x.vanished } : {}),
    ...(typeof x.infused === 'boolean' ? { infused: x.infused } : {}),
    ...(rallyDice ? { rallyDice } : {}), ...(prayerDice ? { prayerDice } : {}), ...(x.unstoppable !== undefined ? { unstoppable } : {}), ...(typeof x.companionFollowUp === 'boolean' ? { companionFollowUp: x.companionFollowUp } : {}), ...(typeof x.companionSuccessId === 'string' ? { companionSuccessId: text(x.companionSuccessId) } : {}), ...(companionBond ? { companionBond } : {}), ...(Number.isInteger(x.mysterySign) && x.mysterySign! >= 1 && x.mysterySign! <= 12 ? { mysterySign: x.mysterySign } : {}), ...(x.mysterySignChange === true ? { mysterySignChange: true } : {}), ...(typeof x.mysteryRewardId === 'string' ? { mysteryRewardId: text(x.mysteryRewardId) } : {}), ...(typeof x.cloaked === 'boolean' ? { cloaked: x.cloaked } : {}), ...(x.rangerFocus !== undefined ? { rangerFocus } : {}), ...(typeof x.focusDamageId === 'string' ? { focusDamageId: text(x.focusDamageId) } : {}), ...(Number.isSafeInteger(x.slayerDice) ? { slayerDice: Math.max(0, Math.min(30, x.slayerDice!)) } : {}), ...(typeof x.slayerRewardId === 'string' ? { slayerRewardId: text(x.slayerRewardId) } : {}),
  }
}
