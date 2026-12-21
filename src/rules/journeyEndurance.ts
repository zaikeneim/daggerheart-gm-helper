import type { Campaign, CampaignTracker, PC } from '../types.ts'
import { challengeAvailable } from './classRoll.ts'
import { enduranceHex, pcTrackerValue, type EnduranceDie } from './hopeFear.ts'
import { markStress } from './damage.ts'
import { pcsInPlay } from './party.ts'
import { isBeastbound, upgradeCount } from './companion.ts'
import type { Rng } from './dice.ts'
import { LAST_HP_MARKER } from './sessionLog.ts'
import { prepareFuryBonus, rollFuryDamage } from './umbraFury.ts'
import { t } from '../i18n/i18n.ts'

export interface EnduranceRequest { confirmed: boolean; dice: Record<string, EnduranceDie> }
export function travellingPcs(pcs: PC[], campaign: Pick<Campaign, 'adventures'>, tracker: CampaignTracker): PC[] {
  return pcsInPlay(pcs, campaign).filter((p) => !p.dead && pcTrackerValue(tracker, p.id) > 0)
}
/** Il tiro isolato del Dado Speranza non è un tiro azione: niente premi ordinari o costo del Lupo. */
export function resolveEnduranceTravel(pcs: PC[], campaign: Pick<Campaign, 'adventures'>, tracker: CampaignTracker, request: EnduranceRequest, eventId: string, rng: Rng = Math.random, damageCampaign?: Campaign): { pcs?: PC[]; tracker?: CampaignTracker; notes?: string[]; problem?: string } {
  const group = travellingPcs(pcs, campaign, tracker)
  if (pcsInPlay(pcs, campaign).some((p) => !p.dead && (!Number.isInteger(pcTrackerValue(tracker, p.id)) || pcTrackerValue(tracker, p.id) < 0 || pcTrackerValue(tracker, p.id) > 6))) return { problem: t('Valore di Resistenza fuori 0–6: correggi il tracciato prima di tirare.') }
  if (tracker.rule !== 'endurance' || !tracker.perPc || !eventId || !request.confirmed || !group.length) return { problem: t('Conferma l’ingresso in un nuovo esagono selvaggio con almeno un PG che abbia Resistenza attiva.') }
  if (Object.keys(request.dice).length !== group.length || group.some((p) => !request.dice[p.id] || (request.dice[p.id].sides === 20 && !challengeAvailable(p))) || Object.keys(request.dice).some((id) => !group.some((p) => p.id === id))) return { problem: t('Gruppo o Dado Speranza non più disponibili. Il d20 richiede Raccogliere la Sfida e al massimo due PF liberi.') }
  const bonuses = new Map<string, number>()
  for (const pc of group) {
    const scars = prepareFuryBonus(pc, damageCampaign, !!pc.hf?.wolfForm && pc.stressMarked + 1 >= pc.stressMax)
    if (scars.problem) return { problem: scars.problem }
    bonuses.set(pc.id, scars.bonus)
  }
  const result = enduranceHex(tracker.pcValues, group.map((p) => p.id), rng, request.dice)
  if (result.problem) return { problem: result.problem }
  const notes: string[] = []
  const next = pcs.map((pc) => {
    if (result.rolls[pc.id] === undefined) return pc
    let p = pc
    const line = `${pc.name}: d${request.dice[pc.id].sides} = ${result.rolls[pc.id]}`
    if (result.stress.includes(pc.id)) {
      const stress = markStress({ marked: pc.stressMarked, max: pc.stressMax }, 1)
      p = { ...pc, stressMarked: stress.stressMarked, hpMarked: Math.min(pc.hpMax, pc.hpMarked + stress.hpOverflow) }
      notes.push(t('{line} → 1 Stress{hpOverflow}', { line, hpOverflow: stress.hpOverflow ? t(' (Stress pieno: 1 PF)') : '' }))
      if (p.stressMarked === p.stressMax && p.hf?.wolfForm) {
        const fury = rollFuryDamage(p, bonuses.get(p.id) ?? 0, rng)
        p = { ...p, hf: { ...p.hf, wolfForm: false } }
        notes.push(fury.note)
      }
      if (p.hpMarked === p.hpMax && pc.hpMarked < pc.hpMax) {
        notes.push(t('{LAST_HP_MARKER}: scegli la mossa finale al tavolo', { LAST_HP_MARKER }))
        p = { ...p, beastform: null }
        if (isBeastbound(p) && p.companion && upgradeCount(p.companion, 'bonded')) p = { ...p, classState: { ...p.classState, companionBond: { id: `endurance:${eventId}:${p.id}`, used: false } } }
      }
    } else notes.push(t('{line} → Resistenza {values}', { line, values: result.values[pc.id] }))
    if (result.vulnerable.includes(pc.id)) p = { ...p, effects: [...(p.effects ?? []).filter((e) => e.id !== 'journey-endurance'), { id: 'journey-endurance', name: t('Resistenza in viaggio esaurita'), source: 'Resistenza in viaggio', expires: 'shortRest', conditions: ['vulnerable'] }] }
    return p
  })
  return { pcs: next, tracker: { ...tracker, pcValues: result.values }, notes }
}
