import { OUTCOME_GUIDE } from '../../data/narrative.ts'
import { type RollOutcome } from '../../rules/constants.ts'
import { dynamicTicks, tickCountdown } from '../../rules/countdown.ts'
import type { DamageRoll, DualityResult } from '../../rules/dice.ts'
import { useStore } from '../../store/useStore.ts'
import { signed } from '../../utils.ts'
import { outcomeLabel } from '../../i18n/labels.ts'
import { t } from '../../i18n/i18n.ts'

/** Dadi, modificatore, totale ed esito di un tiro di Dualità */
export function DualityDice({ result }: { result: DualityResult }) {
  return (
    <div className={`dice-result ${result.crit ? 'crit hope' : result.withHope ? 'hope' : 'fear'}`} role="status">
      <div>
        <span className="die hope" title={t('Dado Speranza')}>
          {result.hope}
        </span>
        <span className="die fear" title={t('Dado Paura')}>
          {result.fear}
        </span>
        {result.advantageDice.map((d, i) => (
          <span key={i} className={`die ${result.advantageApplied !== (result.advantageApplied < 0 ? -d : d) ? 'drop' : ''}`} title={t('d6 vantaggio/svantaggio')}>
            {result.advantageApplied < 0 ? '−' : '+'}
            {d}
          </span>
        ))}
        {result.extra ? <span className="die">+{result.extra}</span> : null}
        <span className="muted"> {signed(result.modifier)}</span>
      </div>
      <div className="total">{result.total}</div>
      <div>
        <b>{result.outcome ? outcomeLabel(result.outcome) : result.crit ? t('Critico!') : result.withHope ? t('con Speranza') : t('con Paura')}</b>
      </div>
    </div>
  )
}

/** Totale di un tiro danni, con i dadi e il tipo di danno */
export function DamageTotal({ damage, type }: { damage: DamageRoll; type: string }) {
  return (
    <div className="dice-result" role="status">
      <div className="total">{damage.total}</div>
      <small className="muted">
        {damage.rolls.join(' + ')}
        {damage.bonusFromCrit ? t(' + {bonusFromCrit} (crit)', { bonusFromCrit: damage.bonusFromCrit }) : ''}
        {damage.modifier ? t(' {signed}', { signed: signed(damage.modifier) }) : ''} · {type === 'phy' ? t('fisici') : type === 'mag' ? t('magici') : t('fisici o magici')}
      </small>
    </div>
  )
}

/** Cosa dire e cosa fare al tavolo con l'esito del tiro */
export function OutcomeGuide({ outcome, withHope }: { outcome: RollOutcome; withHope: boolean }) {
  return (
    <div className={`callout ${withHope ? '' : 'fear'}`}>
      <p>
        <i>«{OUTCOME_GUIDE[outcome].say}»</i>
      </p>
      <small>{OUTCOME_GUIDE[outcome].do}</small>
    </div>
  )
}

/** Conti alla rovescia attivi da far avanzare con l'esito; ciascuno una sola volta per tiro */
export function OutcomeCountdowns({ outcome, ticked, onTicked }: { outcome: RollOutcome; ticked: string[]; onTicked: (id: string) => void }) {
  const countdowns = useStore((s) => s.countdowns)
  const active = countdowns.filter((c) => c.current > 0 || c.mode !== 'standard')
  if (!active.length) return null
  return (
    <div className="stack tight">
      <small>{t('Fai avanzare i conti alla rovescia con questo esito:')}</small>
      {active.map((cd) => {
        const ticks = dynamicTicks(cd, outcome)
        const done = ticked.includes(cd.id)
        return (
          <div key={cd.id} className="row between">
            <span>
              {cd.name} <b>{cd.current}</b>
              {cd.kind !== 'normal' && <span className="tag">{cd.kind === 'progress' ? t('progresso') : t('conseguenza')}</span>}
            </span>
            <button
              className="small"
              disabled={done || ticks === 0}
              onClick={() => {
                const r = tickCountdown(cd, ticks)
                useStore.getState().updateCountdown(cd.id, r.countdown)
                onTicked(cd.id)
                useStore.getState().addLog('countdown', `${cd.name}: −${ticks} → ${r.countdown.current}${r.triggered ? t(' — SCATTATO! ') + cd.trigger : ''}`)
              }}
            >
              {ticks === 0 ? t('nessun avanzamento') : t('−{ticks}', { ticks })}
            </button>
          </div>
        )
      })}
    </div>
  )
}
