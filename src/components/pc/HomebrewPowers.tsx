import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useState } from 'react'
import type { PC } from '../../types.ts'
import { useStore } from '../../store/useStore.ts'
import { applyHomebrewPower, homebrewPowers } from '../../rules/homebrew.ts'
import { t } from '../../i18n/i18n.ts'

export function HomebrewPowers({ pc, compact = false }: { pc: PC; compact?: boolean }) {
  const classes = useStore((s) => s.customClasses), [problem, setProblem] = useState(''), [confirmed, setConfirmed] = useState(false)
  const all = homebrewPowers(pc, classes).filter((p) => p.stage || p.feature.costs || p.feature.uses), powers = compact ? all.filter((p) => p.active) : all
  if (!powers.length) return null
  return <details className="stack" aria-label={t('Privilegi homebrew{compact} di {name}', { compact: compact ? ' rapidi' : '', name: pc.name })} open={compact ? undefined : true}><summary>{t('Privilegi homebrew · {powersCount}', { powersCount: powers.length })}</summary><div className="stack tight"><small>{t('Le capacità strutturate seguono lo stadio acquisito. Il pulsante paga solo costi e utilizzi: effetto e presupposti restano da risolvere al tavolo.')}</small><label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo momento e presupposti dei privilegi homebrew')}</label>
    {powers.map((p) => <article className={`callout ${p.active ? '' : 'muted'}`} key={p.id}><b>{p.feature.name || t('Privilegio senza nome')}</b><small> · {p.source}{p.active ? '' : t(' · non acquisito')}</small>{!compact && p.feature.text && <p className="pre-wrap">{p.feature.text}</p>}{(p.feature.costs || p.feature.uses || p.hope) && <><small>{t('Costi:')}{' '}{p.feature.costs?.hope ?? (p.hope ? 3 : 0)}{' '}{t('Speranza · {n} Stress · {n2} Armatura', { n: p.feature.costs?.stress ?? 0, n2: p.feature.costs?.armor ?? 0 })}{p.feature.uses ? t(' · {n}/{uses} usi · ricarica {n2}', { n: pc.resources?.find((r) => r.id === p.id)?.current ?? p.feature.uses, uses: p.feature.uses, n2: p.feature.refresh ?? 'manual' }) : ''}</small><button className="small" disabled={!confirmed || !p.active} onClick={() => { const s = useStore.getState(), fresh = s.pcs.find((x) => x.id === pc.id); if (!fresh) return; const changed = rollCommandProblem(rollCommandStamp()); if (changed) return setProblem(changed); const result = applyHomebrewPower(fresh, s.customClasses, p.id, confirmed, undefined, s.campaign); if (!result.pc) return setProblem(result.problem!); s.updatePc(pc.id, result.pc); s.addLog('note', result.note!); setProblem('') }}>{t('Paga costi e uso ·')}{' '}{p.feature.name || t('Privilegio senza nome')}</button></>}</article>)}
    {problem && <p role="alert">{problem}</p>}
  </div></details>
}
