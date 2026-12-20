import { useState } from 'react'
import { rollD20, type D20Result } from '../../rules/dice.ts'
import { pcEvasion, useStore } from '../../store/useStore.ts'
import { signed } from '../../utils.ts'
import { usePcsInPlay } from '../usePcsInPlay.ts'
import { D20View } from './D20View.tsx'
import { t } from '../../i18n/i18n.ts'

export function GmRoller() {
  const pcs = usePcsInPlay()
  const addLog = useStore((s) => s.addLog)
  const [modifier, setModifier] = useState(0)
  const [adv, setAdv] = useState<-1 | 0 | 1>(0)
  const [target, setTarget] = useState<number | ''>('')
  const [result, setResult] = useState<D20Result | null>(null)

  function roll() {
    const r = rollD20({ modifier, advantage: adv, target: target === '' ? undefined : target })
    setResult(r)
    addLog('roll', `GM: d20${signed(modifier)} = ${r.total}${r.crit ? t(' (20 naturale!)') : ''}${target !== '' ? ` vs ${target}: ${r.success ? t('successo') : t('fallimento')}` : ''}`)
  }

  return (
    <div className="stack">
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
      <button className="primary" onClick={roll}>
        {t('Tira d20')}
      </button>
      {result && <D20View r={result} />}
      <small className="muted">{t('Esperienza di un avversario: spendi 1 Paura e sommala al tiro.')}</small>
    </div>
  )
}
