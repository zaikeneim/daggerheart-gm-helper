import { lazy, Suspense, useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import type { AdventureScene, EnvironmentTemplate, Feature } from '../../types.ts'
import { t } from '../../i18n/i18n.ts'
import { beginTableAction, useTableUi } from '../../features/table/actions/tableUi.ts'

const EnvironmentActionDialog = lazy(() => import('./EnvironmentActionDialog.tsx').then((m) => ({ default: m.EnvironmentActionDialog })))

const KIND_LABEL = { Passive: t('Passiva'), Action: t('Azione · mossa del GM'), Reaction: t('Reazione · all’innesco') } as const
const ENV_TYPE_LABEL = { Exploration: t('Esplorazione'), Social: t('Contesto sociale'), Traversal: t('Attraversamento'), Event: t('Evento') } as const

/** Scheda operativa per un ambiente, anche fuori dal combattimento. */
export function EnvironmentAtTable({ scene, environment: provided, embedded = false }: { scene?: AdventureScene; environment?: EnvironmentTemplate; embedded?: boolean }) {
  const layout = useTableUi((state) => state.layout)
  const environments = useStore((s) => s.environments)
  const environmentId = scene?.encounter?.environmentId ?? scene?.environmentId
  const environment = provided ?? environments.find((entry) => entry.id === environmentId)
  const fear = useStore((s) => s.fear)
  const [selected, setSelected] = useState<number | null>(null)
  if (!environment) return null

  const activateFeature = (feature: Feature) => {
    const featureIndex = environment.features.indexOf(feature)
    if (layout === 'compact') beginTableAction({ kind: 'environment-action', environmentId: environment.id, featureIndex })
    else setSelected(featureIndex)
  }

  return (
    <section className={`${embedded ? 'stack tight' : 'panel stack tight'} adventure-environment-card`} aria-label={t('Ambiente {name}', { name: environment.name })}>
      {!embedded && <div className="row between">
        <div className="stack tight">
          <small className="muted">{t('Ambiente attivo nella scena')}</small>
          <h4 style={{ margin: 0 }}>{environment.name}</h4>
        </div>
        <span className="row tight">
          <span className="tag">{t('Rango {tier}', { tier: environment.tier })}</span>
          <span className="tag">{ENV_TYPE_LABEL[environment.type]}</span>
          {environment.difficulty !== null && <span className="tag">{t('Difficoltà {difficulty}', { difficulty: environment.difficulty })}</span>}
        </span>
      </div>}
      {environment.description && <p className="muted">{environment.description}</p>}
      {environment.impulses && <p><b>{t('Impeti:')}</b> {environment.impulses}</p>}
      {environment.potentialAdversaries && <p><b>{t('Avversari possibili:')}</b> {environment.potentialAdversaries}</p>}
      <div className="stack tight">
        {environment.features.map((feature, index) => (
          <div className={`feature ${feature.kind}`} key={`${feature.name}-${index}`}>
            <div className="row tight">
              <span className="fname">{feature.name}</span>
              <span className="tag">{KIND_LABEL[feature.kind]}</span>
              {feature.fearCost ? <span className="tag fear">{t('{fearCost} Paura', { fearCost: feature.fearCost })}</span> : null}
              {feature.kind !== 'Passive' && (
                <button
                  className={`small ${feature.fearCost ? 'fear' : ''}`}
                  disabled={fear < (feature.fearCost ?? 0)}
                  onClick={() => activateFeature(feature)}
                >
                  {feature.kind === 'Reaction' ? t('Segna innesco') : t('Usa mossa')}
                  {feature.fearCost ? t(' (−{fearCost})', { fearCost: feature.fearCost }) : ''}
                </button>
              )}
            </div>
            {feature.text && <p>{feature.text}</p>}
            {feature.prompts && <p className="prompts">{feature.prompts}</p>}
          </div>
        ))}
      </div>
      <small className="muted">{t('Le passive restano attive; usa le azioni come mosse del GM e segna le reazioni quando si verifica il loro innesco. Le caratteristiche non si esauriscono dopo l’uso.')}</small>
      {selected !== null && <Suspense fallback={<p role="status">{t('Apertura mossa ambientale…')}</p>}><EnvironmentActionDialog environment={environment} featureIndex={selected} onClose={() => setSelected(null)} /></Suspense>}
    </section>
  )
}
