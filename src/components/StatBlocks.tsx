import { ADVERSARY_TYPE_INFO } from '../rules/constants.ts'
import { isHomebrewAdversary } from '../rules/adversaryBuilder.ts'
import type { AdversaryTemplate, EnvironmentTemplate, Feature } from '../types.ts'
import { attackLabel, signed, thresholdsLabel } from '../utils.ts'
import { FeatureList } from './common.tsx'
import { rangeWithGrid } from '../rules/variants.ts'
import { useStore } from '../store/useStore.ts'
import { environmentTypeLabel, rangeLabel } from '../i18n/labels.ts'
import { t } from '../i18n/i18n.ts'

export function AdversaryStats({ a }: { a: AdversaryTemplate }) {
  return (
    <div className="row tight">
      <span className="stat">
        <b>{a.difficulty}</b>
        <span>{t('Difficoltà')}</span>
      </span>
      <span className="stat">
        <b>{thresholdsLabel(a.major, a.severe)}</b>
        <span>{t('Soglie')}</span>
      </span>
      <span className="stat">
        <b>{a.hp}</b>
        <span>{t('PF')}</span>
      </span>
      <span className="stat">
        <b>{a.stress}</b>
        <span>{t('Stress')}</span>
      </span>
      <span className="stat">
        <b>{attackLabel(a)}</b>
        <span>{t('Attacco')}</span>
      </span>
    </div>
  )
}

export function AdversaryBlock({ a, onUseFear, compact }: { a: AdversaryTemplate; onUseFear?: (f: Feature) => void; compact?: boolean }) {
  const info = ADVERSARY_TYPE_INFO[a.type]
  const grid = useStore((s) => !!s.settings.gridRanges)
  return (
    <div className="stack tight">
      <div className="row tight">
        <span className="tag">{t('Rango {tier}', { tier: a.tier })}</span>
        <span className="tag" title={info.hint}>
          {info.name}
          {a.hordePerHp ? t(' ({hordePerHp}/PF)', { hordePerHp: a.hordePerHp }) : ''}
        </span>
        {isHomebrewAdversary(a) ? <span className="tag hope">{t('homebrew')}</span> : a.source === 'custom' && <span className="tag hope">{t('personalizzato')}</span>}
      </div>
      {!compact && a.description && <p className="muted">{a.description}</p>}
      {a.motives && (
        <p>
          <b>{t('Motivazioni e tattiche:')}</b> {a.motives}
        </p>
      )}
      <AdversaryStats a={a} />
      <p>
        <b>{a.attackName || t('Attacco')}</b>: {rangeWithGrid(rangeLabel(a.range), a.range, grid)} · {a.damage} {a.damageType === 'mag' ? t('magico') : a.damageType === 'phy' ? t('fisico') : a.damageType}
        {a.hordeDamage && <span className="muted">{' '}{t('(a metà PF: {hordeDamage}', { hordeDamage: a.hordeDamage })})</span>}
        {a.minionThreshold && <span className="muted">{' '}{t('· Seguace ({minionThreshold}', { minionThreshold: a.minionThreshold })})</span>}
      </p>
      {a.experiences.length > 0 && (
        <p>
          <b>{t('Esperienze:')}</b> {a.experiences.map((e) => `${e.name} ${signed(e.bonus)}`).join(', ')}
        </p>
      )}
      <FeatureList features={a.features} onUseFear={onUseFear} />
    </div>
  )
}

export function EnvironmentBlock({ e, onUseFear }: { e: EnvironmentTemplate; onUseFear?: (f: Feature) => void }) {
  return (
    <div className="stack tight">
      <div className="row tight">
        <span className="tag">{t('Rango {tier}', { tier: e.tier })}</span>
        <span className="tag">{environmentTypeLabel(e.type)}</span>
        {e.difficulty !== null && <span className="tag">{t('Difficoltà {difficulty}', { difficulty: e.difficulty })}</span>}
        {e.source === 'custom' && <span className="tag hope">{t('personalizzato')}</span>}
      </div>
      {e.description && <p className="muted">{e.description}</p>}
      {e.impulses && (
        <p>
          <b>{t('Impeti:')}</b> {e.impulses}
        </p>
      )}
      {e.potentialAdversaries && (
        <p>
          <b>{t('Avversari possibili:')}</b> {e.potentialAdversaries}
        </p>
      )}
      <FeatureList features={e.features} onUseFear={onUseFear} />
    </div>
  )
}
