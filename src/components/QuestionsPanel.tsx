import { useState } from 'react'
import { QUESTION_MOMENTS, type QuestionMoment } from '../data/questions.ts'
import { composeQuestions, questionLine, type BondQuestionVoice, type ComposedQuestion } from '../rules/questions.ts'
import { useStore } from '../store/useStore.ts'
import { copyText } from '../utils.ts'
import { useQuestionContext } from './questionContext.ts'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'

const USE_LABEL: Record<string, string> = {
  luogo: t('luogo'),
  png: 'PNG',
  fazione: t('fazione'),
  nemico: t('avversario'),
  avventura: t('avventura'),
  aggancio: t('aggancio'),
  esperienza: t('Esperienza'),
  comunita: t('comunità'),
  origine: t('origine'),
  classe: t('classe'),
  ambiente: t('ambiente'),
  cornice: t('cornice'),
}

export function QuestionsPanel({ defaultMoment = 'luogo', compact, extraPlaces }: { defaultMoment?: QuestionMoment; compact?: boolean; extraPlaces?: string[] }) {
  const base = useQuestionContext()
  const ctx = extraPlaces?.length ? { ...base, places: [...extraPlaces] } : base
  const addLog = useStore((s) => s.addLog)
  const [moment, setMoment] = useState<QuestionMoment>(defaultMoment)
  const [target, setTarget] = useState('')
  const [bondVoice, setBondVoice] = useState<BondQuestionVoice>('players')
  const [questions, setQuestions] = useState<ComposedQuestion[]>([])
  const info = QUESTION_MOMENTS.find((m) => m.id === moment)!
  const known = [ctx.adventure && t('avventura'), ctx.places.length && t('luoghi'), ctx.cast.length && 'PNG', ctx.factions.length && t('fazioni'), ctx.adversaries.length && t('avversari')].filter(Boolean)

  function generate(m = moment, voice = bondVoice) {
    setQuestions(composeQuestions(ctx, m, compact ? 3 : 6, Math.random, target || undefined, voice))
  }

  return (
    <div className="stack tight">
      <div className="row tight">
        <select
          value={moment}
          aria-label={t('Momento della partita')}
          onChange={(e) => {
            const m = e.target.value as QuestionMoment
            setMoment(m)
            generate(m)
          }}
        >
          {QUESTION_MOMENTS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        {ctx.pcs.length > 1 && (
          <select value={target} onChange={(e) => { setTarget(e.target.value); if (moment === 'legami') setQuestions([]) }} aria-label={moment === 'legami' ? t('Chi pone la domanda sui legami') : t('A chi')}>
            <option value="">{moment === 'legami' ? t('A turno nel gruppo') : t('A tutto il gruppo')}</option>
            {ctx.pcs.map((p) => (
              <option key={p.id} value={p.id}>
                {moment === 'legami' ? p.name : t('A {name}', { name: p.name })}
              </option>
            ))}
          </select>
        )}
        {moment === 'legami' && <label className="field">{t('Voce delle domande sui legami')}
          <select value={bondVoice} onChange={(e) => { const voice = e.target.value as BondQuestionVoice; setBondVoice(voice); generate(moment, voice) }}>
            <option value="players">{t('Ai giocatori')}</option>
            <option value="character">{t('Dal PG')}</option>
          </select>
        </label>}
        <button className="primary" onClick={() => generate()} disabled={moment === 'legami' && ctx.pcs.length < 2}>
          <Icon name="dice" />{' '}{t('Domande')}
        </button>
      </div>
      {moment === 'legami' && <small className="muted">{ctx.pcs.length < 2 ? t('Aggiungi almeno due PG per generare domande sui legami.') : bondVoice === 'players' ? t('Un giocatore pone la domanda a un altro giocatore, parlando dei rispettivi personaggi.') : t('Il PG scelto pronuncia la domanda rivolgendosi a un compagno.')}</small>}
      <small className="muted">
        {info.hint}. {known.length ? t('Uso: {join}.', { join: known.join(', ') }) : t('Collega un’avventura, aggiungi fazioni o segnaposto alla mappa per domande più mirate.')}
      </small>
      {questions.length > 0 && (
        <ol className="stack tight" style={{ margin: 0, paddingLeft: '1.2rem' }}>
          {questions.map((q) => (
            <li key={q.text}>
              {q.to && <b>{q.to}: </b>}«{q.text}»{' '}
              {q.uses.filter((u) => USE_LABEL[u]).length > 0 && <small className="muted">({q.uses.filter((u) => USE_LABEL[u]).map((u) => USE_LABEL[u]).join(', ')})</small>}{' '}
              <button className="small ghost" title={t('Segna nel diario: la risposta diventa vera')} onClick={() => addLog('note', t('Domanda — {questionLine}', { questionLine: questionLine(q) }))} aria-label={t('Segna nel diario')}>
                <Icon name="edit" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {questions.length > 0 && !compact && (
        <button className="small ghost" onClick={() => copyText(questions.map(questionLine).join('\n'))}>
          {t('Copia tutte')}
        </button>
      )}
      <small className="muted">{t('Fai la domanda e rendi vera la risposta: il mondo lo costruite insieme.')}</small>
    </div>
  )
}
