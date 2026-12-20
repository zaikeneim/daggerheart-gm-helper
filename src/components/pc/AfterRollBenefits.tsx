import { useState } from 'react'
import type { PC } from '../../types.ts'
import { subclassOf } from '../../rules/classAccess.ts'
import type { RollBenefit } from '../../rules/classBenefits.ts'
import { t } from '../../i18n/i18n.ts'

export function AfterRollBenefits({ pc, magic, primalUsed, onUse }: { pc: PC; magic: boolean; primalUsed: boolean; onUse: (kind: RollBenefit, confirmed: boolean, value?: number) => string | null }) {
  const [confirmed, setConfirmed] = useState(false), [value, setValue] = useState<number | ''>(''), [problem, setProblem] = useState(''), [poetUsed, setPoetUsed] = useState(false)
  const poet = subclassOf(pc, 'bard') === 'Oratore', primal = magic && subclassOf(pc, 'sorcerer') === 'Potere Primordiale'
  if (!poet && !primal) return null
  const apply = (kind: RollBenefit) => { const error = onUse(kind, confirmed, value === '' ? undefined : value); setProblem(error ?? ''); if (!error && kind === 'poet') setPoetUsed(true) }
  return <details><summary>{t('Capacità dopo il tiro azione')}</summary><div className="stack tight">
    <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo presupposti: azione sociale del Bardo o magia del Primordiale')}</label>
    {poet && <><label className="field">{t('d4 di Cuore di Poeta (vuoto: app)')}<input type="number" min={1} max={4} value={value} onChange={(e) => setValue(e.target.value ? Number(e.target.value) : '')} /></label><button className="small" disabled={!confirmed || poetUsed} onClick={() => apply('poet')}>{t('Cuore di Poeta · 1 Speranza, +d4 al totale')}</button></>}
    {primal && <><small>{t('Una sola scelta di Manipolare per la magia: risultato, portata, dado danni oppure bersaglio.')}</small><div className="row"><button className="small" disabled={!confirmed || primalUsed} onClick={() => apply('primal-result')}>{t('Manipolare · 1 Stress, +2 al totale')}</button><button className="small" disabled={!confirmed || primalUsed} onClick={() => apply('primal-range')}>{t('Manipolare · 1 Stress, portata +1')}</button></div></>}
    {problem && <p role="alert">{problem}</p>}
  </div></details>
}
