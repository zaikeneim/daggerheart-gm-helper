import { createPortal } from 'react-dom'
import type { CombatSummary } from '../rules/combatSummary.ts'
import { dateTimeLabel } from '../utils.ts'
import { formatTime, t } from '../i18n/i18n.ts'

const time = (ts: number) => formatTime(ts, { hour: '2-digit', minute: '2-digit' })

/** Riepilogo dello scontro per la stampa (o «Salva come PDF»), leggibile in bianco e nero */
export function CombatSummaryPrint({ summary }: { summary: CombatSummary }) {
  return createPortal(
    <div className="print-only combat-print">
      <h1>{summary.name}</h1>
      <p>
        {dateTimeLabel(summary.startedAt)} · {t('{minutes} minuti', { minutes: summary.minutes })}{summary.environment ? t(' · ambiente: {environment}', { environment: summary.environment }) : ''} · {t('{defeated} su {adversariesCount} avversari sconfitti · Paura + {fearGained}', { defeated: summary.defeated, adversariesCount: summary.adversaries.length, fearGained: summary.fearGained })} / −{summary.fearSpent}
      </p>
      <h2>{t('Avversari')}</h2>
      <table>
        <thead>
          <tr>
            <th>{t('Nome')}</th>
            <th>{t('Tipo')}</th>
            <th>{t('PF')}</th>
            <th>{t('Stress')}</th>
            <th>{t('Stato')}</th>
          </tr>
        </thead>
        <tbody>
          {summary.adversaries.map((a) => (
            <tr key={a.label}>
              <td>{a.label}</td>
              <td>{a.type}</td>
              <td>{a.hp}</td>
              <td>{a.stress}</td>
              <td>{[a.defeated ? t('sconfitto') : t('in piedi'), ...a.conditions].join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{t('Personaggi')}</h2>
      <table>
        <thead>
          <tr>
            <th>{t('Nome')}</th>
            <th>{t('PF')}</th>
            <th>{t('Stress')}</th>
            <th>{t('Speranza')}</th>
            <th>{t('Stato')}</th>
          </tr>
        </thead>
        <tbody>
          {summary.pcs.map((p) => (
            <tr key={p.name}>
              <td>{p.name}</td>
              <td>{p.hp}</td>
              <td>{p.stress}</td>
              <td>{p.hope}</td>
              <td>{[p.dead ? t('morto') : '', ...p.conditions].filter(Boolean).join(', ') || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {summary.events.length > 0 && (
        <>
          <h2>{t('Diario dello scontro')}</h2>
          <ul>
            {summary.events.map((e, i) => (
              <li key={i}>
                {time(e.ts)} — {e.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>,
    document.body,
  )
}
