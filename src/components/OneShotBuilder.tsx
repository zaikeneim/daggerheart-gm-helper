import { useState } from 'react'
import { GM_BEATS, PROLOGUE_BLANKS, PROLOGUE_TEMPLATE, type OneShotBlank } from '../data/oneshot.ts'
import { assignBlanks, fillPrologue, randomChoices } from '../rules/oneshot.ts'
import { useStore } from '../store/useStore.ts'
import { copyText, pick } from '../utils.ts'
import { Icon } from './ui/Icon.tsx'

function BlankRow({ blank, value, who, onChange }: { blank: OneShotBlank; value: string; who?: string; onChange: (v: string) => void }) {
  const custom = value !== '' && !blank.options.includes(value)
  return (
    <div className="row tight">
      <span style={{ minWidth: '11rem' }}>
        {blank.label}
        {who && <small className="muted"> — {who}</small>}
      </span>
      <select value={custom ? '__custom' : value} onChange={(e) => onChange(e.target.value === '__custom' ? ' ' : e.target.value)} aria-label={blank.label}>
        <option value="">—</option>
        {blank.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value="__custom">Risposta libera…</option>
      </select>
      {custom && <input value={value.trimStart()} onChange={(e) => onChange(e.target.value)} aria-label={`${blank.label}: risposta libera`} style={{ flex: 1, minWidth: '8rem' }} />}
      <button className="small ghost" onClick={() => onChange(pick(blank.options))} aria-label={`${blank.label} a caso`}>
        <Icon name="dice" />
      </button>
    </div>
  )
}

/** One-shot in quindici minuti (manuale p. 186): prologo condiviso, pausa, quattro snodi del GM */
export function OneShotBuilder() {
  const pcs = useStore((s) => s.pcs)
  const { setPlayerScreen, setNotes, addLog } = useStore.getState()
  const [prologue, setPrologue] = useState<Record<string, string>>({})
  const [beats, setBeats] = useState<Record<string, string>>({})
  const players = pcs.map((p, i) => p.player || p.name || `Giocatore ${i + 1}`)
  const who = assignBlanks(PROLOGUE_BLANKS, players)
  const text = fillPrologue(PROLOGUE_TEMPLATE, prologue)
  const complete = PROLOGUE_BLANKS.every((b) => prologue[b.id]?.trim())
  const hooks = pcs.flatMap((p) => p.hooks.split('\n').map((h) => h.trim()).filter(Boolean).slice(0, 1).map((h) => `${p.name}: ${h}`))

  function save() {
    const plan = GM_BEATS.filter((b) => beats[b.id]?.trim()).map((b) => `- ${b.label} ${beats[b.id].trim()}`)
    const notes = useStore.getState().notes
    setNotes(`${notes ? `${notes}\n\n` : ''}Prologo: ${text}${plan.length ? `\n${plan.join('\n')}` : ''}`)
    addLog('note', 'One-shot: prologo e snodi salvati nelle note di sessione')
  }

  return (
    <div className="stack tight">
      <small className="muted">
        1. Leggi il prologo e chiedi a ogni giocatore, a turno, di riempire uno spazio. 2. Rileggetelo intero e fate domande. 3. Quindici minuti di pausa: tu scegli gli snodi e li leghi ai background. Poi si gioca, senza preparare troppo.
      </small>
      <h4>Prologo (i giocatori)</h4>
      {PROLOGUE_BLANKS.map((b) => (
        <BlankRow key={b.id} blank={b} value={prologue[b.id] ?? ''} who={who[b.id]} onChange={(v) => setPrologue({ ...prologue, [b.id]: v })} />
      ))}
      <div className="row tight">
        <button className="small" onClick={() => setPrologue(randomChoices(PROLOGUE_BLANKS))}>
          <Icon name="dice" /> Tutto a caso
        </button>
        <button className="small ghost" onClick={() => setPrologue({})}>
          Svuota
        </button>
      </div>
      <p className="generated">{text}</p>
      <div className="row tight">
        <button className="small" disabled={!complete} onClick={() => setPlayerScreen({ sceneTitle: 'Prologo', sceneText: text })}>
          <Icon name="screen" /> Ai giocatori
        </button>
        <button className="small ghost" onClick={() => copyText(text)}>
          Copia
        </button>
      </div>

      <h4>Snodi (il GM, durante la pausa)</h4>
      {GM_BEATS.map((b) => (
        <BlankRow key={b.id} blank={b} value={beats[b.id] ?? ''} onChange={(v) => setBeats({ ...beats, [b.id]: v })} />
      ))}
      {hooks.length > 0 && (
        <small className="muted">
          Lega gli snodi ai background: {hooks.join(' · ')}. Più storie dei PG entrano nell’avventura, più scelte sensate faranno i giocatori.
        </small>
      )}
      <button className="small" onClick={save}>
        Salva prologo e snodi nelle note di sessione
      </button>
    </div>
  )
}
