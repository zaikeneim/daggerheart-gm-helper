import { lazy, Suspense, useCallback } from 'react'
import { useStore } from '../../../store/useStore.ts'
import { usePcsInPlay } from '../../../components/usePcsInPlay.ts'
import { hordeIsWeakened } from '../../../rules/damage.ts'
import { confirmDialog } from '../../../components/ui/dialogStore.ts'
import { useTableUi, tableActionProblem, recordTableResolution } from '../actions/tableUi.ts'
import type { SavedResolution } from '../actions/types.ts'
import { RecoveredResolution } from './RecoveredResolution.tsx'
import { t } from '../../../i18n/i18n.ts'
import { useSaveStatus } from '../../../store/safeStorage.ts'

const DicePanel = lazy(() => import('../../../components/DicePanel.tsx').then((module) => ({ default: module.DicePanel })))
const EnemyAttack = lazy(() => import('../../../components/AdversaryCombatCard.tsx').then((module) => ({ default: module.AttackModal })))
const FeatureResolution = lazy(() => import('./FeatureResolution.tsx').then((module) => ({ default: module.FeatureResolution })))
const PcAbilities = lazy(() => import('./PcAbilities.tsx').then((module) => ({ default: module.PcAbilities })))
const PlayerRequestAction = lazy(() => import('./PlayerRequestAction.tsx').then((module) => ({ default: module.PlayerRequestAction })))
const EnvironmentAction = lazy(() => import('./EnvironmentAction.tsx').then((module) => ({ default: module.EnvironmentAction })))

export function ActionConsole({ onClosed }: { onClosed: () => void }) {
  const action = useTableUi((s) => s.action)
  const receipt = useTableUi((s) => s.receipt)
  const recovered = useTableUi((s) => s.recovered)
  const recoveryFailed = useTableUi((s) => s.recoveryFailed)
  const saveFailed = useSaveStatus((state) => state.failed)
  const onReceipt = useCallback((receipt: SavedResolution) => { if (action) recordTableResolution(action.id, receipt) }, [action])
  const combat = useStore((s) => s.combat)
  const campaignId = useStore((s) => s.activeCampaignId)
  const fear = useStore((s) => s.fear)
  const pcs = usePcsInPlay()
  if (!action) return <p className="muted">{t('Scegli un attore o avvia un tiro libero.')}</p>
  const intent = action.intent
  const enemy = intent.kind === 'enemy-attack' || intent.kind === 'enemy-feature' ? combat?.adversaries.find((candidate) => candidate.id === intent.actorId) : undefined
  const problem = tableActionProblem(action)
  const damage = enemy && enemy.template.type === 'Horde' && enemy.template.hordeDamage && hordeIsWeakened(enemy.hpMarked, enemy.template.hp) ? enemy.template.hordeDamage : enemy?.template.damage
  const suspend = () => useTableUi.setState({ suspended: true })
  return <section className="panel stack table-console" aria-label={t('Console delle azioni')} data-campaign={campaignId}>
    <div className="row between table-console-heading"><h2 tabIndex={-1}>{t('Azione in corso')}</h2><span aria-live="polite">{t('Paura')} {fear}/12</span><button className="small" onClick={suspend}>{t('Sospendi azione')}</button></div>
    {problem && <p role="alert">{problem}</p>}
    {recoveryFailed && <p role="alert">{t('La ricevuta locale non è stata salvata. Mantieni aperta questa finestra.')}</p>}
    {saveFailed && <p role="alert">{t('Salvataggio fallito. Esporta un backup prima di proseguire.')}</p>}
    <fieldset disabled={!!problem || saveFailed} className="table-preparation">
      {recovered && receipt ? <RecoveredResolution actionId={action.id} receipt={receipt} /> :
      <Suspense fallback={<p role="status">{t('Caricamento…')}</p>}>
        {intent.kind === 'enemy-attack' && enemy && damage && <EnemyAttack key={action.id} inst={enemy} damage={damage} pcs={pcs} inline initialFeatureIndex={intent.featureIndex} onClose={suspend} onReceipt={onReceipt} />}
        {intent.kind === 'enemy-feature' && enemy && <FeatureResolution key={action.id} enemy={enemy} featureIndex={intent.featureIndex} pcs={pcs} onReceipt={onReceipt} />}
        {intent.kind === 'pc-abilities' && <PcAbilities key={action.id} actorId={intent.actorId} cardId={intent.cardId} />}
        {intent.kind === 'player-request' && <PlayerRequestAction key={action.id} actionId={action.id} intent={intent} onReceipt={onReceipt} />}
        {intent.kind === 'environment-action' && <EnvironmentAction key={action.id} action={action} environmentId={intent.environmentId} featureIndex={intent.featureIndex} onReceipt={onReceipt} />}
        {(intent.kind === 'pc-roll' || intent.kind === 'free-roll') && <DicePanel key={action.id} embedded preset={intent.kind === 'pc-roll' ? intent.preset : undefined} onClose={suspend} onReceipt={onReceipt} />}
      </Suspense>}
    </fieldset>
    <button className="small ghost" onClick={async () => {
      const accepted = await confirmDialog({ title: t('Chiudere l’azione?'), message: t('Costi e conseguenze già applicati restano nel diario. Per annullarli usa Annulla. La bozza e i controlli locali verranno chiusi.'), confirmLabel: t('Chiudi azione') })
      if (accepted && useTableUi.getState().action?.id === action.id) {
        useTableUi.setState({ action: null, suspended: false, receipt: null, recovered: false })
        onClosed()
      }
    }}>{t('Chiudi azione')}</button>
  </section>
}
