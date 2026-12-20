import type { PC } from '../types.ts'
import type { CooperationMode } from './cooperation.ts'
import { outcomeOf, type DualityResult } from './dice.ts'
import { consumeFearConversion, type FearConversionChoice } from './fearConversion.ts'
import { t } from '../i18n/i18n.ts'

export interface CooperationConversion { actorId: string; choice: FearConversionChoice; confirmed: boolean }
export interface CooperationSettlementOptions { swapHelperId?: string; conversions?: CooperationConversion[]; eligibleIds?: string[]; /** Fardello della Divinità per ciascun Semidio che ha fallito */ burdens?: Record<string, 'stress' | 'fear'>; /** Colpo Preciso dell'Assassino sul tiro tenuto fallito */ trueStrikeId?: string }

/** Dopo gli scambi dei dadi, prima di premi, scadenze e conseguenze. Nessuna scrittura o RNG. */
export function settleCooperativeConversions(pcs: PC[], mode: CooperationMode, actorIds: string[], rolls: DualityResult[], chosen: number, options: CooperationSettlementOptions): { pcs?: PC[]; rolls?: DualityResult[]; notes?: string[]; problem?: string } {
  const choices = options.conversions ?? [], eligible = options.eligibleIds ?? pcs.map((p) => p.id)
  if (new Set(eligible).size !== eligible.length || new Set(pcs.map((p) => p.id)).size !== pcs.length || eligible.some((id) => !pcs.some((p) => p.id === id)) || actorIds.some((id) => !eligible.includes(id))) return { problem: t('Gruppo in gioco non valido o partecipante escluso: prepara nuovamente il tiro.') }
  const allowed = mode === 'tag' ? [actorIds[chosen]] : mode === 'help' ? [actorIds[0]] : actorIds
  if (!Array.isArray(choices) || choices.length > allowed.length || new Set(choices.map((c) => c?.actorId)).size !== choices.length || choices.some((c) => !c || !c.choice || !allowed.includes(c.actorId))) return { problem: t('Conversione duplicata o non pertinente: nel Combinato scegli soltanto il tiro tenuto, in Aiuto soltanto il beneficiario.') }
  let next = pcs
  const final = [...rolls], notes: string[] = []
  for (const selection of choices) {
    const index = actorIds.indexOf(selection.actorId), roll = final[index]
    // Una scelta condizionale divenuta superflua non consuma un utilizzo.
    if (roll.withHope || roll.crit) continue
    const result = consumeFearConversion(next, next.filter((p) => eligible.includes(p.id)), selection.actorId, selection.choice, selection.confirmed, true)
    if (!result.pcs) return { problem: result.problem }
    next = result.pcs
    final[index] = { ...roll, withHope: true, outcome: roll.success === undefined ? undefined : outcomeOf(roll.success, true, false) }
    if (result.note) notes.push(`${pcs.find((p) => p.id === selection.actorId)!.name}: ${result.note}`)
  }
  return { pcs: next, rolls: final, notes }
}
