import { useState } from 'react'
import { DESTINY_NODES, destinyCounts, destinyGroupTier, destinyLabel, destinyStateProblem, nextDestinySession, toggleDestinyBox, type DestinyRequest } from '../../rules/destiny.ts'
import { DOOM_TIERS } from '../../rules/hopeFear.ts'
import { applyDestiny, destinyStamp } from '../../store/destinyActions.ts'
import { useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'

export default function DestinyDialog({ onClose }: { onClose: () => void }) {
  const [initial] = useState(() => useStore.getState()), current = initial.campaign.destiny
  const invalid = current === undefined ? null : destinyStateProblem(current)
  const [mode, setMode] = useState<DestinyRequest['mode']>(current ? 'session' : 'activate')
  const [boxes, setBoxes] = useState<string[]>(() => current && !invalid ? current.marked : [])
  const [session, setSession] = useState(() => String(current && !invalid ? Math.min(initial.session, nextDestinySession(current)) : initial.session))
  const [flexible, setFlexible] = useState(false), [reason, setReason] = useState(''), [confirmed, setConfirmed] = useState(false), [problem, setProblem] = useState(''), [report, setReport] = useState('')
  const tier = destinyGroupTier(initial.pcs, initial.campaign), counts = destinyCounts(boxes)
  const changeMode = (next: DestinyRequest['mode']) => { setMode(next); setBoxes(current?.marked ?? []); setConfirmed(false); setReason(''); setFlexible(false); setProblem('') }
  return <Modal title="Traccia del Destino" onClose={onClose} wide>
    {report ? <div className="stack"><p role="status">{report}</p><button onClick={onClose}>Chiudi</button></div> : <div className="stack" role="group" aria-label="Gestione Traccia del Destino">
      <p>Le caselle seguono l’ordine della scheda italiana: dall’alto verso il basso in ogni rango. I testi degli eventi restano nel tuo foglio locale. Un sottoelenco si sblocca solo dopo la casella precedente indicata.</p>
      {mode === 'activate' ? <p>Ricostruisci le caselle già marcate: i totali devono corrispondere ai contatori esistenti. L’attivazione non assegna di nuovo la Paura passata.</p> : <>
        <div className="row"><button className="small" aria-pressed={mode === 'session'} onClick={() => changeMode('session')}>Fine sessione</button><button className="small" aria-pressed={mode === 'correct'} onClick={() => changeMode('correct')}>Rettifica GM</button></div>
        {mode === 'session' ? <><label className="field">Sessione conclusa<input type="number" min={current?.startedSession ?? 1} max={initial.session} value={session} onChange={(e) => { setSession(e.target.value); setProblem(''); setConfirmed(false) }} /></label><small>Rango di riferimento: {tier ?? 'gruppo non disponibile'} (massimo dei PG del gruppo in gioco). Le sessioni precedenti all’attivazione non vengono inventate; puoi risolvere quelle rimaste in sospeso.</small></> : <p>Rettifica delle caselle senza riapplicare o restituire Paura e senza cancellare le sessioni già risolte.</p>}
      </>}
      {invalid ? <p role="alert">{invalid} Ripristina una copia valida prima di usare la gestione strutturata; nessuna correzione automatica.</p> : <div className="stack tight">
        {DOOM_TIERS.map((rank) => <details className="card stack tight" name="destiny-tier" key={rank.tier} open={rank.tier === 1}>
          <summary>Rango {rank.tier} · {rank.name} · {counts[rank.tier - 1]} caselle</summary><small>{rank.effect}</small>
          {DESTINY_NODES.filter((n) => n.tier === rank.tier).map((node) => {
            const old = !!current?.marked.includes(node.id), parent = node.parent ? DESTINY_NODES.find((n) => n.id === node.parent) : null
            const disabled = mode === 'session' && (old || !tier || node.tier > tier) || !boxes.includes(node.id) && !!node.parent && !boxes.includes(node.parent)
            return <label key={node.id} className="row tight" style={{ marginLeft: `${node.depth * 1.1}rem` }}>
              <input type="checkbox" aria-label={destinyLabel(node)} checked={boxes.includes(node.id)} disabled={disabled} onChange={(e) => { setBoxes(toggleDestinyBox(boxes, node.id, e.target.checked)); setProblem(''); setConfirmed(false) }} />
              <span>{destinyLabel(node)}{parent && <small className="muted"> · dopo la casella {parent.ordinal}</small>}{old && mode === 'session' && <small> · già registrata</small>}</span>
            </label>
          })}
        </details>)}
      </div>}
      {mode === 'session' && <label><input type="checkbox" checked={flexible} onChange={(e) => { setFlexible(e.target.checked); setConfirmed(false); setProblem('') }} />Deroga di ritmo del GM: nessuna casella o più di una</label>}
      {(mode === 'correct' || flexible) && <label className="field">Motivazione privata della conferma<textarea maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /><small>Serve a confermare la scelta; non viene salvata nel diario né proiettata.</small></label>}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />Confermo le caselle e il momento della risoluzione, non ancora applicata</label>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!confirmed || !!invalid} onClick={() => { const r = applyDestiny(destinyStamp(initial), { mode, boxes, confirmed, session: Number(session), flexible, reason }); if (r.problem) setProblem(r.problem); else setReport(r.note ?? 'Operazione registrata.') }}>{mode === 'activate' ? 'Attiva la traccia strutturata' : mode === 'correct' ? 'Conferma rettifica senza ripetere effetti' : 'Registra fine sessione una volta'}</button><button onClick={onClose}>Annulla</button></div>
    </div>}
  </Modal>
}
