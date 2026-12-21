import { useState } from 'react'
import { andaluriaHuntProblem, HUNT_LIMITS, HUNT_PHASES, HUNT_QUESTIONS, resolveAndaluriaHunt, sanitizeAndaluriaHunt, type AndaluriaHunt, type AndaluriaHuntRequest, type HuntClue, type HuntPhase, type HuntQuestion } from '../../rules/andaluriaHunt.ts'
import { formatCalendarTime } from '../../rules/campaignCalendar.ts'
import { historyCommandProblem, historyCommandStamp } from '../../store/historyCommandGuard.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { Field, Modal } from '../common.tsx'
import { t } from '../../i18n/i18n.ts'

const questions = Object.keys(HUNT_QUESTIONS) as HuntQuestion[]
const newClue = (question: HuntQuestion): HuntClue => ({ id: uid('hunt-clue'), question, prepared: '' })
const newHunt = (): AndaluriaHunt => ({ version: 1, id: uid('hunt'), title: '', phase: 'arrival', monster: { identity: '', motive: '', lair: '', weakness: '' }, clues: questions.map(newClue) })

/** La bozza appartiene alla campagna e al salvataggio aperti, anche se cambiano mentre il dialogo è visibile. */
function applyHunt(expected: string, campaignId: string, request: AndaluriaHuntRequest): string | null {
  const state = useStore.getState()
  if (state.activeCampaignId !== campaignId) return t('La campagna è cambiata: chiudi e riapri la Caccia prima di salvare.')
  const changed = historyCommandProblem(expected)
  if (changed) return t('Salvataggio della Caccia non applicato. {changed}', { changed })
  const result = resolveAndaluriaHunt(state.campaign.andaluriaHunt, request)
  if (!result.state) return result.problem ?? t('Scheda della Caccia non salvata.')
  state.setCampaign({ andaluriaHunt: result.state })
  return null
}

function HuntEditor({ initial, onClose }: { initial?: AndaluriaHunt; onClose: () => void }) {
  const [expected] = useState(historyCommandStamp), [campaignId] = useState(() => useStore.getState().activeCampaignId)
  const [draft, setDraft] = useState(() => initial ? structuredClone(initial) : newHunt())
  const [problem, setProblem] = useState('')
  const cluePatch = (id: string, patch: Partial<HuntClue>) => setDraft({ ...draft, clues: draft.clues.map((clue) => clue.id === id ? { ...clue, ...patch } : clue) })
  return <Modal title={initial ? t('Modifica Caccia') : t('Prepara una Caccia')} onClose={onClose} wide>
    <form className="stack" noValidate onSubmit={(event) => {
      event.preventDefault()
      const error = applyHunt(expected, campaignId, { kind: initial ? 'update' : 'create', hunt: draft })
      if (error) setProblem(error)
      else onClose()
    }}>
      <Field label={t('Titolo della Caccia')}><input required maxLength={HUNT_LIMITS.title} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
      <Field label={t('Fase della Caccia')}><select value={draft.phase} onChange={(e) => setDraft({ ...draft, phase: e.target.value as HuntPhase })}>{Object.entries(HUNT_PHASES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <fieldset className="plain stack"><legend>{t('Il mostro')}</legend>{questions.map((question) => <Field key={question} label={HUNT_QUESTIONS[question]}><textarea rows={2} maxLength={HUNT_LIMITS.answer} value={draft.monster[question]} onChange={(e) => setDraft({ ...draft, monster: { ...draft.monster, [question]: e.target.value } })} /></Field>)}</fieldset>
      <fieldset className="plain stack"><legend>{t('Indizi liminali · da quattro a sei')}</legend>
        <p>{t('Prepara informazioni senza fissarne il luogo. Quando emergono durante l’indagine, registra la forma concreta che assumono: da quel momento restano fatti stabiliti.')}</p>
        {draft.clues.map((clue, i) => <fieldset className="stack" key={clue.id}><legend>{t('Indizio {n}', { n: i + 1 })}{clue.revealed ? t(' · rivelato') : ''}</legend>
          {clue.revealed ? <><p><b>{HUNT_QUESTIONS[clue.question]}</b></p><p>{clue.prepared}</p><p className="callout"><b>{t('Fatto stabilito:')}</b> {clue.revealed.text}</p></> : <>
            <Field label={t('Domanda dell’indizio {n}', { n: i + 1 })}><select value={clue.question} onChange={(e) => cluePatch(clue.id, { question: e.target.value as HuntQuestion })}>{questions.map((question) => <option key={question} value={question}>{HUNT_QUESTIONS[question]}</option>)}</select></Field>
            <Field label={t('Preparazione indizio {n}', { n: i + 1 })}><textarea required rows={2} maxLength={HUNT_LIMITS.clue} value={clue.prepared} onChange={(e) => cluePatch(clue.id, { prepared: e.target.value })} /></Field>
            <button type="button" className="small ghost" disabled={draft.clues.length <= HUNT_LIMITS.minClues} onClick={() => setDraft({ ...draft, clues: draft.clues.filter((entry) => entry.id !== clue.id) })}>{t('Rimuovi indizio {n}', { n: i + 1 })}</button>
          </>}
        </fieldset>)}
        <button type="button" disabled={draft.clues.length >= HUNT_LIMITS.maxClues} onClick={() => setDraft({ ...draft, clues: [...draft.clues, newClue('identity')] })}>{t('Aggiungi indizio')}</button>
      </fieldset>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" type="submit">{initial ? t('Salva Caccia') : t('Crea Caccia')}</button><button type="button" onClick={onClose}>{t('Annulla')}</button></div>
    </form>
  </Modal>
}

function RevealClue({ hunt, clue, onClose }: { hunt: AndaluriaHunt; clue: HuntClue; onClose: () => void }) {
  const [expected] = useState(historyCommandStamp), [campaignId] = useState(() => useStore.getState().activeCampaignId)
  const [text, setText] = useState(''), [problem, setProblem] = useState('')
  return <Modal title={t('Rivela un indizio')} onClose={onClose}>
    <form className="stack" noValidate onSubmit={(event) => {
      event.preventDefault()
      const error = applyHunt(expected, campaignId, { kind: 'reveal', huntId: hunt.id, clueId: clue.id, text, at: useStore.getState().campaign.calendar?.now ?? 0 })
      if (error) setProblem(error)
      else onClose()
    }}>
      <p><b>{HUNT_QUESTIONS[clue.question]}</b></p><p>{clue.prepared}</p>
      <Field label={t('Fatto concreto scoperto')}><textarea required rows={4} maxLength={HUNT_LIMITS.clue} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <small>{t('Descrivi ciò che i PG hanno effettivamente scoperto. Il fatto resterà conservato insieme al momento della scoperta.')}</small>
      {problem && <p role="alert">{problem}</p>}
      <div className="row"><button className="primary" type="submit">{t('Conferma rivelazione')}</button><button type="button" onClick={onClose}>{t('Annulla')}</button></div>
    </form>
  </Modal>
}

function HuntPanel({ hunt }: { hunt?: AndaluriaHunt }) {
  const [editing, setEditing] = useState(false), [revealing, setRevealing] = useState<HuntClue | null>(null)
  const calendar = useStore((s) => s.campaign.calendar)
  const when = (at: number) => {
    if (calendar) { try { return formatCalendarTime(calendar.definition, at) } catch { /* La scoperta resta leggibile anche con un calendario importato non valido. */ } }
    return t('Riferimento temporale: {at} minuti', { at })
  }
  return <section className="panel stack" aria-label={t('Caccia di Andaluria')}>
    <div className="row between"><h3>{t('Caccia di Andaluria')}</h3><button className="small" onClick={() => setEditing(true)}>{hunt ? t('Modifica Caccia') : t('Prepara una Caccia')}</button></div>
    <small className="muted">{t('Procedura opzionale · appunti privati del GM.')}</small>
    {hunt ? <>
      <h4>{hunt.title}</h4><p><b>{t('Fase:')}</b> {HUNT_PHASES[hunt.phase]} · {hunt.clues.filter((clue) => clue.revealed).length}/{t('{cluesCount} indizi rivelati', { cluesCount: hunt.clues.length })}</p>
      <dl>{questions.map((question) => <div key={question}><dt><b>{HUNT_QUESTIONS[question]}</b></dt><dd>{hunt.monster[question] || t('Da definire')}</dd></div>)}</dl>
      {hunt.clues.map((clue, i) => <article className="callout stack tight" key={clue.id}><b>{t('Indizio {n}', { n: i + 1 })} · {HUNT_QUESTIONS[clue.question]}</b>
        <p>{clue.prepared}</p>
        {clue.revealed ? <><p><b>{t('Fatto stabilito:')}</b> {clue.revealed.text}</p><small>{when(clue.revealed.at)}</small></> : <button className="small" onClick={() => setRevealing(clue)}>{t('Rivela indizio {n}', { n: i + 1 })}</button>}
      </article>)}
    </> : <p>{t('Prepara il mostro, quattro domande e da quattro a sei indizi da adattare alle scelte del gruppo.')}</p>}
    {editing && <HuntEditor initial={hunt} onClose={() => setEditing(false)} />}
    {revealing && hunt && <RevealClue hunt={hunt} clue={revealing} onClose={() => setRevealing(null)} />}
  </section>
}

export function AndaluriaHuntPanel() {
  const campaignId = useStore((s) => s.activeCampaignId), raw = useStore((s) => s.campaign.andaluriaHunt)
  const problem = raw === undefined ? null : andaluriaHuntProblem(raw)
  if (problem) return <section className="panel stack" aria-label={t('Caccia di Andaluria')}><h3>{t('Caccia di Andaluria')}</h3><p role="alert">{t('{problem} I dati originali sono conservati: controlla il backup prima di correggerli.', { problem })}</p></section>
  return <HuntPanel key={campaignId} hunt={sanitizeAndaluriaHunt(raw)} />
}
