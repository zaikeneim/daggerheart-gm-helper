import { useState } from 'react'
import type { JourneyGenerationDraft, JourneyGenerationKind } from '../../rules/journeyGeneration.ts'
import { JOURNEY_GENERATION_LABELS } from '../../rules/journeyLabels.ts'
import { pcsInPlay } from '../../rules/party.ts'
import { applyJourneyGenerationCommand, prepareJourneyGenerationCommand, stepJourneyGenerationCommand } from '../../store/journeyGenerationActions.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { notifyUndoable } from '../ui/undoActions.ts'

export default function JourneyGenerationDialog({ kind, onClose }: { kind: JourneyGenerationKind; onClose: () => void }) {
  const campaign = useStore((s) => s.campaign), pcs = useStore((s) => s.pcs)
  const [expected] = useState(rollCommandStamp)
  const [draft, setDraft] = useState<JourneyGenerationDraft | null>(null), [receipt, setReceipt] = useState('')
  const [physical, setPhysical] = useState(false), [values, setValues] = useState<string[]>([])
  const [confirmed, setConfirmed] = useState(false), [saveConfirmed, setSaveConfirmed] = useState(false)
  const [name, setName] = useState(''), [rewards, setRewards] = useState<string[]>([]), [problem, setProblem] = useState('')
  const current = draft?.pending[0], ready = !!draft && !draft.pending.length
  const group = pcsInPlay(pcs, campaign).filter((pc) => !pc.dead)
  const suggestedName = draft?.results.filter((row) => row.table === 'names').map((row) => row.text).join(' ') ?? ''
  return <Modal title={kind === 'region' ? 'Genera una regione del Cammino' : 'Genera un santuario del Cammino'} onClose={onClose} wide dirty={!!draft?.results.length}>
    <div className="stack">
      {!draft ? <><p>Prepara una bozza privata dalle tabelle importate. I risultati non creano incontri o creature. Alla fine scegli il nome e conferma il salvataggio nei Luoghi.</p><button className="primary" onClick={() => {
        const result = prepareJourneyGenerationCommand(expected, kind)
        if (!result.draft || !result.receipt) setProblem(result.problem ?? 'Generazione non disponibile.')
        else { setDraft(result.draft); setReceipt(result.receipt); setProblem('') }
      }}>Prepara i tiri della bozza</button></> : <>
        {kind === 'region' && <small>{draft.doom2 ? 'Rovina 2 attiva: un 1 sull’habitat vale già come due 1 consecutivi.' : 'Un 1 sull’habitat richiede un secondo tiro; due 1 consecutivi indicano una regione completamente invasa.'}</small>}
        {draft.corrupted && <p className="callout">{draft.overrun ? 'Regione completamente invasa: il GM stabilisce attraversabilità e conseguenze.' : 'Regione corrotta: il GM adatta l’habitat ottenuto.'}</p>}
        {draft.results.map((row) => <div className="callout stack tight" key={row.id}><b>{JOURNEY_GENERATION_LABELS[row.table]} · {row.value === 100 ? '100 (00)' : row.value}{row.parentId ? ' · risultato aggiuntivo' : ''}</b><span>{row.text}</span>
          {row.optionalReward && <label><input type="checkbox" checked={rewards.includes(row.id)} onChange={(e) => { setRewards(e.target.checked ? [...rewards, row.id] : rewards.filter((id) => id !== row.id)); setSaveConfirmed(false) }} />Premio facoltativo, solo se l’incontro avviene adesso al tavolo: +1 {row.optionalReward === 'fear-per-pc' ? 'Paura' : 'Speranza'} per ciascuno dei {group.length} PG presenti. Si applica alla conferma finale; se l’incontro avverrà più avanti, lascialo vuoto: resta annotato nel luogo.</label>}
        </div>)}
        {current && <fieldset className="stack"><legend>Prossimo tiro: {JOURNEY_GENERATION_LABELS[current.table]}</legend><small>{current.sides.map((sides) => `d${sides}`).join(' + ')}. {draft.pending.length} tiri ancora in coda; i risultati combinati aggiungono nuove scelte senza ritirare quelle già risolte.</small>
          <label><input type="checkbox" checked={physical} onChange={(e) => { setPhysical(e.target.checked); setValues([]); setConfirmed(false) }} />Inserisci i dadi del tavolo</label>
          {physical && current.sides.map((sides, i) => <label className="field" key={i}>Dado {i + 1} (d{sides})<input type="number" min={1} max={sides} aria-label={`Dado generazione ${i + 1}`} value={values[i] ?? ''} onChange={(e) => { setValues(current.sides.map((_, n) => n === i ? e.target.value : values[n] ?? '')); setConfirmed(false) }} /></label>)}
          {current.sides.includes(100) && <small>Per il risultato 00 inserisci 100.</small>}
          <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />Confermo il prossimo tiro della generazione.</label>
          <button className="primary" disabled={!confirmed} onClick={() => {
            const result = stepJourneyGenerationCommand(expected, draft, { confirmed, values: physical ? current.sides.map((_, i) => Number(values[i] ?? '')) : undefined })
            if (!result.draft) setProblem(result.problem ?? 'Tiro non risolto.')
            else { setDraft(result.draft); setValues([]); setConfirmed(false); setProblem('') }
          }}>Risolvi il prossimo tiro</button>
        </fieldset>}
        {ready && <><p>Tutti i tiri sono risolti. Forma, verità delle voci, geometria e preparazione degli incontri restano al GM.</p>
          {kind === 'sanctuary' && <div className="stack tight"><small>Elementi dei due d100: {suggestedName}</small><button onClick={() => { setName(suggestedName.replace(/[\r\n]+/g, ' ').slice(0, 160)); setSaveConfirmed(false) }}>Usa gli elementi come nome</button></div>}
          <label className="field">Nome del luogo da salvare<input value={name} maxLength={160} onChange={(e) => { setName(e.target.value); setSaveConfirmed(false) }} /></label>
          <label><input type="checkbox" checked={saveConfirmed} onChange={(e) => setSaveConfirmed(e.target.checked)} />Confermo questa bozza e i premi facoltativi selezionati.</label>
          <button className="primary" disabled={!saveConfirmed || !name.trim()} onClick={() => {
            const error = applyJourneyGenerationCommand(expected, receipt, draft, { confirmed: saveConfirmed, name, optionalRewardIds: rewards })
            if (error) setProblem(error)
            else { notifyUndoable(`${name.trim()} salvato nei Luoghi`); onClose() }
          }}>Salva luogo e premi selezionati</button>
        </>}
      </>}
      {problem && <p role="alert">{problem}</p>}
      <button onClick={onClose}>Annulla</button>
    </div>
  </Modal>
}
