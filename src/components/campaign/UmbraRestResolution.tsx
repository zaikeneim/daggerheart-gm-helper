import { useState } from 'react'
import type { PC } from '../../types.ts'
import { challengeAvailable } from '../../rules/classRoll.ts'
import { prepareUmbraRolls, settleUmbraRolls, type UmbraDie, type UmbraOutcome, type UmbraRolls } from '../../rules/umbraRest.ts'

export function UmbraRestResolution({ pcs, watcherIds, check, onApply, onCancel }: { pcs: PC[]; watcherIds: string[]; check: () => string | null; onApply: (outcome: UmbraOutcome) => void; onCancel: () => void }) {
  const [gm, setGm] = useState<number | undefined>()
  const [dice, setDice] = useState<Record<string, UmbraDie>>(() => Object.fromEntries(watcherIds.map((id) => [id, { sides: 12 }])))
  const [rolls, setRolls] = useState<UmbraRolls | null>(null), [replace, setReplace] = useState(false), [agreed, setAgreed] = useState<number | undefined>()
  const [problem, setProblem] = useState('')
  const settled = rolls ? settleUmbraRolls(rolls, replace, agreed) : null
  return <section className="stack" aria-label="Oscurità in Agguato">
    <h3>Oscurità in Agguato · conclusione del riposo</h3>
    <p>Il riposo è preparato ma non ancora applicato. Lontano dalla Pira Sacra, il GM tira un d12. Chi ha scelto Veglia tira il Dado Speranza e può sostituire il risultato del GM; tra più sentinelle vale il più alto.</p>
    {!rolls ? <>
      <label className="field">D12 Oscurità del GM<input type="number" min={1} max={12} value={gm ?? ''} placeholder="Vuoto: tira nell’app" onChange={(e) => setGm(e.target.value === '' ? undefined : Number(e.target.value))} /></label>
      {watcherIds.map((id) => { const pc = pcs.find((p) => p.id === id)!; return <fieldset className="stack tight" key={id}><legend>Veglia di {pc.name}</legend>
        <label className="field">Dado Speranza di {pc.name}<select value={dice[id].sides} onChange={(e) => setDice({ ...dice, [id]: { sides: Number(e.target.value) as 12 | 20 } })}><option value={12}>d12 ordinario</option>{challengeAvailable(pc) && <option value={20}>d20 · Raccogliere la Sfida</option>}</select></label>
        <label className="field">Risultato Veglia di {pc.name}<input type="number" min={1} max={dice[id].sides} value={dice[id].value ?? ''} placeholder="Vuoto: tira nell’app" onChange={(e) => setDice({ ...dice, [id]: { ...dice[id], value: e.target.value === '' ? undefined : Number(e.target.value) } })} /></label>
      </fieldset> })}
      <button onClick={() => { const changed = check(); if (changed) return setProblem(changed); const r = prepareUmbraRolls(pcs, watcherIds, gm, dice); if (r.problem) setProblem(r.problem); else { setRolls(r.rolls!); setProblem('') } }}>Conferma o tira i dadi dell’Oscurità</button>
    </> : <>
      <p>GM: {rolls.gm}. {rolls.watchers.map((w) => `${w.name}: ${w.value}`).join(' · ')}</p>
      {!!rolls.watchers.length && <label><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />Sostituisci con il risultato più alto di Veglia</label>}
      {replace && Math.max(...rolls.watchers.map((w) => w.value)) > 12 && <label className="field">Esito concordato con il GM (risultato oltre la tabella d12)<select value={agreed ?? ''} onChange={(e) => setAgreed(Number(e.target.value) || undefined)}><option value="">Scegli dopo averne discusso</option><option value={1}>1–2 · conflitto</option><option value={3}>3–5 · +2 Paure</option><option value={6}>6–9 · +1 Paura</option><option value={10}>10–11 · nessun effetto</option><option value={12}>12 · +1 Speranza</option></select></label>}
      <p role="status">{settled?.outcome?.note ?? settled?.problem}</p>
      <button className="primary" disabled={!settled?.outcome} onClick={() => { const changed = check(); if (changed) return setProblem(changed); if (settled?.outcome) onApply(settled.outcome) }}>Applica riposo e Oscurità</button>
    </>}
    <small>Nessun premio ordinario o costo di un tiro azione. I risultati restano fissi durante la scelta. Annullare scarta anche i recuperi preparati del riposo.</small>
    {problem && <p role="alert">{problem}</p>}
    <button onClick={onCancel}>Annulla questo riposo</button>
  </section>
}
