import { useEffect, useMemo, useState } from 'react'
import type { Adventure, CampaignAdventure } from '../../types.ts'
import { adventureReadiness, type ReadinessIssue } from '../../rules/adventureReadiness.ts'
import { listBlobKeys } from '../../storage/blobStore.ts'
import { useStore } from '../../store/useStore.ts'
import { navigate } from '../../router.ts'

const LEVEL = { error: 'Da correggere', warning: 'Da verificare', info: 'Promemoria' } as const
/** Consultazione GM su richiesta: nessun avanzamento, costo, riproduzione o proiezione. */
export function AdventureReadiness({ adventure, link, onScene }: { adventure: Adventure; link: CampaignAdventure; onScene: (id: string) => void }) {
  const state = useStore()
  const [run, setRun] = useState(0), [files, setFiles] = useState<{ run: number; keys: Set<string> | null; problem: string }>({ run: -1, keys: null, problem: '' })
  const [level, setLevel] = useState<'all' | ReadinessIssue['level']>('all')
  useEffect(() => {
    let cancelled = false
    listBlobKeys().then((keys) => { if (!cancelled) setFiles({ run, keys: new Set(keys), problem: '' }) }).catch(() => { if (!cancelled) setFiles({ run, keys: null, problem: 'Impossibile verificare i file locali: il controllo dei riferimenti non certifica la presenza delle immagini o degli audio.' }) })
    return () => { cancelled = true }
  }, [run])
  const pending = files.run !== run
  const issues = useMemo(() => adventureReadiness(adventure, link, state, pending ? null : files.keys), [adventure, link, state, pending, files.keys])
  const shown = issues.filter((issue) => level === 'all' || issue.level === level)
  return <section className="panel stack" aria-label="Prontezza dell’avventura">
    <div className="row between"><h3>Prontezza dell’avventura</h3><button className="small" disabled={pending} onClick={() => setRun((n) => n + 1)}>Ricontrolla i file</button></div>
    <p className="muted">Solo controlli locali su riferimenti espliciti, quantità e file già collegati. Immagini, musica, testo da leggere e incontri sono facoltativi. Non interpreta tutta la prosa e non apre link esterni. Consultare un avviso non cambia la scena in atto.</p>
    {pending && <p role="status">Verifica dei file locali in corso…</p>}
    {!pending && files.problem && <p role="alert">{files.problem}</p>}
    <div className="row tight" aria-label="Riepilogo dei controlli">{(['error', 'warning', 'info'] as const).map((kind) => <span className="tag" key={kind}>{LEVEL[kind]}: {issues.filter((i) => i.level === kind).length}</span>)}</div>
    {!issues.length && !pending && !files.problem && <p role="status">Nessun problema nei controlli eseguiti. Conferma comunque preparazione narrativa e accordi del tavolo.</p>}
    <label className="field">Mostra avvisi<select value={level} onChange={(e) => setLevel(e.target.value as typeof level)}><option value="all">Tutti</option>{(['error', 'warning', 'info'] as const).map((kind) => <option key={kind} value={kind}>{LEVEL[kind]}</option>)}</select></label>
    {shown.map((issue) => <article key={issue.id} className="callout stack tight" style={{ borderLeftColor: issue.level === 'error' ? 'var(--fear)' : issue.level === 'warning' ? 'var(--hope)' : 'var(--line)' }}>
      <strong>{LEVEL[issue.level]} · {issue.message}</strong>
      {issue.sceneId && <small>{adventure.parts.flatMap((p) => p.scenes).find((s) => s.id === issue.sceneId)?.title ?? issue.sceneId}</small>}
      <p>{issue.fix}</p>
      <div className="row tight">
        {issue.sceneId && <button className="small" onClick={() => onScene(issue.sceneId!)}>Apri la scena</button>}
        {issue.action === 'atmosphere' && <button className="small ghost" onClick={() => navigate({ view: 'atmosphere' })}>Apri Atmosfera</button>}
        {issue.action === 'map' && <button className="small ghost" onClick={() => navigate({ view: 'campaign', tab: 'mappa' })}>Apri Mappa</button>}
        {issue.area === 'place' && <button className="small ghost" onClick={() => navigate({ view: 'campaign', tab: 'luoghi' })}>Apri Luoghi</button>}
      </div>
    </article>)}
    {shown.length === 0 && issues.length > 0 && <p className="muted">Nessun avviso di questo tipo.</p>}
  </section>
}
