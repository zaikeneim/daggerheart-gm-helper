import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { activeCoreCard, coreMasteryActive } from '../../rules/coreCardRules.ts'
import { coreCardLimitedUseProblem } from '../../rules/coreCardActions.ts'
import { resolveCoreMasteryArcana } from '../../rules/coreMasteryRoll.ts'
import type { HfFailureContext } from '../../rules/hfHopeFeatures.ts'
import type { DualityResult } from '../../rules/dice.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import { t } from '../../i18n/i18n.ts'

/** Padronanza dell’Arcano sul tiro appena registrato: scambia Speranza e Paura senza nuovi dadi, una volta per riposo. */
export function CoreMasteryArcanaCorrection({ context, blockedReason, onResolved }: { context: HfFailureContext; blockedReason?: string; onResolved: (roll: DualityResult) => void }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === context.actorId))
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState('')
  const [stamp] = useState(rollCommandStamp)
  if (!pc || !context.applied || context.roll.crit || !activeCoreCard(pc, 'arcanaTouched') || !coreMasteryActive(pc, 'Arcana')) return null
  const spent = coreCardLimitedUseProblem(pc, 'arcanaTouched', 'MasteryArcanaSwap')
  const apply = () => {
    const changed = rollCommandProblem(stamp)
    if (blockedReason || changed) return setProblem(blockedReason ?? changed!)
    let corrected: DualityResult | undefined
    const error = runDomainAction((s) => {
      if (s.lastRoll?.ts !== context.rollStamp) return { problem: t('Questo non è più il tiro corrente.') }
      const result = resolveCoreMasteryArcana(s.pcs, s.fear, context, `${context.id}:arcana`, confirmed)
      if (!result.pcs || !result.roll) return { problem: result.problem ?? t('Padronanza dell’Arcano non disponibile.') }
      corrected = result.roll
      const roll = result.roll
      return {
        pcs: result.pcs, fearDelta: (result.fear ?? s.fear) - s.fear, note: result.note,
        ...(s.lastRoll ? { lastRoll: { ...s.lastRoll, hope: roll.hope, fear: roll.fear, kind: roll.crit ? 'crit' as const : roll.withHope ? 'hope' as const : 'fear' as const } } : {}),
      }
    })
    setProblem(error ?? '')
    if (!error && corrected) onResolved(corrected)
  }
  return <details><summary>{t('Padronanza dell’Arcano · scambia Speranza e Paura')}</summary><div className="stack tight">
    <p className="muted">{t('Stesso tiro, stessi dadi e stesso totale: cambiano soltanto Speranza e Paura e le loro conseguenze ordinarie. Una volta per riposo.')}</p>
    {spent && <small>{spent}</small>}
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo lo scambio dei Dadi della Dualità di questo tiro')}</label>
    <button disabled={!confirmed || !!spent || !!blockedReason} onClick={apply}>{t('Scambia Speranza e Paura')}</button>
    {blockedReason && <small>{blockedReason}</small>}{problem && <p role="alert">{problem}</p>}
  </div></details>
}
