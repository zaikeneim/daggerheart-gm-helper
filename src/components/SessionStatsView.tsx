import { quietPcs, share } from '../rules/sessionStats.ts'
import type { SessionStats } from '../types.ts'
import { t } from '../i18n/i18n.ts'

/** Statistiche della sessione: dadi, Paura, scontri e riflettori per PG */
export function SessionStatsView({ stats }: { stats: SessionStats }) {
  const quiet = quietPcs(stats)
  const most = Math.max(1, ...stats.perPc.map((p) => p.actions))
  if (!stats.rolls && !stats.fearGained && !stats.fearSpent && !stats.combats && !stats.rests) return <small className="muted">{t('Ancora nessun tiro, Paura, scontro o riposo in questa sessione.')}</small>
  return (
    <div className="stack tight session-stats">
      <div className="stat-tiles">
        <div className="stat">
          <b>{stats.rolls}</b>
          <span>{t('tiri di Dualità')}{stats.reactions ? t(' ({reactions} di reazione)', { reactions: stats.reactions }) : ''}</span>
        </div>
        <div className="stat">
          <b className="hope-text">{stats.hope}</b>
          <span>{t('con Speranza ({share}', { share: share(stats.hope, stats.rolls) })}%)</span>
        </div>
        <div className="stat">
          <b className="fear-text">{stats.fear}</b>
          <span>{t('con Paura ({share}', { share: share(stats.fear, stats.rolls) })}%)</span>
        </div>
        <div className="stat">
          <b>{stats.crit}</b>
          <span>{t('critici')}</span>
        </div>
        <div className="stat">
          <b className="fear-text">
            +{stats.fearGained} / −{stats.fearSpent}
          </b>
          <span>{t('Paura guadagnata / spesa')}</span>
        </div>
        <div className="stat">
          <b>{stats.combats}</b>
          <span>
            {t('scontri · {defeated} avversari sconfitti · {rests} riposi', { defeated: stats.defeated, rests: stats.rests })}
          </span>
        </div>
      </div>
      {stats.perPc.length > 0 && (
        <div className="stack tight">
          <small className="muted">{t('Tiri d’azione per PG (i riflettori)')}</small>
          <ul className="spotlight-bars" aria-label={t('Tiri d’azione per PG')}>
            {stats.perPc.map((p) => (
              <li key={p.id ?? p.name}>
                <span className="nowrap">{p.name}</span>
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${(p.actions / most) * 100}%` }} />
                </span>
                <b>{p.actions}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      {quiet.length > 0 && (
        <div className="callout">
          <b>{t('Pochi riflettori:')}</b> {t('{join}. Un’occasione per chiedere loro cosa fanno.', { join: quiet.map((p) => `${p.name} (${p.actions} ${p.actions === 1 ? 'tiro' : 'tiri'})`).join(', ') })}
        </div>
      )}
    </div>
  )
}
