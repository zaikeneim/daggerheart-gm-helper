import type { Campaign, PC } from '../types.ts'
import { clearShaken, shaken } from './rollConditions.ts'
import { nauseated } from './terraIds.ts'
import { companionHopeBonus, isBeastbound, upgradeCount } from './companion.ts'
import { MAX_HOPE } from './constants.ts'
import { markStress } from './damage.ts'
import type { DualityResult, Rng } from './dice.ts'
import { applyPcEvent } from './effects.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { t } from '../i18n/i18n.ts'

/** Un esito ordinario per partecipanti già convalidati: uno o più attori, eventuali reazioni distinte. */
export function settleActionOutcome(paidPcs: PC[], actionIds: string[], reactionRolls: { id: string; roll: DualityResult }[], roll: DualityResult, rng: Rng = Math.random, campaign?: Campaign): { pcs?: PC[]; fear?: number; notes?: string[]; problem?: string } {
  const notes: string[] = [], furyBonuses = new Map<string, number>()
  for (const pc of paidPcs.filter((p) => actionIds.includes(p.id))) {
    const scars = prepareFuryBonus(pc, campaign, pc.hf?.transformation === 'werewolf' && !!pc.hf.wolfForm && roll.withHope && !roll.crit && pc.stressMarked + 1 >= pc.stressMax)
    if (scars.problem) return { problem: scars.problem }
    furyBonuses.set(pc.id, scars.bonus)
  }
  const pcs = paidPcs.map((original) => {
    const action = actionIds.includes(original.id), reaction = reactionRolls.find((r) => r.id === original.id)
    if (!action && !reaction) return original
    const r = action ? roll : reaction!.roll
    let p = original
    if (action) {
      if (r.withHope && shaken(p)) p = clearShaken(p)
      else if (r.withHope && !nauseated(p)) p = { ...p, hope: Math.min(Math.max(0, MAX_HOPE - p.scars) + companionHopeBonus(p), p.hope + 1) }
      const delta = (p.hf?.transformation === 'werewolf' && p.hf.wolfForm && r.withHope ? 1 : 0) - (r.crit && p.stressMarked > 0 ? 1 : 0)
      if (delta > 0) {
        const stress = markStress({ marked: p.stressMarked, max: p.stressMax }, delta)
        p = { ...p, stressMarked: stress.stressMarked, hpMarked: Math.min(p.hpMax, p.hpMarked + stress.hpOverflow) }
        if (p.hf?.transformation === 'werewolf' && p.hf.wolfForm && p.stressMarked >= p.stressMax) { const fury = rollFuryDamage(p, furyBonuses.get(p.id) ?? 0, rng); notes.push(fury.note); p = { ...p, hf: { ...p.hf, wolfForm: false } } }
        if (p.hpMarked >= p.hpMax && original.hpMarked < original.hpMax) { p.beastform = null; notes.push(t('{name}: ultimo PF, scegli una mossa finale', { name: p.name })); if (isBeastbound(p) && p.companion && upgradeCount(p.companion, 'bonded')) p.classState = { ...p.classState, companionBond: { id: `coop-${Date.now()}-${p.id}`, used: false } } }
      } else if (delta < 0) p = { ...p, stressMarked: Math.max(0, p.stressMarked + delta) }
      p = applyPcEvent(p, 'action')
    }
    return r.withHope ? p : applyPcEvent(p, 'rollFear')
  })
  return { pcs, fear: roll.withHope ? 0 : actionIds.length, notes }
}
