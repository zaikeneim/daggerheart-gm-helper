import { tickCountdown, resetCountdown } from '../rules/countdown.ts'
import { useStore } from '../store/useStore.ts'
import type { Countdown } from '../types.ts'
import { confirmDialog } from './ui/dialogStore.ts'
import { t } from '../i18n/i18n.ts'

const MODE_LABEL: Record<Countdown['mode'], string> = {
  standard: 'standard',
  loop: t('ciclico'),
  increasing: t('crescente'),
  decreasing: t('decrescente'),
}
const KIND_LABEL: Record<Countdown['kind'], string> = {
  normal: '',
  progress: t('progresso'),
  consequence: t('conseguenza'),
}

export function CountdownCard({ cd, compact, onEdit }: { cd: Countdown; compact?: boolean; onEdit?: () => void }) {
  const { updateCountdown, removeCountdown, addLog } = useStore.getState()
  const triggeredNow = cd.current === 0 && cd.mode === 'standard'
  const chaseClosed = useStore((s) => !!s.countdowns.find((c) => c.id === (cd.chaseOwnerId ?? cd.id))?.chase?.resolution)
  const locked = !!cd.paused || chaseClosed
  const beat = cd.beats[cd.current]

  function tick(n: number) {
    const r = tickCountdown(cd, n)
    updateCountdown(cd.id, r.countdown)
    if (n > 0) {
      const nextBeat = r.countdown.beats[r.countdown.current]
      addLog(
        'countdown',
        `${cd.name}: ${cd.current} → ${r.countdown.current}${r.triggered ? t(' — SCATTATO{trigger}', { trigger: cd.trigger ? `: ${cd.trigger}` : '' }) : ''}${r.finished ? t(' (evento finale)') : ''}${nextBeat ? ` · ${nextBeat}` : ''}`,
      )
    }
  }

  const pct = cd.start > 0 ? ((cd.start - cd.current) / cd.start) * 100 : 100

  return (
    <div className={`card ${triggeredNow ? 'selected' : ''}`}>
      <div className="row between">
        <div className="stack tight grow">
          <div className="row tight">
            <b>{cd.name}</b>
            {cd.mode !== 'standard' && <span className="tag">{MODE_LABEL[cd.mode]}</span>}
            {cd.kind !== 'normal' && <span className="tag">{KIND_LABEL[cd.kind]}</span>}
            {cd.longTerm && <span className="tag hope">{t('lungo termine')}</span>}
            {cd.paused && <span className="tag">{t('in pausa')}</span>}
            {chaseClosed && <span className="tag">{t('inseguimento concluso')}</span>}
            {cd.triggeredTimes > 0 && <span className="tag fear">{t('scattato ×{triggeredTimes}', { triggeredTimes: cd.triggeredTimes })}</span>}
          </div>
          <div className="progress">
            <div style={{ width: `${pct}%` }} />
          </div>
        </div>
        <span className="countdown-value">{cd.current}</span>
      </div>
      {beat && <small>▸ {beat}</small>}
      {triggeredNow && cd.trigger && <div className="callout fear">{t('Scattato: {trigger}', { trigger: cd.trigger })}</div>}
      {!compact && cd.trigger && !triggeredNow && <small className="muted">{t('Quando scatta: {trigger}', { trigger: cd.trigger })}</small>}
      <div className="row tight">
        <button className="small" onClick={() => tick(1)} disabled={triggeredNow || locked} aria-label={t('{name}: avanza di 1', { name: cd.name })}>
          −1
        </button>
        <button className="small" onClick={() => tick(2)} disabled={triggeredNow || locked} aria-label={t('{name}: avanza di 2', { name: cd.name })}>
          −2
        </button>
        <button className="small" onClick={() => tick(3)} disabled={triggeredNow || locked} aria-label={t('{name}: avanza di 3', { name: cd.name })}>
          −3
        </button>
        <button className="small ghost" disabled={locked} onClick={() => tick(-1)} title={t('Risale (es. \'tick up\')')} aria-label={t('{name}: risale di 1', { name: cd.name })}>
          +1
        </button>
        <button className="small ghost" disabled={chaseClosed} onClick={() => updateCountdown(cd.id, resetCountdown(cd))}>
          {t('Reset')}
        </button>
        <button className="small ghost" disabled={chaseClosed} aria-pressed={!!cd.paused} aria-label={`${cd.name}: ${cd.paused ? t('riprendi') : t('metti in pausa')}`} onClick={() => updateCountdown(cd.id, { paused: !cd.paused })}>{cd.paused ? t('Riprendi') : t('Pausa')}</button>
        {!compact && (
          <>
            {onEdit && (
              <button className="small ghost right" onClick={onEdit}>
                {t('Modifica')}
              </button>
            )}
            <button className={`small danger ${onEdit ? '' : 'right'}`} onClick={async () => (await confirmDialog({ title: t('Eliminare «{name}»?', { name: cd.name }), confirmLabel: t('Elimina'), danger: true })) && removeCountdown(cd.id)}>
              {t('Elimina')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
