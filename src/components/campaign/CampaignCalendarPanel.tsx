import { useState } from 'react'
import { calendarDate, calendarEntries, calendarPhase, calendarTime, daysPerYear, defaultCalendarDefinition, formatCalendarTime, validateCampaignCalendar, type CalendarDate, type CalendarDefinition, type CalendarEntry, type CampaignCalendar } from '../../rules/campaignCalendar.ts'
import { saveCampaignCalendar } from '../../store/calendarActions.ts'
import { historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Modal } from '../common.tsx'
import { confirmDialog } from '../ui/dialogStore.ts'
import { CalendarDefinitionEditor } from './CalendarDefinitionEditor.tsx'

function DateFields({ label, definition, value, onChange }: { label: string; definition: CalendarDefinition; value: CalendarDate; onChange: (value: CalendarDate) => void }) {
  const number = (key: 'year' | 'day' | 'hour' | 'minute', title: string, min?: number, max?: number) => <label className="field">{title}<input aria-label={`${label}: ${title}`} type="number" required step="1" min={min} max={max} value={Number.isNaN(value[key]) ? '' : value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.valueAsNumber })} /></label>
  return <fieldset className="plain stack"><legend>{label}</legend><div className="grid cols-3">
    {number('year', 'Anno')}
    <label className="field">Mese<select aria-label={`${label}: Mese`} value={value.month} onChange={(e) => onChange({ ...value, month: Number(e.target.value) })}>{definition.months.map((m, i) => <option key={i} value={i + 1}>{m.name}</option>)}</select></label>
    {number('day', 'Giorno', 1, definition.months[value.month - 1]?.days)}
    {number('hour', 'Ora', 0, Math.floor((definition.minutesPerDay - 1) / 60))}
    {number('minute', 'Minuti', 0, 59)}
  </div></fieldset>
}

function CalendarEntryEditor({ calendar, initial, onClose }: { calendar: CampaignCalendar; initial?: CalendarEntry; onClose: () => void }) {
  const [stamp] = useState(historyCommandStamp)
  const [start, setStart] = useState(() => calendarDate(calendar.definition, initial?.start ?? calendar.now))
  const [end, setEnd] = useState(() => calendarDate(calendar.definition, initial?.end ?? calendar.now))
  const [title, setTitle] = useState(initial?.title ?? '')
  const [participants, setParticipants] = useState(initial?.participants ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [problem, setProblem] = useState('')
  return <Modal title={initial ? 'Modifica attività' : 'Nuova attività'} onClose={onClose} wide>
    <form className="stack" onSubmit={(event) => {
      event.preventDefault()
      try {
        const entry: CalendarEntry = { id: initial?.id ?? uid('cal'), title: title.trim(), participants: participants.trim(), notes, start: calendarTime(calendar.definition, start), end: calendarTime(calendar.definition, end) }
        const entries = initial ? calendar.entries.map((e) => e.id === initial.id ? entry : e) : [...calendar.entries, entry]
        const error = saveCampaignCalendar(stamp, { ...calendar, entries })
        if (error) setProblem(error)
        else onClose()
      } catch (error) { setProblem((error as Error).message) }
    }}>
      <label className="field">Titolo attività<input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Es. Viaggio verso le cascate" /></label>
      <label className="field">PG coinvolti<input value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="Es. Tutto il gruppo, oppure i nomi dei PG" /></label>
      <DateFields label="Inizio attività" definition={calendar.definition} value={start} onChange={setStart} />
      <DateFields label="Fine attività" definition={calendar.definition} value={end} onChange={setEnd} />
      <label className="field">Cosa hanno fatto i PG<textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <small className="muted">Il periodo include inizio e fine. Salvare un’attività non sposta la data corrente.</small>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" type="submit">Salva attività</button><button type="button" onClick={onClose}>Annulla</button></div>
    </form>
  </Modal>
}

export function CampaignCalendarPanel() {
  const campaignId = useStore((s) => s.activeCampaignId)
  const raw = useStore((s) => s.campaign.calendar)
  if (raw !== undefined) {
    try { validateCampaignCalendar(raw) }
    catch (error) { return <section className="panel stack"><h2>Calendario della campagna</h2><p role="alert">{(error as Error).message} I dati originali sono conservati: controlla il backup prima di correggerli.</p></section> }
  }
  return <CalendarPanel key={campaignId} calendar={raw} />
}

function CalendarPanel({ calendar }: { calendar?: CampaignCalendar }) {
  const [configuring, setConfiguring] = useState(false)
  const [editing, setEditing] = useState<CalendarEntry | 'new' | null>(null)
  const [problem, setProblem] = useState('')
  const [amount, setAmount] = useState(1)
  const [unit, setUnit] = useState<'minutes' | 'hours' | 'days' | 'weeks' | 'years'>('days')
  const [settingDate, setSettingDate] = useState(false)
  const [query, setQuery] = useState('')
  const [filtering, setFiltering] = useState(false)
  const [from, setFrom] = useState<CalendarDate | null>(null)
  const [to, setTo] = useState<CalendarDate | null>(null)
  const stamp = historyCommandStamp()
  if (!calendar) return <section className="panel stack">
    <h2>Calendario della campagna</h2>
    <p>Definisci il tempo del mondo e annota le attività dei PG per data o periodo. Calendario e cronologia restano privati al GM.</p>
    <button className="primary" onClick={() => setConfiguring(true)}>Crea calendario</button>
    {configuring && <CalendarDefinitionEditor initial={{ definition: defaultCalendarDefinition(), now: 0, entries: [] }} onClose={() => setConfiguring(false)} />}
  </section>
  const d = calendar.definition
  let filtered: CalendarEntry[] = []
  let filterProblem = ''
  try {
    const start = filtering && from ? calendarTime(d, from) : undefined
    const end = filtering && to ? calendarTime(d, to) : undefined
    if (start !== undefined && end !== undefined && end < start) throw new Error('Il periodo di ricerca termina prima dell’inizio.')
    filtered = calendarEntries(calendar.entries, query, start, end)
  } catch (error) { filterProblem = (error as Error).message }
  const save = (next: CampaignCalendar) => setProblem(saveCampaignCalendar(stamp, next) ?? '')
  return <div className="stack">
    <section className="panel stack">
      <div className="row between"><h2>Calendario della campagna</h2><button onClick={() => setConfiguring(true)}>Configura calendario</button></div>
      <p>Tempo del mondo e attività dei PG, privati al GM.</p>
      <strong role="status" aria-label="Data corrente">{formatCalendarTime(d, calendar.now)}</strong>
      {calendarPhase(d, calendar.now) && <p role="status" aria-label="Fase corrente">{calendarPhase(d, calendar.now)}</p>}
      <small className="muted">Anno: {daysPerYear(d)} giorni · Settimana: {d.weekdays.length} giorni · Giorno: {Math.floor(d.minutesPerDay / 60)} ore e {d.minutesPerDay % 60} minuti</small>
      <form className="row" onSubmit={(event) => {
        event.preventDefault()
        if (!Number.isSafeInteger(amount) || amount < 1) return setProblem('Indica una quantità intera positiva.')
        const duration = { minutes: 1, hours: 60, days: d.minutesPerDay, weeks: d.weekdays.length * d.minutesPerDay, years: daysPerYear(d) * d.minutesPerDay }[unit]
        save({ ...calendar, now: calendar.now + amount * duration })
      }}>
        <label className="field">Tempo da trascorrere<input type="number" required min="1" step="1" value={Number.isNaN(amount) ? '' : amount} onChange={(e) => setAmount(e.target.valueAsNumber)} /></label>
        <label className="field">Unità di tempo<select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}><option value="minutes">Minuti</option><option value="hours">Ore</option><option value="days">Giorni</option><option value="weeks">Settimane</option><option value="years">Anni</option></select></label>
        <button className="primary" type="submit">Fai trascorrere il tempo</button>
        <button type="button" onClick={() => setSettingDate(true)}>Imposta data corrente</button>
      </form>
      {problem && <p role="alert">{problem}</p>}
    </section>
    <section className="panel stack">
      <div className="row between"><h3>Attività dei PG</h3><button className="primary" onClick={() => setEditing('new')}>+ Nuova attività</button></div>
      <label className="field">Cerca attività<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Titolo, PG o descrizione" /></label>
      <label><input type="checkbox" checked={filtering} onChange={(e) => {
        setFiltering(e.target.checked)
        if (!from) setFrom(calendarDate(d, Math.floor(calendar.now / d.minutesPerDay) * d.minutesPerDay))
        if (!to) setTo(calendarDate(d, Math.floor(calendar.now / d.minutesPerDay) * d.minutesPerDay + d.minutesPerDay - 1))
      }} /> Filtra per periodo</label>
      {filtering && from && to && <div className="grid cols-2"><DateFields label="Periodo dal" definition={d} value={from} onChange={setFrom} /><DateFields label="Periodo al" definition={d} value={to} onChange={setTo} /></div>}
      {filterProblem ? <p role="alert">{filterProblem}</p> : <>
        <small className="muted">{filtered.length} di {calendar.entries.length} attività · ordine cronologico · include le attività che attraversano il periodo cercato</small>
        {!filtered.length && <p>Nessuna attività nel periodo o nella ricerca.</p>}
        {filtered.map((entry) => <article className="panel stack" key={entry.id}>
          <div className="row between"><h4>{entry.title}</h4><div className="row"><button onClick={() => setEditing(entry)} aria-label={`Modifica attività: ${entry.title}`}>Modifica</button><button onClick={async () => {
            if (!await confirmDialog({ title: 'Eliminare questa attività?', message: entry.title, confirmLabel: 'Elimina', danger: true })) return
            setProblem(saveCampaignCalendar(stamp, { ...calendar, entries: calendar.entries.filter((e) => e.id !== entry.id) }) ?? '')
          }} aria-label={`Elimina attività: ${entry.title}`}>Elimina</button></div></div>
          <div>{formatCalendarTime(d, entry.start)}{entry.end !== entry.start && <> — {formatCalendarTime(d, entry.end)}</>}</div>
          {entry.participants && <p><b>PG:</b> {entry.participants}</p>}
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{entry.notes}</p>
        </article>)}
      </>}
    </section>
    {configuring && <CalendarDefinitionEditor initial={calendar} onClose={() => setConfiguring(false)} />}
    {settingDate && <CurrentDateEditor calendar={calendar} onClose={() => setSettingDate(false)} />}
    {editing && <CalendarEntryEditor calendar={calendar} initial={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
  </div>
}

function CurrentDateEditor({ calendar, onClose }: { calendar: CampaignCalendar; onClose: () => void }) {
  const [stamp] = useState(historyCommandStamp)
  const [date, setDate] = useState(() => calendarDate(calendar.definition, calendar.now))
  const [problem, setProblem] = useState('')
  return <Modal title="Imposta data corrente" onClose={onClose}>
    <form className="stack" onSubmit={(event) => {
      event.preventDefault()
      try {
        const error = saveCampaignCalendar(stamp, { ...calendar, now: calendarTime(calendar.definition, date) })
        if (error) setProblem(error)
        else onClose()
      } catch (error) { setProblem((error as Error).message) }
    }}>
      <DateFields label="Data corrente" definition={calendar.definition} value={date} onChange={setDate} />
      <p>Puoi correggere la data anche all’indietro. Le attività registrate conservano il loro periodo.</p>
      {problem && <p role="alert">{problem}</p>}
      <button className="primary" type="submit">Salva data corrente</button>
    </form>
  </Modal>
}
