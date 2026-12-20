import { useState } from 'react'
import { TRAITS } from '../rules/constants.ts'
import { requestDetails, requestTitle } from '../rules/rollRequest.ts'
import { uid, useStore } from '../store/useStore.ts'
import type { RollRequest, TraitKey } from '../types.ts'
import { Field } from './common.tsx'
import { usePcsInPlay } from './usePcsInPlay.ts'

/** Il GM chiede un tiro: compare a tutta pagina sullo schermo giocatori finché il tiro non arriva */
export function RollRequestForm() {
  const pcs = usePcsInPlay()
  const request = useStore((s) => s.playerScreen.rollRequest)
  const setPlayerScreen = useStore((s) => s.setPlayerScreen)
  const [pcId, setPcId] = useState<string>('')
  const [trait, setTrait] = useState<TraitKey | ''>('agility')
  const [reason, setReason] = useState('')
  const [advantage, setAdvantage] = useState<RollRequest['advantage']>('none')
  const [difficulty, setDifficulty] = useState<number | ''>(12)
  const [showDifficulty, setShowDifficulty] = useState(true)
  const [reaction, setReaction] = useState(false)

  const send = () => {
    const pc = pcs.find((p) => p.id === pcId)
    setPlayerScreen({
      rollRequest: {
        id: uid('req'),
        pcId: pc?.id ?? null,
        pcName: pc?.name ?? null,
        trait: trait || null,
        reason: reason.trim(),
        advantage,
        difficulty: difficulty === '' ? null : difficulty,
        showDifficulty,
        reaction,
        rolled: [],
        ts: Date.now(),
      },
    })
  }

  return (
    <section className="stack tight">
      <h3>Richiesta di tiro</h3>
      {request ? (
        <div className="callout row between">
          <span>
            <b>{requestTitle(request)}</b> · {request.pcName ?? 'tutto il gruppo'}
            {requestDetails(request).length > 0 && ` · ${requestDetails(request).join(' · ')}`}
            {!request.pcName && request.rolled.length > 0 && ` · hanno tirato: ${request.rolled.join(', ')}`}
          </span>
          <button className="small" onClick={() => setPlayerScreen({ rollRequest: null })}>
            Ritira
          </button>
        </div>
      ) : (
        <small className="muted">Compare a tutta pagina sullo schermo giocatori e sparisce quando il tiro arriva dal pannello dei dadi (per il gruppo, quando hanno tirato tutti).</small>
      )}
      <div className="fields">
        <Field label="Chi tira">
          <select value={pcId} onChange={(e) => setPcId(e.target.value)}>
            <option value="">Tutto il gruppo</option>
            {pcs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tratto">
          <select value={trait} onChange={(e) => setTrait(e.target.value as TraitKey | '')}>
            <option value="">A scelta</option>
            {TRAITS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vantaggio">
          <select value={advantage} onChange={(e) => setAdvantage(e.target.value as RollRequest['advantage'])}>
            <option value="none">Nessuno</option>
            <option value="advantage">Vantaggio</option>
            <option value="disadvantage">Svantaggio</option>
          </select>
        </Field>
        <Field label="Difficoltà">
          <input type="number" min={1} max={40} value={difficulty} onChange={(e) => setDifficulty(e.target.value === '' ? '' : Number(e.target.value))} />
        </Field>
      </div>
      <Field label="Che cosa (facoltativo)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Saltare il crepaccio prima che crolli" />
      </Field>
      <div className="row tight">
        <label>
          <input type="checkbox" checked={showDifficulty} onChange={(e) => setShowDifficulty(e.target.checked)} /> Mostra la Difficoltà
        </label>
        <label>
          <input type="checkbox" checked={reaction} onChange={(e) => setReaction(e.target.checked)} /> Tiro di reazione
        </label>
      </div>
      <div className="row">
        <button className="primary" onClick={send} disabled={!pcs.length}>
          {request ? 'Sostituisci la richiesta' : 'Mostra la richiesta'}
        </button>
      </div>
    </section>
  )
}
