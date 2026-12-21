import { useState } from 'react'
import { LOG_LIMIT, useStore } from '../../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../../store/rollCommandGuard.ts'
import { recordTableResolution, useTableUi } from '../actions/tableUi.ts'
import { t } from '../../../i18n/i18n.ts'
import { useSaveStatus } from '../../../store/safeStorage.ts'

/** Registrazione di informazioni ricevute dal giocatore, senza ricostruire facce dei dadi. */
export function ReportedRoll() {
  const action = useTableUi((state) => state.action)
  const failed = useSaveStatus((state) => state.failed)
  const [total, setTotal] = useState<number | ''>('')
  const [outcome, setOutcome] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(false)
  return <section className="stack" aria-label={t('Esito comunicato dal giocatore')}>
    <p>{t('Registra totale ed esito comunicati. Risorse e capacità si verificano al tavolo; questa registrazione aggiunge soltanto una voce al diario.')}</p>
    <label>{t('Totale dichiarato')}<input type="number" value={total} onChange={(event) => setTotal(event.target.value === '' ? '' : Number(event.target.value))} /></label>
    <label>{t('Esito dichiarato')}<input value={outcome} maxLength={500} onChange={(event) => setOutcome(event.target.value)} placeholder={t('Successo, fallimento o esito non determinato')} /></label>
    <label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />{t('Risorse e conseguenze verificate al tavolo')}</label>
    {problem && <p role="alert">{problem}</p>}
    {failed && <p role="alert">{t('Salvataggio fallito. Esporta un backup prima di proseguire.')}</p>}
    {done && <p role="status">{t('Esito registrato nel diario.')}</p>}
    <button className="primary" disabled={done || failed || total === '' || !Number.isSafeInteger(total) || !outcome.trim() || !confirmed || !action} onClick={() => {
      if (!action || total === '') return
      const state = useStore.getState()
      const changed = rollCommandProblem(rollCommandStamp())
      if (changed) return setProblem(changed)
      if (state.activeCampaignId !== action.campaignId || state.combat?.id !== action.combatId) return setProblem(t('Bersaglio non più disponibile.'))
      const eventId = `reported:${action.id}`
      if (state.log.some((entry) => entry.id === eventId)) return setProblem(t('Esito già registrato.'))
      const note = t('Totale dichiarato {total} · {outcome} · risorse e conseguenze risolte al tavolo', { total, outcome: outcome.trim() })
      useStore.setState({ log: [{ id: eventId, ts: Date.now(), kind: 'note' as const, text: note }, ...state.log].slice(0, LOG_LIMIT) })
      if (useSaveStatus.getState().failed) return
      recordTableResolution(action.id, { resolutionKind: 'reported-roll', eventId, campaignId: action.campaignId, combatId: action.combatId, total, outcome: outcome.trim(), melee: false, hit: false, applied: true, special: false })
      setDone(true)
    }}>{t('Registra esito')}</button>
  </section>
}
