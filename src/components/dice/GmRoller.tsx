import { useState } from 'react'
import { rollD20, type D20Result } from '../../rules/dice.ts'
import { pcEvasion, useStore } from '../../store/useStore.ts'
import { signed } from '../../utils.ts'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { D20View } from './D20View.tsx'
import { t } from '../../i18n/i18n.ts'
import type { SavedResolution } from '../../features/table/actions/types.ts'
import { useFreeRollReceipt } from '../../features/table/rolls/useFreeRollReceipt.ts'
import { useTableDice } from './tableDice.ts'
import { PhysicalDiceFields } from './PhysicalDiceFields.tsx'

export function GmRoller({ inline = false, onReceipt }: { inline?: boolean; onReceipt?: (receipt: SavedResolution) => void } = {}) {
  const pcs = usePcsInPlay()
  const addLog = useStore((s) => s.addLog)
  const [modifier, setModifier] = useState(0)
  const [adv, setAdv] = useState<-1 | 0 | 1>(0)
  const [target, setTarget] = useState<number | ''>('')
  const [result, setResult] = useState<D20Result | null>(null)
  const [physical] = useTableDice()
  const [first, setFirst] = useState<number | ''>(''), [second, setSecond] = useState<number | ''>('')
  const [problem, setProblem] = useState('')
  const { record, validate } = useFreeRollReceipt(onReceipt)

  function roll() {
    const changed = inline && validate()
    if (changed) return setProblem(changed)
    const values = adv === 0 ? [first] : [first, second]
    if (inline && physical && values.some((value) => !Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > 20)) return setProblem(t('Inserisci un risultato valido per ogni dado fisico.'))
    let at = 0
    const r = rollD20({ modifier, advantage: adv, target: target === '' ? undefined : target }, inline && physical ? () => (Number(values[at++]) - .5) / 20 : Math.random)
    setProblem(''); setFirst(''); setSecond('')
    setResult(r)
    addLog('roll', `GM: d20${signed(modifier)} = ${r.total}${r.crit ? t(' (20 naturale!)') : ''}${target !== '' ? ` vs ${target}: ${r.success ? t('successo') : t('fallimento')}` : ''}`)
    record(r.total, t('d20 (GM)'), 'd20')
  }

  return (
    <div className="stack">
      {inline && <PhysicalDiceFields physical={physical} first={first} second={adv === 0 ? undefined : second} onFirst={setFirst} onSecond={setSecond} />}
      <div className="fields">
        <label className="field">
          <span>{t('Modificatore')}</span>
          <input type="number" value={modifier} onChange={(e) => setModifier(parseInt(e.target.value, 10) || 0)} />
        </label>
        <label className="field">
          <span>{t('Contro (Evasione/Difficoltà)')}</span>
          <input type="number" value={target} onChange={(e) => setTarget(e.target.value === '' ? '' : parseInt(e.target.value, 10))} />
        </label>
      </div>
      {pcs.length > 0 && (
        <div className="row tight">
          <small>{t('Evasione:')}</small>
          {pcs.map((p) => (
            <button key={p.id} className="small" onClick={() => setTarget(pcEvasion(p))}>
              {p.name} ({pcEvasion(p)})
            </button>
          ))}
        </div>
      )}
      <div className="row tight">
        <button className={adv === -1 ? 'active' : ''} onClick={() => setAdv(-1)}>
          {t('Svantaggio')}
        </button>
        <button className={adv === 0 ? 'active' : ''} onClick={() => setAdv(0)}>
          {t('Normale')}
        </button>
        <button className={adv === 1 ? 'active' : ''} onClick={() => setAdv(1)}>
          {t('Vantaggio')}
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
      <button className="primary" onClick={(event) => event.detail < 2 && roll()}>
        {t('Tira d20')}
      </button>
      {result && <D20View r={result} />}
      <small className="muted">{t('Esperienza di un avversario: spendi 1 Paura e sommala al tiro.')}</small>
    </div>
  )
}
