import { useShallow } from 'zustand/react/shallow'
import { firstSteps } from '../rules/firstSteps.ts'
import { formatRoute } from '../router.ts'
import { useStore } from '../store/useStore.ts'
import { Icon } from './ui/Icon.tsx'
import { LanguagePicker } from './LanguagePicker.tsx'
import { t } from '../i18n/i18n.ts'

/** «Primi passi» in Sessione, finché non si chiude o non è tutto fatto */
export function FirstSteps() {
  const state = useStore(
    useShallow((s) => ({ domainCards: s.domainCards, adversaries: s.adversaries, campaign: s.campaign, pcs: s.pcs, encounters: s.encounters, lastBackupAt: s.lastBackupAt })),
  )
  const dismissed = useStore((s) => !!s.settings.firstStepsDismissed)
  const steps = firstSteps(state)
  const done = steps.filter((s) => s.done).length
  if (dismissed || done === steps.length) return null
  return (
    <section className="panel stack tight first-steps" aria-label={t('Primi passi')}>
      <div className="row between">
        <h3 style={{ margin: 0 }}>
          {t('Primi passi')} <small className="muted">{t('({done} di {total})', { done, total: steps.length })}</small>
        </h3>
        <button className="small ghost" onClick={() => useStore.getState().setSettings({ firstStepsDismissed: true })}>
          {t('Nascondi')}
        </button>
      </div>
      <LanguagePicker />
      <ol className="first-steps-list">
        {steps.map((s) => (
          <li key={s.key} className={s.done ? 'done' : ''}>
            <Icon name={s.done ? 'check' : 'pending'} />{' '}
            {s.done ? (
              <span>
                {s.label} <span className="sr-only">{t('(fatto)')}</span>
              </span>
            ) : (
              <a href={formatRoute(s.route)}>{s.label}</a>
            )}
            {!s.done && <small className="muted"> — {s.hint}</small>}
          </li>
        ))}
      </ol>
    </section>
  )
}
