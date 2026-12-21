import { useState } from 'react'
import { useStore } from '../../store/useStore.ts'
import { applyEnduranceTravel, travelStamp } from '../../store/journeyActions.ts'
import { travellingPcs } from '../../rules/journeyEndurance.ts'
import { challengeAvailable } from '../../rules/classRoll.ts'
import { pcTrackerValue, type EnduranceDie } from '../../rules/hopeFear.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function EnduranceDialog({ trackerId, onClose }: { trackerId: string; onClose: () => void }) {
  const [initial] = useState(() => useStore.getState())
  const tracker = initial.campaign.trackers.find((item) => item.id === trackerId)
  const group = tracker ? travellingPcs(initial.pcs, initial.campaign, tracker) : []
  const [dice, setDice] = useState<Record<string, EnduranceDie>>(() => Object.fromEntries(group.map((p) => [p.id, { sides: 12 }])))
  const [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [report, setReport] = useState<string[] | null>(null)
  return <Modal title={t('Resistenza · esagono selvaggio')} onClose={onClose} wide>
    {report ? <><ul aria-label={t('Esito della Resistenza')}>{report.map((line, i) => <li key={i}>{line}</li>)}</ul><p className="muted">{t('Nessuna Speranza o Paura ordinaria del tiro azione. La Vulnerabilità del viaggio termina al prossimo riposo.')}</p><button onClick={onClose}>{t('Chiudi')}</button></> : <div className="stack">
      <p>{t('Ogni PG del gruppo in gioco con Resistenza attiva tira il proprio Dado Speranza. Risultato entro la Resistenza: 1 Stress; altrimenti −1 alla Resistenza. A zero compare una fonte distinta di Vulnerabile.')}</p>
      {!group.length && <p role="status">{t('Nessun PG disponibile con Resistenza da tirare.')}</p>}
      {group.map((p) => <fieldset className="stack tight" key={p.id}><legend>{t('{name} · Resistenza {pcTrackerValue}', { name: p.name, pcTrackerValue: pcTrackerValue(tracker!, p.id) })}</legend><div className="grid cols-2">
        <label className="field"><span>{t('Dado Speranza di {name}', { name: p.name })}</span><select aria-label={t('Dado Speranza di {name}', { name: p.name })} value={dice[p.id].sides} onChange={(e) => { setDice({ ...dice, [p.id]: { sides: Number(e.target.value) as 12 | 20 } }); setProblem('') }}><option value={12}>{t('d12 ordinario')}</option>{challengeAvailable(p) && <option value={20}>{t('d20 · Raccogliere la Sfida')}</option>}</select></label>
        <label className="field">{t('Risultato fisico di {name}', { name: p.name })}<input type="number" min={1} max={dice[p.id].sides} value={dice[p.id].value ?? ''} placeholder={t('Vuoto: tira nell’app')} onChange={(e) => { setDice({ ...dice, [p.id]: { ...dice[p.id], value: e.target.value === '' ? undefined : Number(e.target.value) } }); setProblem('') }} /></label>
      </div></fieldset>)}
      <small className="muted">{t('Nessuna spesa o conseguenza aprendo questo pannello. Morti, PG fuori dal gruppo o con conto esaurito non tirano. Essere trasportati non dà un’esenzione automatica: il GM conferma chi viaggia con il gruppo. Non si presume un nuovo esagono dal solo cambio di scena.')}</small>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo l’ingresso in un nuovo esagono selvaggio, non ancora risolto')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed || !group.length} onClick={() => { const r = applyEnduranceTravel(trackerId, travelStamp(initial), { confirmed, dice }); if (r.problem) setProblem(r.problem); else setReport(r.notes ?? []) }}>{t('Risolvi la Resistenza una volta')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
