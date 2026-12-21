import type { Campaign, CampaignTracker, Combat, PC } from '../types.ts'
import { hopeMax } from '../store/core.ts'
import { FRAME_PRESETS, presetFor } from './campaign.ts'
import { rollDie, type Rng } from './dice.ts'
import { planIncomingDamage, resolveIncomingDamage, type IncomingDamagePlan, type IncomingDamageRequest } from './incomingDamage.ts'
import { sameText, t } from '../i18n/i18n.ts'

export interface WitheringRequest { confirmed: boolean; value?: number }
export const witheringAvailable = (campaign: Campaign) => presetFor(campaign.frame?.id) === FRAME_PRESETS['the-witherwild']

export function witheringTracker(campaign: Campaign): { tracker?: CampaignTracker; problem?: string } {
  if (!witheringAvailable(campaign)) return { problem: t('Adotta La Selva Avvizzente prima di risolverne la corruzione.') }
  const matches = campaign.trackers.filter((t) => sameText(t.name, 'Gettoni Avvizzimento'))
  const tracker = matches[0]
  if (matches.length !== 1 || !tracker?.id || campaign.trackers.filter((t) => t.id === tracker.id).length !== 1 || !tracker.perPc || tracker.min !== 0 || tracker.max !== null || tracker.sessionReset !== 'clearToFear' || tracker.rule || !tracker.pcValues || typeof tracker.pcValues !== 'object' || Array.isArray(tracker.pcValues)) return { problem: t('Serve un solo tracciato «Gettoni Avvizzimento», per PG, senza massimo, minimo 0 e conversione in Paura tra le sessioni. Verifica gli strumenti della campagna.') }
  return { tracker }
}

/** Il gettone dipende dalla gravità del danno, non dal numero di PF rimasti liberi. */
export function planWithering(campaign: Campaign, damage: IncomingDamagePlan | undefined, request: WitheringRequest): { tracker?: CampaignTracker; tokens?: number; problem?: string } {
  const found = witheringTracker(campaign)
  if (!found.tracker) return found
  if (request.confirmed !== true || !damage || !['severe', 'massive'].includes(damage.result.severity)) return { problem: t('Conferma un avversario o ambiente Avvizzito e un danno Grave dopo le riduzioni di gravità.') }
  if (request.value !== undefined && (!Number.isSafeInteger(request.value) || request.value < 1 || request.value > 12)) return { problem: t('Il Dado Paura della corruzione richiede un risultato intero da 1 a 12.') }
  const pc = damage.target, current = found.tracker.pcValues[pc.id] ?? 0
  if (!Number.isSafeInteger(current) || current < 0 || !Number.isSafeInteger(current + 1)) return { problem: t('Gettoni Avvizzimento non validi: correggi il tracciato prima di applicare il danno.') }
  if (!Number.isSafeInteger(pc.scars) || pc.scars < 0 || pc.scars > 6 || !Number.isSafeInteger(pc.hope) || pc.hope < 0 || !Number.isSafeInteger(hopeMax(pc))) return { problem: t('Cicatrici o Speranza non valide: verifica la scheda prima della corruzione.') }
  return { tracker: found.tracker, tokens: current + 1 }
}

/** Danno, gettone e possibile cicatrice sono una sola proposta; ogni controllo precede i dadi. */
export function resolveWitheringDamage(pcs: PC[], combat: Combat | null, campaign: Campaign, damage: IncomingDamageRequest, request: WitheringRequest, makeId: () => string, rng: Rng = Math.random): ReturnType<typeof resolveIncomingDamage> & { campaign?: Campaign } {
  if (combat?.resolvedEventIds?.includes(`incoming:${damage.id}`)) return { problem: t('Questo danno è già stato applicato.') }
  const evaluated = planIncomingDamage(pcs, combat, damage, true)
  if (!evaluated.plan) return { problem: evaluated.problem }
  const prepared = planWithering(campaign, evaluated.plan, request)
  if (!prepared.tracker || prepared.tokens === undefined) return { problem: prepared.problem }
  const result = resolveIncomingDamage(pcs, combat, damage, makeId, rng)
  if (!result.pcs) return result
  const value = request.value ?? rollDie(12, rng), scar = value <= prepared.tokens
  const targetId = evaluated.plan.target.id
  let note = t('{note}; Avvizzimento: {tokens} gettoni, Dado Paura {value}; {scar}', { note: result.note, tokens: prepared.tokens, value, scar: scar ? t('cicatrice e gettoni azzerati: descrivi il cambiamento permanente') : t('nessuna cicatrice') })
  const next = result.pcs.map((pc) => {
    if (pc.id !== targetId || !scar) return pc
    const changed = { ...pc, scars: Math.min(6, pc.scars + 1) }
    if (hopeMax(changed) === 0) note += t('; perso l’ultimo spazio Speranza: il viaggio del personaggio finisce, concordatene l’esito al tavolo')
    return { ...changed, hope: Math.min(changed.hope, hopeMax(changed)) }
  })
  return { ...result, pcs: next, campaign: { ...campaign, trackers: campaign.trackers.map((t) => t.id === prepared.tracker!.id ? { ...t, pcValues: { ...t.pcValues, [targetId]: scar ? 0 : prepared.tokens! } } : t) }, note }
}
