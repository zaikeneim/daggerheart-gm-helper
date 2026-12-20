import type { D20Result } from '../../rules/dice.ts'
import { signed } from '../../utils.ts'
import { t } from '../../i18n/i18n.ts'

export function D20View({ r }: { r: D20Result }) {
  return (
    <div className={`dice-result ${r.crit ? 'crit hope' : r.success === false ? '' : r.success ? 'fear' : ''}`} role="status">
      <div>
        {r.rolls.map((d, i) => (
          <span key={i} className={`die ${r.rolls.length > 1 && d !== r.kept ? 'drop' : ''}`}>
            {d}
          </span>
        ))}
        {r.extra ? <span className="die">+{r.extra}</span> : null}
        <span className="muted"> {signed(r.modifier)}</span>
      </div>
      <div className="total">{r.total}</div>
      {r.target !== undefined && <b>{r.crit ? t('Critico: colpisce!') : r.success ? t('Colpisce / riesce') : t('Manca / fallisce')}</b>}
    </div>
  )
}
