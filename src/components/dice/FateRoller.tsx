import { useState } from 'react'
import { rollFate, type FateRoll } from '../../rules/variants.ts'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'

export function FateRoller() {
  const addLog = useStore((s) => s.addLog)
  const [question, setQuestion] = useState('')
  const [atMost, setAtMost] = useState<number | ''>('')
  const [result, setResult] = useState<FateRoll | null>(null)

  function roll(die: 'hope' | 'fear') {
    const r = rollFate(die, atMost === '' ? undefined : atMost)
    setResult(r)
    const verdict = r.hit === undefined ? '' : r.hit ? t(' (≤ {atMost}: succede)', { atMost }) : t(' (> {atMost}: non succede)', { atMost })
    addLog('roll', t('Tiro del fato{question}: Dado {die} {value}{verdict}', { question: question ? ` — ${question}` : '', die: die === 'hope' ? t('Speranza') : t('Paura'), value: r.value, verdict }))
  }

  return (
    <div className="stack">
      <p className="muted">
        {t('Per ciò che sfugge al controllo dei PG: un giocatore tira solo il Dado Speranza (fortuna) o Paura (minaccia). Nessuno guadagna Speranza o Paura. Decidete prima cosa significano i numeri.')}
      </p>
      <label className="field">
        <span>{t('Cosa si decide')}</span>
        <input value={question} placeholder={t('Il fuoco si propaga alla casa accanto?')} onChange={(e) => setQuestion(e.target.value)} />
      </label>
      <label className="field">
        <span>{t('Succede con un risultato pari o inferiore a (facoltativo)')}</span>
        <input type="number" min={1} max={12} value={atMost} onChange={(e) => setAtMost(e.target.value === '' ? '' : Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)))} />
      </label>
      <div className="row tight">
        <button className="hope" onClick={() => roll('hope')}>
          {t('Dado Speranza')}
        </button>
        <button className="fear" onClick={() => roll('fear')}>
          {t('Dado Paura')}
        </button>
      </div>
      {result && (
        <div className={`callout ${result.die === 'fear' ? 'fear' : ''}`}>
          <b style={{ fontSize: '1.6rem' }}>{result.value}</b>{' '}{t('su d12')}
          {result.hit !== undefined && <span> — {result.hit ? t('succede') : t('non succede')}</span>}
          <br />
          <small className="muted">{t('Più è alto, più')}{' '}{result.die === 'hope' ? t('la sorte sorride') : t('la minaccia cresce')}{t('. Puoi anche usarlo come valore iniziale di un conto alla rovescia.')}</small>
        </div>
      )}
    </div>
  )
}
