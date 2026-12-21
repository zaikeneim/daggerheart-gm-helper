import { useState } from 'react'
import { REVELATION_COLUMNS, revelationsProblem } from '../../rules/revelations.ts'
import { applyRevelations } from '../../store/revelationActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export default function RevelationsDialog({ onClose }: { onClose: () => void }) {
  const campaign = useStore((s) => s.campaign), current = campaign.revelations
  const invalid = current === undefined ? null : revelationsProblem(current)
  const [stamp, setStamp] = useState(rollCommandStamp)
  const [newReading, setNewReading] = useState(false), [physical, setPhysical] = useState(true), [dice, setDice] = useState('')
  const [assignments, setAssignments] = useState<number[]>(() => !invalid && current?.assignments ? [...current.assignments] : [-1, -1, -1, -1, -1])
  const [outcomes, setOutcomes] = useState<string[]>(() => !invalid && current ? [...current.outcomes] : ['', '', '', '', ''])
  const [reason, setReason] = useState(''), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const rolling = current === undefined || newReading
  const execute = () => {
    const result = applyRevelations(stamp, rolling ? { mode: 'roll', confirmed, reason, table: physical ? dice.trim().split(/\s+/).map(Number) : undefined } : { mode: 'assign', confirmed, assignments, outcomes, reason })
    if (result) return setProblem(result)
    const next = useStore.getState().campaign.revelations!
    setStamp(rollCommandStamp()); setNewReading(false); setConfirmed(false); setReason(''); setProblem(''); setReport(rolling ? t('Cinque d6 conservati. Assegna ora ciascun dado a una colonna.') : t('Assegnazioni ed esiti conservati; nessun altro dado tirato.'))
    setAssignments(next.assignments ? [...next.assignments] : [-1, -1, -1, -1, -1]); setOutcomes([...next.outcomes])
  }
  return <Modal title={t('Lettura del cielo notturno')} onClose={onClose} wide>
    <div className="stack">
      <p>{t('Il Regno del Drago Mannaro · cinque dadi collettivi. Ogni dado sceglie una riga della tabella locale, poi va assegnato a una sola colonna. Due dadi con lo stesso valore possono occupare colonne diverse.')}</p>
      <small>{t('Manuale italiano Hope & Fear, pp. 146–147 stampate / PDF 148–149. Consulta la tabella, registra gli esiti e distribuisci le destinazioni con il gruppo. Puoi sostituire una voce con un elemento della vostra storia.')}</small>
      <details><summary>{t('Regole del modello importato')}</summary><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{campaign.frame?.sections.mechanics || t('Testo locale non disponibile: consulta il tuo manuale, Lettura del Cielo Notturno.')}</div></details>
      {invalid ? <p role="alert">{invalid}</p> : <>
        {current && <div className="row"><button className="small" aria-pressed={!newReading} onClick={() => { setNewReading(false); setConfirmed(false); setProblem(''); setReport('') }}>{t('Assegnazioni e rettifiche')}</button><button className="small" aria-pressed={newReading} onClick={() => { setNewReading(true); setConfirmed(false); setReason(''); setDice(''); setProblem(''); setReport('') }}>{t('Nuova lettura · sostituisce la precedente')}</button></div>}
        {rolling ? <fieldset className="stack"><legend>{t('Cinque d6 della lettura')}</legend>
          {current && <p>{t('La conferma sostituirà dadi, assegnazioni ed esiti conservati. Una sostituzione richiede la motivazione del GM.')}</p>}
          <label>{t('Origine dei dadi')}<select aria-label={t('Origine dei dadi')} value={physical ? 'table' : 'app'} onChange={(e) => { setPhysical(e.target.value === 'table'); setConfirmed(false) }}><option value="table">{t('Risultati del tavolo')}</option><option value="app">{t('Tira cinque d6 nell’app')}</option></select></label>
          {physical && <label>{t('Cinque d6 al tavolo')}<input value={dice} onChange={(e) => { setDice(e.target.value); setConfirmed(false) }} placeholder={t('es. 3 3 1 6 2')} /></label>}
        </fieldset> : <>
          <p><b>{t('Dadi conservati: {join}', { join: current!.dice.map((value, i) => `dado ${i + 1} = ${value}`).join(' · ') })}</b></p>
          {REVELATION_COLUMNS.map((column, i) => <fieldset className="stack tight" key={column}><legend>{column}</legend>
            <label>{t('Dado per {column}', { column })}<select aria-label={t('Dado per {column}', { column })} value={assignments[i]} onChange={(e) => { setAssignments(assignments.map((n, j) => j === i ? Number(e.target.value) : n)); setConfirmed(false); setProblem('') }}><option value={-1}>{t('Scegli un dado non ancora assegnato')}</option>{current!.dice.map((value, die) => <option key={die} value={die}>{t('Dado {n} · riga {value}', { n: die + 1, value })}{assignments.some((n, j) => j !== i && n === die) ? t(' · già scelto in un’altra colonna') : ''}</option>)}</select></label>
            <label>{t('Esito per {column}', { column })}<textarea aria-label={t('Esito per {column}', { column })} maxLength={1000} value={outcomes[i]} onChange={(e) => { setOutcomes(outcomes.map((s, j) => j === i ? e.target.value : s)); setConfirmed(false) }} /></label>
          </fieldset>)}
        </>}
        {current && (rolling || !!current.assignments) && <label>{t('Motivazione della rettifica GM')}<textarea aria-label={t('Motivazione della rettifica GM')} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setConfirmed(false) }} /></label>}
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{t('Confermo il momento della lettura e le scelte del tavolo')}</label>
        <button className="primary" disabled={!confirmed} onClick={execute}>{rolling ? physical ? t('Conserva i cinque d6 del tavolo') : t('Tira e conserva cinque d6') : current?.assignments ? t('Conserva rettifica GM senza altri dadi') : t('Conserva le cinque assegnazioni')}</button>
      </>}
      <small>{t('Segreti proposti dai giocatori, risorse dell’alleato, benefici delle chiavi e requisiti dello scontro finale si risolvono con il GM. I contatori esistenti restano distinti dalla lettura.')}</small>
      {report && <p role="status">{report}</p>}{problem && <p role="alert">{problem}</p>}
      <button onClick={onClose}>{t('Chiudi · conserva soltanto le conferme applicate')}</button>
    </div>
  </Modal>
}
