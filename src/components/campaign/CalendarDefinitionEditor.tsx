import { useState } from 'react'
import { daysPerYear, validateCalendarDefinition, type CalendarDefinition, type CampaignCalendar } from '../../rules/campaignCalendar.ts'
import { saveCampaignCalendar } from '../../store/calendarActions.ts'
import { historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

export function CalendarDefinitionEditor({ initial, onClose }: { initial: CampaignCalendar; onClose: () => void }) {
  const [draft, setDefinition] = useState(() => structuredClone(initial.definition))
  const [dayHours, setDayHours] = useState(() => String(Math.floor(initial.definition.minutesPerDay / 60)))
  const [dayMinutes, setDayMinutes] = useState(() => String(initial.definition.minutesPerDay % 60))
  const definition = { ...draft, minutesPerDay: Number(dayHours) * 60 + Number(dayMinutes) }
  const numberValue = (value: number) => Number.isNaN(value) ? '' : value
  const [stamp] = useState(historyCommandStamp)
  const [problem, setProblem] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const patch = (value: Partial<CalendarDefinition>) => setDefinition((d) => ({ ...d, ...value }))
  const needsAcknowledgement = (initial.entries.length > 0 || initial.now !== 0) && JSON.stringify(definition) !== JSON.stringify(initial.definition)
  const resize = (kind: 'months' | 'weekdays', count: number) => {
    if (!Number.isInteger(count) || count < 1 || count > 100) return
    if (kind === 'months') patch({ months: Array.from({ length: count }, (_, i) => definition.months[i] ?? { name: t('Mese {i}', { i: i + 1 }), days: 30 }) })
    else patch({ weekdays: Array.from({ length: count }, (_, i) => definition.weekdays[i] ?? t('Giorno {i}', { i: i + 1 })) })
  }
  return <Modal title={t('Configura calendario')} onClose={onClose} wide>
    <form className="stack" onSubmit={(event) => {
      event.preventDefault()
      try { validateCalendarDefinition(definition) }
      catch (error) { return setProblem((error as Error).message) }
      if (needsAcknowledgement && !acknowledged) return setProblem(t('Conferma il ricalcolo delle date prima di salvare.'))
      const error = saveCampaignCalendar(stamp, { ...initial, definition })
      if (error) setProblem(error)
      else onClose()
    }}>
      <p>{t('Il primo giorno del primo mese dell’anno iniziale è il riferimento: primo giorno della settimana e prima fase del ciclo. Imposta poi la data corrente nella campagna.')}</p>
      <div className="grid cols-2">
        <label className="field">{t('Sistema di riferimento')}<input required value={definition.eraName} onChange={(e) => patch({ eraName: e.target.value })} placeholder={t('Es. Era delle Cascate')} /></label>
        <label className="field">{t('Anno iniziale')}<input type="number" required step="1" min={-1_000_000_000} max={1_000_000_000} value={numberValue(definition.startingYear)} onChange={(e) => patch({ startingYear: e.target.valueAsNumber })} /></label>
      </div>
      <fieldset className="plain stack">
        <legend>{t('Durata del giorno')}</legend>
        <div className="row">
          <label className="field">{t('Ore per giorno')}<input type="number" min="0" max="1000" step="1" required value={dayHours} onChange={(e) => setDayHours(e.target.value)} /></label>
          <label className="field">{t('Minuti aggiuntivi per giorno')}<input type="number" min="0" max="59" step="1" required value={dayMinutes} onChange={(e) => setDayMinutes(e.target.value)} /></label>
        </div>
      </fieldset>
      <fieldset className="plain stack">
        <legend>{t('Mesi e durata dell’anno')}</legend>
        <label className="field">{t('Numero di mesi')}<input type="number" min="1" max="100" step="1" value={definition.months.length} onChange={(e) => resize('months', e.target.valueAsNumber)} /></label>
        <div className="grid cols-3">{definition.months.map((month, i) => <div className="row" key={i}>
          <label className="field grow">{t('Nome mese {n}', { n: i + 1 })}<input required value={month.name} onChange={(e) => patch({ months: definition.months.map((m, at) => at === i ? { ...m, name: e.target.value } : m) })} /></label>
          <label className="field">{t('Giorni mese {n}', { n: i + 1 })}<input type="number" required min="1" max="100000" step="1" value={numberValue(month.days)} onChange={(e) => patch({ months: definition.months.map((m, at) => at === i ? { ...m, days: e.target.valueAsNumber } : m) })} /></label>
        </div>)}</div>
        <p role="status">{t('Un anno: {daysPerYear} giorni ·', { daysPerYear: daysPerYear(definition) })}{' '}{daysPerYear(definition) * definition.minutesPerDay / 60}{' '}{t('ore. La durata deriva dalla somma dei mesi; ogni anno usa la stessa struttura.')}</p>
      </fieldset>
      <fieldset className="plain stack">
        <legend>{t('Settimana')}</legend>
        <label className="field">{t('Giorni per settimana')}<input type="number" min="1" max="100" step="1" value={definition.weekdays.length} onChange={(e) => resize('weekdays', e.target.valueAsNumber)} /></label>
        <div className="grid cols-3">{definition.weekdays.map((name, i) => <label className="field" key={i}>{t('Nome giorno {n}', { n: i + 1 })}<input required value={name} onChange={(e) => patch({ weekdays: definition.weekdays.map((n, at) => at === i ? e.target.value : n) })} /></label>)}</div>
      </fieldset>
      <fieldset className="plain stack">
        <legend>{t('Ciclo luce e buio (facoltativo)')}</legend>
        <p>{t('Fasi ripetute in giorni interi, indipendenti da mesi e settimane. Senza fasi, il calendario non indica la luce.')}</p>
        <div className="row">
          <button type="button" onClick={() => patch({ weekdays: Array.from({ length: 14 }, (_, i) => `${i < 7 ? t('Luce') : t('Buio')} ${i % 7 + 1}`), phases: [{ name: t('Luce'), days: 7 }, { name: t('Buio'), days: 7 }] })}>{t('Usa 7 giorni di luce e 7 di buio')}</button>
          <button type="button" disabled={definition.phases.length >= 100} onClick={() => patch({ phases: [...definition.phases, { name: t('Nuova fase'), days: 1 }] })}>{t('+ Fase')}</button>
        </div>
        {definition.phases.map((phase, i) => <div className="row" key={i}>
          <label className="field grow">{t('Nome fase {n}', { n: i + 1 })}<input required value={phase.name} onChange={(e) => patch({ phases: definition.phases.map((p, at) => at === i ? { ...p, name: e.target.value } : p) })} /></label>
          <label className="field">{t('Giorni fase {n}', { n: i + 1 })}<input type="number" required min="1" max="100000" step="1" value={numberValue(phase.days)} onChange={(e) => patch({ phases: definition.phases.map((p, at) => at === i ? { ...p, days: e.target.valueAsNumber } : p) })} /></label>
          <button type="button" onClick={() => patch({ phases: definition.phases.filter((_, at) => at !== i) })} aria-label={t('Rimuovi fase {n}', { n: i + 1 })}>{t('Rimuovi')}</button>
        </div>)}
      </fieldset>
      {needsAcknowledgement && <label><input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />{' '}{t('Confermo il ricalcolo delle date: tempo trascorso e attività restano conservati in minuti dal riferimento iniziale; nomi, date e orari vengono reinterpretati con il nuovo calendario.')}</label>}
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button type="submit" className="primary">{t('Salva calendario')}</button><button type="button" onClick={onClose}>{t('Annulla')}</button></div>
    </form>
  </Modal>
}
