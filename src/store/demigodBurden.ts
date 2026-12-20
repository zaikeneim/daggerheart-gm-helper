import type { PC } from '../types.ts'
import { MAX_FEAR, OUTCOME_LABEL } from '../rules/constants.ts'
import { outcomeOf, type DualityResult } from '../rules/dice.ts'
import { hfOf } from '../rules/hopeFear.ts'
import { pcsInPlay } from '../rules/party.ts'
import { rollCommandProblem, rollCommandStamp } from './rollCommandGuard.ts'
import { useStore } from './useStore.ts'

export interface DemigodBurdenContext {
  id: string
  actorId: string
  rollStamp: number
  roll: DualityResult
  applied: boolean
  demigodAtRoll: boolean
}

const PREFIX = 'hf:demigod-burden:'
export const demigodBurdenUsed = (pc: PC, id: string): boolean => !!pc.effects?.some((e) => e.id === `${PREFIX}${id}`)
const validTrack = (marked: number, max: number): boolean => Number.isSafeInteger(marked) && Number.isSafeInteger(max) && marked >= 0 && max >= 0 && marked <= max

/** Una sola conseguenza del fallimento confermato, anche per un tiro di reazione. */
export function resolveDemigodBurden(context: DemigodBurdenContext, choice: 'stress' | 'fear', confirmed: boolean): { roll?: DualityResult; problem?: string } {
  const fail = (problem: string) => ({ problem })
  const changed = rollCommandProblem(rollCommandStamp())
  if (changed) return fail(changed)
  const state = useStore.getState(), lastRoll = state.lastRoll
  if (!lastRoll || lastRoll.ts !== context.rollStamp) return fail('Questo non è più l’ultimo tiro: nessuna conseguenza applicata.')
  const owner = pcsInPlay(state.pcs, state.campaign).find((p) => p.id === context.actorId)
  if (!owner || !context.demigodAtRoll || hfOf(owner).transformation !== 'demigod') return fail('Serve il Semidio che ha effettuato il tiro, ancora nel gruppo attivo.')
  if (!context.id || !context.applied || context.roll.crit || context.roll.success === true) return fail('Serve un tiro fallito con le risorse applicate: nessuna conseguenza applicata.')
  if (!confirmed) return fail('Conferma il fallimento definitivo e la conseguenza non ancora risolta.')
  if (demigodBurdenUsed(owner, context.id)) return fail('Fardello della Divinità è già stato risolto per questo tiro.')
  if (choice !== 'stress' && choice !== 'fear') return fail('Scegli uno Stress oppure una Paura per il GM.')
  if (!validTrack(owner.stressMarked, owner.stressMax) || !validTrack(owner.hpMarked, owner.hpMax)) return fail('Stress o PF non validi: verifica la scheda prima di risolvere.')
  if (!Number.isSafeInteger(state.fear) || state.fear < 0 || state.fear > MAX_FEAR) return fail('Paura non valida: verifica il tracciato prima di risolvere.')

  const roll: DualityResult = { ...context.roll, success: false, outcome: outcomeOf(false, context.roll.withHope, false) }
  // Consuma prima il riferimento al tiro, così una seconda chiamata non ripete la conseguenza.
  // Marca e schermo condividono una scrittura; le azioni comuni applicano poi Stress o Paura.
  useStore.setState({
    pcs: state.pcs.map((p) => p.id === owner.id ? { ...p, effects: [
      ...(p.effects ?? []).filter((e) => !e.id.startsWith(PREFIX)),
      { id: `${PREFIX}${context.id}`, name: 'Fardello della Divinità · risolto', source: 'Hope & Fear', conditions: [], expires: 'action' },
    ] } : p),
    lastRoll: { ...lastRoll, label: OUTCOME_LABEL[roll.outcome!] },
  })
  const current = useStore.getState()
  if (choice === 'stress') current.markPc(owner.id, 'stress', 1, 'Fardello della Divinità')
  else current.changeFear(1, `${owner.name}: Fardello della Divinità`)
  return { roll }
}
