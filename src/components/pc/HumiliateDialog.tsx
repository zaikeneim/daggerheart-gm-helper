import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { hfOf } from '../../rules/hopeFear.ts'
import { resolveHumiliate, type HumiliateContext, type HumiliateReport } from '../../rules/humiliate.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function HumiliateDialog({ context, rollStamp, onClose }: { context: HumiliateContext; rollStamp: number; onClose: () => void }) {
  const owner = useStore((s) => s.pcs).find((p) => p.id === context.actorId)
  const combat = useStore((s) => s.combat)
  const [stamp] = useState(rollCommandStamp), [favor, setFavor] = useState(1), [targetId, setTargetId] = useState('')
  const [confirmed, setConfirmed] = useState(false), [successConfirmed, setSuccessConfirmed] = useState(false)
  const [problem, setProblem] = useState(''), [report, setReport] = useState<HumiliateReport | null>(null)
  const target = combat?.adversaries.find((a) => a.id === targetId)
  return <Modal title={t('Umilia i Miei Nemici · {n}', { n: owner?.name ?? 'personaggio assente' })} onClose={onClose} wide>
    {report ? <div className="stack"><p role="status">{t('Favori spesi: {favor}. Il bersaglio segna {stress} Stress', { favor: report.favor, stress: report.stress })}{report.hp > 0 ? t(' e {hp} PF per lo Stress non marcabile', { hp: report.hp }) : ''}.{report.defeated ? t(' Bersaglio sconfitto.') : ''}{' '}{t('Nessun secondo premio o danno dell’attacco.')}</p><button onClick={onClose}>{t('Chiudi')}</button></div> : <div className="stack">
      <p>{t('Conferma il bersaglio del tiro azione riuscito con Speranza. Ogni Favore scelto impone uno Stress; se non può segnarlo tutto, si applica la conseguenza comune di un PF. Non ripetere i danni ordinari dell’attacco.')}</p>
      <small className="muted">{t('Disponibile dalla Specializzazione del Patto dell’Ira, non dalla sola Base in multiclasse. Questo percorso usa gli avversari presenti nello scontro; gli altri destinatari si risolvono al tavolo. Aprire o annullare non spende nulla.')}</small>
      <label className="field">{t('Bersaglio del successo con Speranza')}<select aria-label={t('Bersaglio di Umilia i Miei Nemici')} value={targetId} onChange={(e) => { setTargetId(e.target.value); setProblem('') }}><option value="">{t('Scegli il bersaglio…')}</option>{combat?.adversaries.filter((a) => !a.defeated).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
      {target && <small>{t('Stress segnati: {stressMarked}/{stress} · PF segnati: {hpMarked}/{hp}. Le caselle libere determinano quanto Stress può essere marcato.', { stressMarked: target.stressMarked, stress: target.template.stress, hpMarked: target.hpMarked, hp: target.template.hp })}</small>}
      <label className="field">{t('Favori da spendere · disponibili')}{' '}{owner ? hfOf(owner).favor : 0}<input aria-label={t('Favori per Umilia i Miei Nemici')} type="number" min={1} max={owner ? hfOf(owner).favor : 0} value={favor} onChange={(e) => { setFavor(Number(e.target.value)); setProblem('') }} /></label>
      {context.roll.success === undefined && !context.roll.crit && <label><input type="checkbox" checked={successConfirmed} onChange={(e) => { setSuccessConfirmed(e.target.checked); setProblem('') }} />{t('Confermo che il tiro senza Difficoltà è riuscito')}</label>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setProblem('') }} />{t('Confermo bersaglio, momento e conseguenza non ancora risolta')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed} onClick={() => {
        if (report) return
        const changed = rollCommandProblem(stamp)
        if (changed) return setProblem(changed)
        const s = useStore.getState()
        if (s.lastRoll?.ts !== rollStamp) return setProblem(t('Questo non è più l’ultimo tiro: nessun costo applicato.'))
        const r = resolveHumiliate(s.pcs, pcsInPlay(s.pcs, s.campaign), s.combat, context, { targetId, favor, confirmed, successConfirmed })
        if (!r.pcs || !r.combat || !r.report) return setProblem(r.problem ?? t('Capacità non disponibile.'))
        useStore.setState({ pcs: r.pcs, combat: r.combat })
        s.addLog('note', t('Il GM risolve Umilia i Miei Nemici: Favori e Stress forzato, senza ripetere il tiro o i suoi premi.'))
        setReport(r.report)
      }}>{t('Conferma Favori e conseguenza')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
