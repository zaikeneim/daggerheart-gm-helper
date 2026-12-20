import { lazy, Suspense, useState } from 'react'
import { COLOSSI, colossusTrackers, emptyColossus, isSaturated, kudamatEmerges, kudamatThresholds, POWER_LIMIT, resolveAccumulation, type ColossusState } from '../../rules/colossus.ts'
import { useStore } from '../../store/useStore.ts'
import type { CampaignTracker } from '../../types.ts'
import { confirmDialog } from '../ui/dialogStore.ts'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'

const RestModal = lazy(() => import('../RestModal.tsx').then((m) => ({ default: m.RestModal })))

/** Il Risveglio di Kudamat: compare quando il modello ha creato i suoi due tracciati negli Strumenti */
export function ColossusPanel() {
  const trackers = useStore((s) => s.campaign.trackers)
  const saved = useStore((s) => s.campaign.colossus)
  const { power, accumulation } = colossusTrackers(trackers)
  const state = saved ?? emptyColossus()
  const [table, setTable] = useState('')
  const [message, setMessage] = useState('')
  const [restKind, setRestKind] = useState<'short' | 'long' | null>(null)
  if (!power || !accumulation) return null

  /** Scrive tracciati, stato e diario insieme, sui valori aggiornati dello store */
  const commit = (next: { power?: CampaignTracker; accumulation?: CampaignTracker; state?: ColossusState }, log: string) => {
    const s = useStore.getState()
    s.setCampaign({
      trackers: s.campaign.trackers.map((t) => (t.id === next.power?.id ? next.power : t.id === next.accumulation?.id ? next.accumulation : t)),
      ...(next.state ? { colossus: next.state } : {}),
    })
    s.addLog('note', log)
  }
  const fresh = () => colossusTrackers(useStore.getState().campaign.trackers)
  const current = () => useStore.getState().campaign.colossus ?? emptyColossus()

  const resolve = async (felled: boolean) => {
    const stamp = rollCommandStamp(), changed = rollCommandProblem(stamp)
    if (changed) return setMessage(changed)
    const typed = table.trim() ? table.trim().split(/[\s,;]+/).map(Number) : undefined
    const { power: p, accumulation: a } = fresh()
    if (!p || !a) return setMessage('Tracciati non più disponibili: riapri il pannello.')
    if (felled && !(await confirmDialog({ title: 'Colosso sconfitto?', message: `Si tirano ${a!.value} d12 per il Potere di Kudamat, l’indicatore torna a 1 e la caccia finisce. I PG salgono subito di livello.`, confirmLabel: 'Conferma' }))) return
    const stale = rollCommandProblem(stamp)
    if (stale) return setMessage(stale)
    const r = resolveAccumulation(p, a, typed)
    if (!r.power) return setMessage(r.problem!)
    const st = current()
    const nextState: ColossusState = felled ? { phase: 'interlude', felled: Math.min(COLOSSI, st.felled + 1) } : st
    commit(
      { power: r.power, accumulation: r.accumulation, state: nextState },
      `${felled ? `Colosso sconfitto (${nextState.felled}/${COLOSSI}). ` : 'Indicatore saturo. '}Potere di Kudamat +${r.gained} (d12: ${r.dice!.join(', ')}) = ${r.power.value}`,
    )
    setTable('')
    setMessage(felled ? 'I PG salgono subito di livello: il frammento d’anima è in frantumi. Inizia l’intermezzo.' : '')
  }

  const emerges = kudamatEmerges(power.value, state.felled)
  const thresholds = kudamatThresholds(power.value)
  return (
    <details className="panel stack">
      <summary>
        <b>Il Risveglio di Kudamat</b> · Potere {power.value}/{POWER_LIMIT} · colossi sconfitti {state.felled}/{COLOSSI} · {state.phase === 'hunt' ? 'caccia' : 'intermezzo'}
      </summary>
      <div className="stack">
        <p className="muted">
          Durante la caccia ogni riposo breve segna una casella dell’indicatore e ogni riposo lungo due. Il dialogo Riposo registra tutto insieme; i pulsanti qui lo aprono senza segnare altre caselle. Quando l’indicatore si satura durante il riposo, lo stesso dialogo risolve i d12. Quando un colosso cade, usa la conferma qui sotto.
        </p>
        <div className="row tight">
          <span className="tag">
            Indicatore {accumulation.value}
            {accumulation.max !== null ? `/${accumulation.max}` : ''}
          </span>
          {accumulation.max === null && <small className="muted">Imposta negli Strumenti il numero di caselle del manuale, per riconoscere l’indicatore saturo.</small>}
        </div>
        {state.phase === 'interlude' ? (
          <button className="small" onClick={() => commit({ state: { ...current(), phase: 'hunt' } }, 'Un nuovo colosso è sorto: inizia la caccia')} disabled={state.felled >= COLOSSI}>
            Un nuovo colosso è sorto: inizia la caccia
          </button>
        ) : (
          <div className="row tight">
            <button className="small" onClick={() => setRestKind('short')}>
              Riposo breve in caccia (+1)
            </button>
            <button className="small" onClick={() => setRestKind('long')}>
              Riposo lungo in caccia (+2)
            </button>
          </div>
        )}
        <div className="row tight">
          <input aria-label="d12 tirati al tavolo per il Potere" placeholder={`${accumulation.value} d12 al tavolo (vuoto = app)`} value={table} onChange={(e) => setTable(e.target.value)} />
          <button className="small" disabled={!isSaturated(accumulation)} onClick={() => void resolve(false)}>
            Indicatore saturo: tira i d12
          </button>
          <button className="small primary" disabled={state.phase !== 'hunt'} onClick={() => void resolve(true)}>
            Colosso sconfitto
          </button>
        </div>
        {emerges && (
          <p className="callout fear" role="status">
            Kudamat emerge dal Monte Godfell: costruiscilo come avversario Colosso con soglia Maggiore {thresholds.major} e Grave {thresholds.severe}.
          </p>
        )}
        {message && <p role="status">{message}</p>}
        {restKind && <Suspense fallback={<p>Apertura riposo…</p>}><RestModal initialKind={restKind} onClose={() => setRestKind(null)} /></Suspense>}
      </div>
    </details>
  )
}
