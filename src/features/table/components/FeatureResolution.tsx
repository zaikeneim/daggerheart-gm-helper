import { useState } from 'react'
import type { AdversaryInstance, PC } from '../../../types.ts'
import type { SavedResolution } from '../actions/types.ts'
import { useStore } from '../../../store/useStore.ts'
import { AdversaryFeatureDialog } from '../../../components/AdversaryFeatureDialog.tsx'
import { AttackModal } from '../../../components/AdversaryCombatCard.tsx'
import { t } from '../../../i18n/i18n.ts'
import { useTableUi } from '../actions/tableUi.ts'
import { ManualConsequences } from './ManualConsequences.tsx'

/** Il GM sceglie il tipo di risoluzione prima di pagare, senza dedurlo dal testo importato. */
export function FeatureResolution({ enemy, featureIndex, pcs, onReceipt }: { enemy: AdversaryInstance; featureIndex: number; pcs: PC[]; onReceipt: (receipt: SavedResolution) => void }) {
  const [mode, setMode] = useState<'choose' | 'attack' | 'manual' | 'resolved'>('choose')
  const [eventId] = useState(() => crypto.randomUUID())
  const feature = enemy.template.features[featureIndex]
  if (!feature) return <p role="alert">{t('Caratteristica non più disponibile.')}</p>
  const suspend = () => useTableUi.setState({ suspended: true })
  if (mode === 'resolved') return <ManualConsequences />
  if (mode === 'attack') return <AttackModal inline inst={enemy} pcs={pcs} damage={enemy.template.damage} initialFeatureIndex={featureIndex} onClose={suspend} onReceipt={onReceipt} />
  if (mode === 'manual') return <AdversaryFeatureDialog inline inst={enemy} feature={feature} onClose={suspend} onCommitted={() => {
    const state = useStore.getState()
    onReceipt({ resolutionKind: 'effect', eventId, campaignId: state.activeCampaignId, combatId: state.combat?.id, actorId: enemy.id, total: 0, outcome: t('Costi registrati. Conseguenze da risolvere al tavolo. Nessun altro pagamento necessario.'), melee: false, hit: false, special: false, applied: false })
    setMode('resolved')
  }} />
  return <div className="stack">
    <h3>{feature.name}</h3><p>{feature.text}</p>
    <p>{t('Paura')} {feature.fearCost ?? 0} · {t('Stress')} {feature.stressCost ?? 0}</p>
    {feature.kind === 'Passive' ? <p>{t('Passiva informativa. Verifica trigger e condizioni al tavolo.')}</p> : <button className="primary" onClick={() => setMode('attack')}>{t('Risolvi con un attacco')}</button>}
    <button onClick={() => setMode('manual')}>{t('Risolvi al tavolo · conferma costi')}</button>
  </div>
}
