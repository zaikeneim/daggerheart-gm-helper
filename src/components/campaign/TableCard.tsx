import { useState } from 'react'
import { rollOnTable } from '../../rules/campaign.ts'
import { useStore } from '../../store/useStore.ts'
import type { RandomTable, RandomTableEntry } from '../../types.ts'
import { Icon } from '../ui/Icon.tsx'
import { t } from '../../i18n/i18n.ts'

export function TableCard({ table, onEdit, onDelete }: { table: RandomTable; onEdit?: () => void; onDelete?: () => void }) {
  const [result, setResult] = useState<{ roll: number; entry?: RandomTableEntry; applied: boolean } | null>(null)
  const { changeFear, markPc, addLog } = useStore.getState()
  const pcs = useStore((s) => s.pcs)

  function roll() {
    const r = rollOnTable(table)
    setResult({ ...r, applied: false })
    addLog('roll', `${table.name} (d${table.die}): ${r.roll} — ${r.entry?.text ?? t('nessuna voce')}`)
  }

  function apply() {
    if (!result?.entry) return
    if (result.entry.fear) changeFear(result.entry.fear, table.name)
    if (result.entry.hopeEach) pcs.forEach((p) => markPc(p.id, 'hope', result.entry!.hopeEach!, table.name))
    setResult({ ...result, applied: true })
  }

  const hasEffects = !!(result?.entry?.fear || result?.entry?.hopeEach)
  return (
    <div className="card">
      <div className="row between">
        <span className="row tight">
          <b>{table.name}</b>
          <span className="tag">d{table.die}</span>
          {table.afterRest && <span className="tag hope">{t('dopo i riposi')}</span>}
        </span>
        <span className="row tight">
          <button className="small primary" onClick={roll}>
            <Icon name="dice" />{' '}{t('Tira')}
          </button>
          {onEdit && (
            <button className="small ghost" onClick={onEdit}>
              {t('Modifica')}
            </button>
          )}
          {onDelete && (
            <button className="small ghost" onClick={onDelete} aria-label={t('Elimina')}>
              <Icon name="close" />
            </button>
          )}
        </span>
      </div>
      {table.note && <small className="muted">{table.note}</small>}
      {result && (
        <div className="callout stack tight">
          <span>
            <b>{result.roll}</b>: {result.entry?.text ?? <i className="muted">{t('nessuna voce per questo risultato')}</i>}
          </span>
          {hasEffects && (
            <button className="small" disabled={result.applied} onClick={apply}>
              {result.applied ? t('Applicato') : t('Applica{fear}{hopeEach}', { fear: result.entry?.fear ? t(' +{fear} Paura', { fear: result.entry.fear }) : '', hopeEach: result.entry?.hopeEach ? t(' +{hopeEach} Speranza a ogni PG', { hopeEach: result.entry.hopeEach }) : '' })}
            </button>
          )}
        </div>
      )}
      <details>
        <summary>{t('Voci')}</summary>
        <table>
          <tbody>
            {table.entries.map((e, i) => (
              <tr key={i}>
                <td className="nowrap">{e.from === e.to ? e.from : t('{from}–{to}', { from: e.from, to: e.to })}</td>
                <td>{e.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
