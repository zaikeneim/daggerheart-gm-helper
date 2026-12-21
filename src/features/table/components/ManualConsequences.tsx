import { useState } from 'react'
import { recordTableResolution, tableActionProblem, useTableUi } from '../actions/tableUi.ts'
import { useStore } from '../../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../../store/rollCommandGuard.ts'
import { useSaveStatus } from '../../../store/safeStorage.ts'
import { t } from '../../../i18n/i18n.ts'
import { confirmManualAbility } from '../../../store/manualAbilityActions.ts'

/** Conferma del GM per conseguenze narrative: non esegue automaticamente il testo della capacità. */
export function ManualConsequences({ ability }: { ability?: { actorId: string; cardId: string } } = {}) {
  const action = useTableUi((state) => state.action)
  const receipt = useTableUi((state) => state.receipt)
  const failed = useSaveStatus((state) => state.failed)
  const [problem, setProblem] = useState('')
  if (action && !receipt && ability) return <section className="stack" aria-label={t('Conseguenze manuali')}>
    <p>{t('Segna costi ed effetti con i controlli esistenti o al tavolo. Questa conferma registra soltanto l’esito dichiarato e non li applica di nuovo.')}</p>
    {problem && <p role="alert">{problem}</p>}
    <button disabled={failed} onClick={() => {
      const current = useTableUi.getState()
      if (current.action?.id !== action.id || current.receipt) return
      const changed = tableActionProblem(action)
      if (changed) return setProblem(changed)
      const result = confirmManualAbility({ campaignId: action.campaignId, combatId: action.combatId, actorId: ability.actorId, cardId: ability.cardId, eventId: action.id }, rollCommandStamp())
      if (!result.ok) return setProblem(result.problem)
      recordTableResolution(action.id, { resolutionKind: 'effect', eventId: result.eventId, campaignId: action.campaignId, combatId: action.combatId, actorId: ability.actorId, total: 0, outcome: result.note, melee: false, hit: false, special: false, applied: true })
    }}>{t('Conferma capacità risolta al tavolo')}</button>
  </section>
  if (!action || receipt?.resolutionKind !== 'effect') return null
  const outcome = receipt.applied && action.intent.kind !== 'pc-abilities' ? t('Conseguenze risolte al tavolo.') : receipt.outcome
  return <section className="stack" aria-label={t('Conseguenze manuali')}>
    <p role="status">{outcome}</p>
    {problem && <p role="alert">{problem}</p>}
    {failed && <p role="alert">{t('Salvataggio fallito. Esporta un backup prima di proseguire.')}</p>}
    <button disabled={receipt.applied || failed} onClick={() => {
      const current = useTableUi.getState()
      if (current.action?.id !== action.id || current.receipt?.applied) return
      const changed = tableActionProblem(action) ?? rollCommandProblem(rollCommandStamp())
      if (changed) return setProblem(changed)
      useStore.getState().addLog('note', t('Conseguenze risolte al tavolo.'))
      if (useSaveStatus.getState().failed) return
      recordTableResolution(action.id, { ...receipt, applied: true })
    }}>{t('Conferma conseguenze risolte al tavolo')}</button>
  </section>
}
