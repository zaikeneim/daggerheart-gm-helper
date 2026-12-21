import { useState } from 'react'
import { blessedBranchAvailable, blessedBranchCandidates, lightBlessedBranch } from '../../rules/blessedBranch.ts'
import { hopeMax, useStore } from '../../store/useStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { Modal } from '../common.tsx'
import { notifyUndoable } from '../ui/undoActions.ts'
import { t } from '../../i18n/i18n.ts'

export function BlessedBranchPanel() {
  const campaign = useStore((s) => s.campaign)
  const [open, setOpen] = useState(false)
  if (!blessedBranchAvailable(campaign)) return null
  return <section className="panel stack"><h3>{t('Ramo Benedetto · Pira Sacra')}</h3>
    <p>{t('Accendere il Ramo concede 3 Speranze ai Resistenti presenti, entro i limiti delle schede. Il semplice mantenimento della fiamma non ripete il beneficio.')}</p>
    <button onClick={() => setOpen(true)}>{t('Accendi un Ramo Benedetto…')}</button>
    <small>{t('La fiamma respinge i mostri salvo i più potenti e richiede legna ogni giorno. Presenza, protezione, approvvigionamento e conseguenze per i PNG restano nella narrazione. Nel riposo conferma separatamente se il gruppo è vicino alla Pira.')}</small>
    {open && <BlessedBranchDialog onClose={() => setOpen(false)} />}
  </section>
}

function BlessedBranchDialog({ onClose }: { onClose: () => void }) {
  const [initial] = useState(() => useStore.getState()), [stamp] = useState(rollCommandStamp)
  const group = blessedBranchCandidates(initial.pcs, initial.campaign)
  const [ids, setIds] = useState<string[]>([]), [confirmed, setConfirmed] = useState(false), [place, setPlace] = useState('')
  const [problem, setProblem] = useState(''), [report, setReport] = useState('')
  function apply() {
    const changed = rollCommandProblem(stamp)
    if (changed) return setProblem(changed)
    const s = useStore.getState(), result = lightBlessedBranch(s.pcs, s.campaign, { pcIds: ids, confirmed, place })
    if (!result.pcs) return setProblem(result.problem ?? t('Accensione non applicabile.'))
    useStore.setState({ pcs: result.pcs })
    s.addLog('note', result.note!)
    setReport(result.note!); setProblem('')
    notifyUndoable(t('Ramo Benedetto acceso: Speranza dei presenti aggiornata.'))
  }
  return <Modal title={t('Accensione del Ramo Benedetto')} onClose={onClose}>
    {report ? <><p role="status">{report}</p><button onClick={onClose}>{t('Chiudi')}</button></> : <div className="stack">
      <label className="field">{t('Luogo o nome della Pira (facoltativo)')}<input maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} /></label>
      <fieldset className="stack tight"><legend>{t('PG presenti all’accensione')}</legend>
        {group.map((pc) => <label key={pc.id}><input type="checkbox" checked={ids.includes(pc.id)} onChange={(e) => { setIds(e.target.checked ? [...ids, pc.id] : ids.filter((id) => id !== pc.id)); setConfirmed(false) }} />{pc.name} · {pc.hope}/{t('{hopeMax} Speranze', { hopeMax: hopeMax(pc) })}</label>)}
        {!group.length && <small>{t('Nessun PG disponibile nel gruppo in gioco.')}</small>}
      </fieldset>
      <small>{t('Seleziona tutti i PG effettivamente presenti. Gli altri conservano la loro Speranza. Nessun dado, costo di Paura o mossa di riposo.')}</small>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo il possesso del Ramo e questa nuova accensione, non ancora risolta')}</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed || !ids.length} onClick={apply}>{t('Applica la Speranza ai presenti')}</button><button onClick={onClose}>{t('Annulla')}</button></div>
    </div>}
  </Modal>
}
