import { useMemo, useRef, useState, type ReactNode } from 'react'
import { guessLang } from '../../import/vocab.ts'
import { newNpc, NO_NPCS } from '../../rules/npcs.ts'
import {
  answerCurrent,
  currentPlayer,
  DEFAULT_DRAW,
  discardCurrent,
  drawQuestions,
  parseQuestionLines,
  playersFromPcs,
  readVillainBuilder,
  startSession,
  undoLast,
  villainNpc,
  type VillainBuilderState,
  type VillainSession,
} from '../../rules/villain.ts'
import { uid, useStore } from '../../store/useStore.ts'
import { openCampaignTab } from '../../views/campaignTab.ts'
import { Field, NumberField } from '../common.tsx'
import { PortraitField } from '../PortraitField.tsx'
import { confirmDialog, notify } from '../ui/dialogStore.ts'
import { patchNpc } from './npcActions.ts'
import { confirmFileLang } from '../fileLanguage.ts'
import { t, tn } from '../../i18n/i18n.ts'

type Save = (next: VillainBuilderState) => void
const newQuestionId = () => uid('vq')

/** Nomi uno per riga, senza vuoti né doppioni */
const names = (text: string) => [...new Set(text.split(/\r?\n/).map((n) => n.trim()).filter(Boolean))]

/**
 * Creazione del nemico alla sessione zero: il gruppo costruisce il cattivo rispondendo a turno a domande pescate a
 * caso. Le domande vengono da un PDF dell'utente (letto solo qui) o dal GM; il risultato è un PNG «nemico».
 */
export function VillainPanel() {
  const raw = useStore((s) => s.campaign.villainBuilder)
  const state = useMemo(() => readVillainBuilder(raw), [raw])
  const [created, setCreated] = useState<string | null>(null)
  const save: Save = (next) => useStore.getState().setCampaign({ villainBuilder: next })

  return (
    <section className="panel stack" aria-labelledby="villain-title">
      <h3 id="villain-title">{t('Creazione del nemico')}</h3>
      <small className="muted">
        {t('Alla sessione zero il gruppo costruisce il cattivo: si pescano a caso alcune domande e ogni giocatore, a turno, ne prende una, la legge e risponde. Può passarla a un altro giocatore o scartarla. Le risposte diventano un PNG «nemico» della campagna.')}
      </small>
      {state.session ? (
        <VillainTable state={state} session={state.session} save={save} onCreated={setCreated} />
      ) : created ? (
        <CreatedVillain id={created} onDone={() => setCreated(null)} />
      ) : (
        <VillainSetup state={state} save={save} />
      )}
    </section>
  )
}

function VillainSetup({ state, save }: { state: VillainBuilderState; save: Save }) {
  const pcs = useStore((s) => s.pcs)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pdf, setPdf] = useState<{ fileName: string; questions: string[] } | null>(null)
  const [reading, setReading] = useState('')
  const [usePdf, setUsePdf] = useState(true)
  const [useGm, setUseGm] = useState(true)
  const [gmText, setGmText] = useState(() => state.questions.join('\n'))
  const [players, setPlayers] = useState(() => playersFromPcs(pcs).join('\n'))
  const [count, setCount] = useState(DEFAULT_DRAW)
  const gmQuestions = parseQuestionLines(gmText)
  const deck = [
    ...(usePdf && pdf ? pdf.questions.map((text) => ({ text, homebrew: false })) : []),
    ...(useGm ? gmQuestions.map((text) => ({ text, homebrew: true })) : []),
  ]
  const seats = names(players)
  const draw = Math.min(Math.max(1, count), deck.length)

  function saveGm() {
    if (gmQuestions.join('\n') !== state.questions.join('\n')) save({ ...state, questions: gmQuestions })
  }

  async function readPdf(file?: File) {
    if (!file) return
    setReading(t('Lettura di «{name}»…', { name: file.name }))
    try {
      const { readVillainPdf } = await import('../../import/villainPdf.ts')
      const questions = await readVillainPdf(file, ({ done, total }) => setReading(t('Lettura di «{name}» · pagina {done} di {total}', { name: file.name, done, total })))
      setReading('')
      // il controllo della lingua spetta all'app: le domande restano come scritte nel PDF
      if (questions.length && !(await confirmFileLang(guessLang(questions.join(' ')), { pdf: true, keeps: t('le domande resteranno come scritte nel PDF.') }))) return
      setPdf({ fileName: file.name, questions })
      setUsePdf(true)
    } catch (e) {
      setReading('')
      notify(t('«{name}» non letto: {e}', { name: file.name, e: e instanceof Error ? e.message : String(e) }), { kind: 'error' })
    }
  }

  function start() {
    const queue = drawQuestions(deck, draw, newQuestionId)
    const source = [usePdf && pdf?.questions.length ? t('PDF «{fileName}»', { fileName: pdf.fileName }) : '', useGm && gmQuestions.length ? t('domande del GM') : ''].filter(Boolean).join(' e ')
    save({ questions: gmQuestions, session: startSession(uid('villain'), seats, queue, source) })
  }

  return (
    <div className="stack">
      <div className="stack tight">
        <b>{t('Domande da un PDF')}</b>
        <small className="muted">
          {t('Per esempio la «Scheda di creazione del nemico» dei materiali dei modelli di campagna: si leggono i riquadri che finiscono con il punto di domanda. Le domande servono solo per la pesca e non vengono conservate; restano solo quelle pescate, con le risposte.')}
        </small>
        <div className="row tight">
          <button className="small" onClick={() => fileRef.current?.click()} disabled={!!reading}>
            {t('Leggi le domande da un PDF…')}
          </button>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden aria-label={t('PDF con le domande sul nemico')} onChange={(e) => {
            void readPdf(e.target.files?.[0])
            e.target.value = ''
          }} />
          {reading && <small role="status">{reading}</small>}
        </div>
        {pdf && pdf.questions.length === 0 && (
          <p role="alert">{t('In «{fileName}» non ci sono riquadri con domande: servono domande che finiscono con «?», una per riquadro.', { fileName: pdf.fileName })}</p>
        )}
        {pdf && pdf.questions.length > 0 && (
          <>
            <label>
              <input type="checkbox" checked={usePdf} onChange={(e) => setUsePdf(e.target.checked)} />{' '}{t('Usa le {questionsCount} domande di «{fileName}', { questionsCount: pdf.questions.length, fileName: pdf.fileName })}»
            </label>
            <details>
              <summary>{t('Vedi le domande lette')}</summary>
              <ol>
                {pdf.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>
            </details>
          </>
        )}
      </div>
      <Field label={t('Domande del GM (homebrew), una per riga')}>
        <textarea rows={4} value={gmText} onChange={(e) => setGmText(e.target.value)} onBlur={saveGm} placeholder={t('Che cosa ha perso il nemico la notte in cui tutto è cominciato?')} />
      </Field>
      {gmQuestions.length > 0 && (
        <label>
          <input type="checkbox" checked={useGm} onChange={(e) => setUseGm(e.target.checked)} />{' '}{t('Usa le {gmQuestionsCount} domande del GM (il nemico sarà segnato homebrew)', { gmQuestionsCount: gmQuestions.length })}
        </label>
      )}
      <div className="fields">
        <Field label={t('Giocatori in ordine di turno, uno per riga')}>
          <textarea rows={4} value={players} onChange={(e) => setPlayers(e.target.value)} placeholder={t('Si parte dal giocatore alla tua sinistra')} />
        </Field>
        <NumberField label={t('Domande da pescare')} value={count} min={1} max={Math.max(1, deck.length)} onChange={setCount} />
      </div>
      <small className="muted">
        {deck.length ? t('Mazzo: {deckCount} domande; se ne pescano {draw}.', { deckCount: deck.length, draw }) : t('Il mazzo è vuoto: leggi un PDF o scrivi le tue domande.')}
        {!seats.length && t(' Scrivi i nomi dei giocatori: alla sessione zero i personaggi spesso non esistono ancora.')}
      </small>
      <div className="row">
        <button
          className="primary"
          disabled={!deck.length || !seats.length}
          onClick={() => {
            saveGm()
            start()
          }}
        >
          {t('Pesca')}{' '}{deck.length ? draw : ''}{' '}{t('domande e inizia')}
        </button>
      </div>
    </div>
  )
}

function VillainTable({ state, session, save, onCreated }: { state: VillainBuilderState; session: VillainSession; save: Save; onCreated: (id: string) => void }) {
  const set = (next: VillainSession) => save({ ...state, session: next })
  const question = session.queue[0]
  const [draft, setDraft] = useState({ id: '', answer: '', player: '' })
  const turnPlayer = currentPlayer(session)
  const answer = draft.id === question?.id ? draft.answer : ''
  const player = draft.id === question?.id && draft.player ? draft.player : turnPlayer
  const total = session.queue.length + session.answers.length + session.discarded.length
  const done = session.answers.length + session.discarded.length

  async function abandon() {
    if (await confirmDialog({ title: t('Abbandonare la creazione del nemico?'), message: t('Le {answersCount} risposte date finora andranno perse.', { answersCount: session.answers.length }), confirmLabel: t('Abbandona'), danger: true }))
      save({ questions: state.questions })
  }

  const undo = session.moves.length > 0 && (
    <button className="ghost" onClick={() => set(undoLast(session, newQuestionId))}>
      {t('Annulla l’ultima')}
    </button>
  )

  if (!question) return <VillainSummary state={state} session={session} save={save} onCreated={onCreated} undo={undo} abandon={abandon} />

  return (
    <div className="stack">
      <p role="status">
        {t('Domanda {n} di {total} · tocca a', { n: done + 1, total })}{' '}<b>{turnPlayer}</b>
      </p>
      <blockquote className="callout villain-question" aria-label={t('Domanda sul tavolo')}>
        {question.text} {question.homebrew && <span className="tag">{t('homebrew')}</span>}
      </blockquote>
      <div className="fields">
        <Field label={t('Risponde')}>
          <select value={player} onChange={(e) => setDraft({ id: question.id, answer, player: e.target.value })}>
            {session.players.map((p) => (
              <option key={p} value={p}>
                {p}
                {p === turnPlayer ? t(' (di turno)') : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Risposta')} wide>
          <textarea rows={3} value={answer} onChange={(e) => setDraft({ id: question.id, answer: e.target.value, player })} />
        </Field>
      </div>
      <small className="muted">{t('Chi è di turno può passare la domanda: scegli chi risponde. Il turno va comunque al giocatore successivo.')}</small>
      <div className="row">
        <button className="primary" disabled={!answer.trim()} onClick={() => set(answerCurrent(session, player, answer))}>
          {t('Registra la risposta')}
        </button>
        <button onClick={() => set(discardCurrent(session))}>{t('Scarta la domanda')}</button>
        {undo}
        <span className="spacer" />
        <button
          className="ghost"
          onClick={async () => {
            if (await confirmDialog({ title: t('Terminare qui?'), message: t('Le {queueCount} domande rimaste sul tavolo non verranno usate.', { queueCount: session.queue.length }), confirmLabel: t('Termina') }))
              set({ ...session, queue: [] })
          }}
        >
          {t('Termina qui')}
        </button>
        <button className="danger ghost" onClick={() => void abandon()}>
          {t('Abbandona')}
        </button>
      </div>
      {session.answers.length > 0 && (
        <details>
          <summary>{t('Risposte date · {answersCount}', { answersCount: session.answers.length })}</summary>
          <ol className="villain-answers">
            {session.answers.map((a, i) => (
              <li key={i}>
                <b>{a.question}</b> <small className="muted">— {a.player}</small>
                <br />
                {a.answer}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  )
}

function VillainSummary({ state, session, save, onCreated, undo, abandon }: { state: VillainBuilderState; session: VillainSession; save: Save; onCreated: (id: string) => void; undo: ReactNode; abandon: () => Promise<void> }) {
  const [name, setName] = useState('')
  const setAnswer = (index: number, answer: string) => save({ ...state, session: { ...session, answers: session.answers.map((a, i) => (i === index ? { ...a, answer } : a)) } })

  function create() {
    const npc = villainNpc(newNpc(uid('npc'), name.trim()), { ...session, answers: session.answers.filter((a) => a.answer.trim()) })
    const store = useStore.getState()
    store.setCampaign({ npcs: [...(store.campaign.npcs ?? []), npc], villainBuilder: { questions: state.questions } })
    store.addLog('note', t('Nemico creato alla sessione zero: {name} ({v} risposte{homebrew})', { name: npc.name, v: npc.villainAnswers?.length ?? 0, homebrew: npc.homebrew ? t(', homebrew') : '' }))
    onCreated(npc.id)
  }

  return (
    <div className="stack">
      <p role="status">
        {t('Domande finite:')}{' '}{tn(session.answers.length, '{n} risposta', '{n} risposte')}
        {session.discarded.length ? tn(session.discarded.length, ', {n} scartata', ', {n} scartate') : ''}{t('. Correggi le risposte se serve e dai un nome al nemico.')}
      </p>
      <Field label={t('Nome del nemico')}>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {session.answers.length > 0 && (
        <ol className="villain-answers">
          {session.answers.map((a, i) => (
            <li key={i} className="stack tight">
              <span>
                <b>{a.question}</b> <small className="muted">— {a.player}</small> {a.homebrew && <span className="tag">{t('homebrew')}</span>}
              </span>
              <textarea rows={2} aria-label={t('Risposta {n} di {player}', { n: i + 1, player: a.player })} value={a.answer} onChange={(e) => setAnswer(i, e.target.value)} />
            </li>
          ))}
        </ol>
      )}
      <div className="row">
        <button className="primary" disabled={!name.trim() || !session.answers.some((a) => a.answer.trim())} onClick={create}>
          {t('Crea il PNG nemico')}
        </button>
        {undo}
        <span className="spacer" />
        <button className="danger ghost" onClick={() => void abandon()}>
          {t('Abbandona')}
        </button>
      </div>
    </div>
  )
}

function CreatedVillain({ id, onDone }: { id: string; onDone: () => void }) {
  const npc = useStore((s) => (s.campaign.npcs ?? NO_NPCS).find((n) => n.id === id))
  if (!npc)
    return (
      <button className="small" onClick={onDone}>
        {t('Crea un nemico')}
      </button>
    )
  return (
    <div className="callout stack tight">
      <p role="status">
        <b>{npc.name || t('Il nemico')}</b>{' '}{t('è tra i PNG della campagna come nemico')}{npc.homebrew ? t(' homebrew') : ''}{t(', con {n} risposte. Aggiungi un ritratto qui o dalla sua scheda.', { n: npc.villainAnswers?.length ?? 0 })}
      </p>
      <PortraitField kind="PNG" name={npc.name} imageKey={npc.portraitKey} onChange={(portraitKey) => patchNpc(npc.id, { portraitKey })} />
      <div className="row tight">
        <button className="small" onClick={() => openCampaignTab('npcs')}>
          {t('Apri i PNG')}
        </button>
        <button className="small ghost" onClick={onDone}>
          {t('Crea un altro nemico')}
        </button>
      </div>
    </div>
  )
}
