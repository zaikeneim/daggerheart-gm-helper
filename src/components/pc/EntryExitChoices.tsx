import type { PC } from '../../types.ts'
import { entryExitInfos } from '../../rules/entryExit.ts'
import { t } from '../../i18n/i18n.ts'

export function EntryExitChoices({ pc, value, onChange, index }: { pc: PC; value?: string | readonly string[]; onChange: (ids: string[]) => void; index?: number }) {
  const infos = entryExitInfos(pc), ids = typeof value === 'string' ? value ? [value] : [] : value ?? []
  if (!infos.length) return ids.length ? <button className="small ghost" onClick={() => onChange([])}>{t('Azzera informazioni non più disponibili')}</button> : null
  if (infos.length === 1) return <div className="stack tight"><label><input type="checkbox" checked={ids.includes(infos[0].id)} onChange={(e) => onChange(e.target.checked ? [infos[0].id] : [])} />{index ? t('Entra & Esci {index} · il tiro si basa sull’informazione, con vantaggio', { index }) : t('Questo tiro si basa sull’informazione di Entra & Esci · vantaggio')}</label><small className="muted">{t('Riferimento GM: {name}', { name: infos[0].name })}</small></div>
  return <details><summary>{t('Informazioni di Entra & Esci')}{index ? t(' {index}', { index }) : ''} ({infos.length})</summary>
    <div className="stack tight entry-exit-choices">
    <small>{t('Seleziona tutte e sole le informazioni usate da questo tiro. Concedono una sola fonte di vantaggio; le altre restano in attesa.')}</small>
    {infos.map((info) => <label key={info.id}><input type="checkbox" checked={ids.includes(info.id)} onChange={(e) => onChange(e.target.checked ? [...ids, info.id] : ids.filter((id) => id !== info.id))} /><span>{index ? t('Entra & Esci {index}: {name}', { index, name: info.name }) : t('Questo tiro usa: {name}', { name: info.name })}</span></label>)}
    {!!ids.length && <button className="small ghost" onClick={() => onChange([])}>{t('Azzera informazioni selezionate')}</button>}
    </div>
  </details>
}
