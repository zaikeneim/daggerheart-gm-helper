import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { HF_ROLL_FEATURE_COST, hfHopeFeatureOwners, resolveHfHopeFeature, type HfFailureContext, type HfFailureRequest } from '../../rules/hfHopeFeatures.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { runDomainAction } from '../../store/domainActions.ts'
import type { DualityResult } from '../../rules/dice.ts'
import { t } from '../../i18n/i18n.ts'

export function HfFailureCorrection({ context, blockedReason, onResolved }: { context: HfFailureContext; blockedReason?: string; onResolved: (roll: DualityResult) => void }) {
  const pcs = useStore((s) => s.pcs), campaign = useStore((s) => s.campaign)
  const owners = hfHopeFeatureOwners(pcsInPlay(pcs, campaign), context.actorId, context.reaction, context.roll, context.trait)
  const [selection, setSelection] = useState(''), [confirmed, setConfirmed] = useState(false), [rangeConfirmed, setRangeConfirmed] = useState(false)
  const [physical, setPhysical] = useState(false), [hope, setHope] = useState(''), [fear, setFear] = useState(''), [adv, setAdv] = useState(''), [problem, setProblem] = useState('')
  const [stamp] = useState(rollCommandStamp)
  const owner = owners.find((p) => `${p.kind}:${p.id}` === selection)
  if (!context.applied || !owners.length) return null
  const apply = () => {
    if (!owner) return
    const changed = rollCommandProblem(stamp)
    if (blockedReason || changed) return setProblem(blockedReason ?? changed!)
    let corrected: DualityResult | undefined
    const error = runDomainAction((s) => {
      if (s.lastRoll?.ts !== context.rollStamp) return { problem: t('Questo non è più il tiro corrente.') }
      const request: HfFailureRequest = { ownerId: owner.id, kind: owner.kind, confirmed, rangeConfirmed, ...(owner.kind === 'patron-boon' && physical ? { table: { hope: Number(hope), fear: Number(fear), advantageDie: Number(adv) } } : owner.kind === 'nimble-fingers' && physical ? { table: { hope: Number(hope) } } : {}) }
      const result = resolveHfHopeFeature(s.pcs, pcsInPlay(s.pcs, s.campaign), context, request, undefined, s.campaign)
      corrected = result.roll
      return { ...result, ...(result.roll && s.lastRoll ? { lastRoll: { ...s.lastRoll, total: result.roll.total, hope: result.roll.hope, fear: result.roll.fear, kind: result.roll.crit ? 'crit' as const : result.roll.withHope ? 'hope' as const : 'fear' as const, label: result.roll.success ? result.roll.crit ? t('Successo critico') : result.roll.withHope ? t('Successo con Speranza') : t('Successo con Paura') : result.roll.withHope ? t('Fallimento con Speranza') : t('Fallimento con Paura') } } : {}) }
    })
    setProblem(error ?? '')
    if (!error && corrected) onResolved(corrected)
  }
  return <details><summary>{t('Privilegi Speranza · rettifica del tiro')}</summary><div className="stack tight">
    <label>{t('Privilegio e possessore')}<select aria-label={t('Privilegio e possessore')} value={selection} onChange={(e) => { setSelection(e.target.value); setConfirmed(false); setRangeConfirmed(false); setProblem('') }}><option value="">{t('Scegli…')}</option>{owners.map((p) => <option key={`${p.kind}:${p.id}`} value={`${p.kind}:${p.id}`}>{pcs.find((pc) => pc.id === p.id)?.name} · {p.name} · {t('{HF_ROLL_FEATURE_COST} Speranze', { HF_ROLL_FEATURE_COST: HF_ROLL_FEATURE_COST[p.kind] })}</option>)}</select></label>
    {(owner?.kind === 'patron-boon' || owner?.kind === 'nimble-fingers') && <><label><input type="checkbox" checked={physical} onChange={(e) => setPhysical(e.target.checked)} />{t('Dadi del rilancio al tavolo')}</label>{physical && <div className="row"><label>{t('Speranza del rilancio')}<input aria-label={t('Speranza del rilancio')} type="number" min={1} max={context.roll.hopeSides ?? 12} value={hope} onChange={(e) => setHope(e.target.value)} /></label>{owner.kind !== 'nimble-fingers' && <label>{t('Paura del rilancio')}<input aria-label={t('Paura del rilancio')} type="number" min={1} max={context.roll.fearSides ?? 12} value={fear} onChange={(e) => setFear(e.target.value)} /></label>}{owner.kind !== 'nimble-fingers' && <label>{t('D6 vantaggio del rilancio')}<input aria-label={t('D6 vantaggio del rilancio')} type="number" min={1} max={6} value={adv} onChange={(e) => setAdv(e.target.value)} /></label>}</div>}</>}
    <label><input type="checkbox" checked={rangeConfirmed} onChange={(e) => setRangeConfirmed(e.target.checked)} />{t('Confermo portata, consenso e bersaglio del privilegio')}</label>
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{owner?.kind === 'nimble-fingers' ? t('Confermo tiro di Astuzia, 2 Speranze e conseguenze non ancora risolte') : t('Confermo fallimento definitivo, 3 Speranze e conseguenze non ancora risolte')}</label>
    <button disabled={!owner || !confirmed || !rangeConfirmed || !!blockedReason} onClick={apply}>{t('Paga e rettifica lo stesso tiro')}</button>
    {blockedReason && <small>{blockedReason}</small>}{problem && <p role="alert">{problem}</p>}
  </div></details>
}
