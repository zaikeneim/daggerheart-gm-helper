import { useState } from 'react'
import { completingThisWeek, isActive, MAIN_STEPS, nationObjectives, nationsInPlay, newObjective, objectiveKind, objectiveProblem, SECONDARY_STEPS } from '../../rules/fiveBanners.ts'
import { useStore, uid } from '../../store/useStore.ts'
import { advanceNationWeek } from '../../store/campaignTimeActions.ts'
import { nationWeeksDue } from '../../rules/campaignTime.ts'
import { rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { confirmDialog } from '../ui/dialogStore.ts'

const KIND_LABEL = { main: 'principale', secondary: 'secondario', other: 'del GM' } as const

/** Settimana delle nazioni: compare quando qualche fazione ha conti «Nazione: …» (come quelli del modello) */
export function BannersPanel() {
  const factions = useStore((s) => s.campaign.factions)
  const countdowns = useStore((s) => s.countdowns)
  const calendar = useStore((s) => s.campaign.calendar)
  let due = 0, timeProblem = ''
  try { due = calendar ? nationWeeksDue(calendar) : 0 } catch (error) { timeProblem = error instanceof Error ? error.message : 'Calendario non valido.' }
  const nations = nationsInPlay(factions, countdowns)
  const [choices, setChoices] = useState<Record<string, string | null>>({})
  const [nation, setNation] = useState('')
  const [kind, setKind] = useState<'main' | 'secondary'>('secondary')
  const [steps, setSteps] = useState(SECONDARY_STEPS.min)
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  if (nations.length === 0) return null

  const week = async () => {
    const s = useStore.getState()
    const stamp = rollCommandStamp()
    const many = completingThisWeek(s.countdowns, choices)
    if (many > 2 && !(await confirmDialog({ title: `${many} obiettivi compiuti in una settimana?`, message: 'Il manuale consiglia di scaglionare i conti: uno o due cambi del panorama politico a settimana mantengono la tensione.', confirmLabel: 'Avanza comunque' }))) return
    const r = advanceNationWeek(stamp, choices, uid('nation-week'))
    if (r.problem) return setMessage(r.problem)
    setChoices({})
    setMessage(r.completed!.length ? `Obiettivi compiuti: ${r.completed!.map((c) => c.name).join('; ')}. Scegli per ognuno un nuovo obiettivo, come dettano gli sviluppi della storia.` : '')
  }

  const target = nation || nations[0].name
  const add = () => {
    const n = kind === 'main' ? MAIN_STEPS : steps
    const problem = objectiveProblem(target, kind, n, text, useStore.getState().countdowns)
    if (problem) return setMessage(problem)
    useStore.getState().addCountdown(newObjective(target, kind, n, text))
    useStore.getState().addLog('countdown', `${target}: nuovo obiettivo ${KIND_LABEL[kind]} (${n} passi) — ${text.trim()}`)
    setText('')
    setMessage('')
  }

  return (
    <details className="panel stack">
      <summary>
        <b>Settimana delle nazioni</b> · {nations.length} nazioni con obiettivi
      </summary>
      <div className="stack">
        <p className="muted">
          Ogni settimana in gioco scegli un conto per nazione da far avanzare; la storia può farli salire o scendere anche fuori dalla settimana. Una nazione ha un obiettivo principale da {MAIN_STEPS} passi e fino a due secondari da {SECONDARY_STEPS.min} a {SECONDARY_STEPS.max}.
        </p>
        {nations.map((f) => {
          const list = nationObjectives(f.name, countdowns)
          return (
            <fieldset key={f.id} className="plain">
              <legend>{f.name}</legend>
              <div className="row tight">
                <label>
                  <input type="radio" name={`week-${f.id}`} checked={!choices[f.name]} onChange={() => setChoices({ ...choices, [f.name]: null })} /> nessuno
                </label>
                {list.map((cd) => (
                  <label key={cd.id} className={isActive(cd) ? '' : 'muted'}>
                    <input type="radio" name={`week-${f.id}`} disabled={!isActive(cd)} checked={choices[f.name] === cd.id} onChange={() => setChoices({ ...choices, [f.name]: cd.id })} /> {cd.name.slice(f.name.length + 1).trim()} · {cd.current}/{cd.start} · {KIND_LABEL[objectiveKind(cd)]}
                    {!isActive(cd) && (cd.paused ? ' · in pausa' : ' · compiuto')}
                  </label>
                ))}
              </div>
            </fieldset>
          )
        })}
        {calendar && <small>{timeProblem || (due ? `${due} settimane trascorse ancora da risolvere. Questa conferma conserva la data corrente.` : `Questa conferma avanza anche il calendario di una settimana di ${calendar.definition.weekdays.length} giorni.`)}</small>}
        <button className="primary" disabled={!!timeProblem} onClick={() => void week()}>
          Settimana in gioco: avanza i conti scelti
        </button>
        <div className="row tight">
          <select aria-label="Nazione del nuovo obiettivo" value={target} onChange={(e) => setNation(e.target.value)}>
            {nations.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
          <select aria-label="Tipo di obiettivo" value={kind} onChange={(e) => setKind(e.target.value as 'main' | 'secondary')}>
            <option value="main">Principale ({MAIN_STEPS} passi)</option>
            <option value="secondary">Secondario</option>
          </select>
          {kind === 'secondary' && (
            <input aria-label="Passi dell’obiettivo secondario" type="number" min={SECONDARY_STEPS.min} max={SECONDARY_STEPS.max} value={steps} onChange={(e) => setSteps(Number(e.target.value))} style={{ width: '4rem' }} />
          )}
          <input aria-label="Obiettivo" placeholder="Che cosa vuole ottenere" value={text} onChange={(e) => setText(e.target.value)} className="grow" />
          <button className="small" onClick={add}>
            Nuovo obiettivo
          </button>
        </div>
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  )
}
